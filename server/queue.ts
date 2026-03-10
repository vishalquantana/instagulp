import { Queue, QueueEvents, Worker, Job } from 'bullmq';
import 'dotenv/config';
import { StrategyChain } from './services/strategy.js';
import { downloadMedia, createJobTmpDir, cleanupJobTmpDir } from './services/downloader.js';
import { uploadToS3, buildS3Key } from './services/s3.js';
import { NoAuthProvider } from './providers/no-auth.js';
import { ApifyProvider } from './providers/apify.js';
import { RapidApiProvider } from './providers/rapidapi.js';
import { HikerApiProvider } from './providers/hikerapi.js';
import { PythonProvider } from './providers/python.js';
import type { ScrapeJobData, ScrapeJobResult, MediaResult, SseEvent } from './providers/types.js';

const QUEUE_NAME = 'scrape-jobs';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const connection = { url: redisUrl };

export const scrapeQueue = new Queue<ScrapeJobData>(QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    removeOnComplete: { age: 86_400 },
    removeOnFail: { age: 86_400 },
  },
});

// QueueEvents listens to Redis for job lifecycle events (progress, completed, failed)
// This is separate from the Queue class and is required for SSE streaming
export const scrapeQueueEvents = new QueueEvents(QUEUE_NAME, { connection });

function buildProviders(): import('./providers/types.js').ScrapingProvider[] {
  const providers: import('./providers/types.js').ScrapingProvider[] = [];

  // 1. No-auth (always available)
  providers.push(new NoAuthProvider());

  // 2. Managed APIs (only if configured)
  if (ApifyProvider.isConfigured()) providers.push(new ApifyProvider());
  if (RapidApiProvider.isConfigured()) providers.push(new RapidApiProvider());
  if (HikerApiProvider.isConfigured()) providers.push(new HikerApiProvider());

  // 3. Python (only if configured)
  if (PythonProvider.isConfigured()) providers.push(new PythonProvider());

  return providers;
}

export function startWorker(): Worker<ScrapeJobData, ScrapeJobResult> {
  const worker = new Worker<ScrapeJobData, ScrapeJobResult>(
    QUEUE_NAME,
    async (job: Job<ScrapeJobData>) => {
      const { username, limit } = job.data;
      const jobId = job.id!;
      const providers = buildProviders();
      const chain = new StrategyChain(providers);

      const emitProgress = (event: SseEvent) => {
        job.updateProgress(event as any);
      };

      // Phase 1: Scrape
      let scrapeResult;
      try {
        scrapeResult = await chain.execute(username, limit, (providerName) => {
          emitProgress({
            type: 'progress',
            stage: 'provider',
            message: `Trying ${providerName}...`,
            provider: providerName,
          });
        });
      } catch (err: any) {
        return {
          jobId,
          status: 'failed',
          username,
          provider: '',
          media: [],
          error: err.message,
          details: err.details,
        };
      }

      const { provider, posts } = scrapeResult;

      emitProgress({
        type: 'progress',
        stage: 'scraping',
        message: `Found ${posts.length} posts via ${provider}`,
        postsFound: posts.length,
        postsTotal: limit,
      });

      // Phase 2: Download
      const tmpDir = await createJobTmpDir(jobId);
      const allMedia: MediaResult[] = [];
      let downloadCount = 0;
      const totalMedia = posts.reduce((sum, p) => sum + p.mediaUrls.length, 0);

      for (const post of posts) {
        for (let i = 0; i < post.mediaUrls.length; i++) {
          const url = post.mediaUrls[i];
          downloadCount++;

          emitProgress({
            type: 'progress',
            stage: 'downloading',
            message: `Downloading media ${downloadCount}/${totalMedia}`,
            current: downloadCount,
            total: totalMedia,
          });

          try {
            const { localPath, extension } = await downloadMedia(url, tmpDir, `${post.id}-${i}`);

            // Phase 3: Upload to S3
            emitProgress({
              type: 'progress',
              stage: 'uploading',
              message: `Uploading to S3 ${downloadCount}/${totalMedia}`,
              current: downloadCount,
              total: totalMedia,
            });

            const s3Key = buildS3Key(username, jobId, post.id, i, extension);
            let s3Url: string;
            try {
              s3Url = await uploadToS3(localPath, s3Key);
            } catch (uploadErr) {
              // Retry once
              s3Url = await uploadToS3(localPath, s3Key);
            }

            const mediaType = extension === '.mp4' || extension === '.mov' ? 'video' : 'image';
            const mediaItem: MediaResult = {
              postId: post.id,
              type: mediaType,
              s3Url,
              caption: post.caption,
              timestamp: post.timestamp,
            };
            allMedia.push(mediaItem);

            emitProgress({
              type: 'media',
              postId: post.id,
              mediaType,
              s3Url,
              caption: post.caption,
              index: allMedia.length,
            });
          } catch (err) {
            console.error(`Failed to download/upload ${url}:`, err);
            // Skip this media item and continue
          }
        }
      }

      // Cleanup temp files
      await cleanupJobTmpDir(jobId).catch(() => {});

      emitProgress({
        type: 'complete',
        totalMedia: allMedia.length,
        provider,
      });

      return {
        jobId,
        status: 'completed',
        username,
        provider,
        media: allMedia,
      };
    },
    {
      connection,
      concurrency: 3,
    },
  );

  worker.on('error', (err) => {
    console.error('Worker error:', err);
  });

  return worker;
}
