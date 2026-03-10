import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import { scrapeQueue, scrapeQueueEvents, startWorker } from './queue.js';
import { extractUsername } from './utils/instagram.js';
import type { ScrapeJobData, ScrapeJobResult, SseEvent } from './providers/types.js';

const app = express();
app.use(cors());
app.use(express.json());

const PORT = parseInt(process.env.PORT || '3001', 10);

// POST /api/scrape — start a new scrape job
app.post('/api/scrape', async (req, res) => {
  const { url } = req.body;

  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'url is required' });
  }

  const username = extractUsername(url);
  if (!username) {
    return res.status(400).json({ error: 'Invalid Instagram profile URL' });
  }

  const jobData: ScrapeJobData = { url, username, limit: 20 };
  const job = await scrapeQueue.add('scrape', jobData, {
    jobId: uuidv4(),
  });

  res.json({ jobId: job.id });
});

// GET /api/scrape/:jobId — get job result
app.get('/api/scrape/:jobId', async (req, res) => {
  const { jobId } = req.params;
  const job = await scrapeQueue.getJob(jobId);

  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }

  const state = await job.getState();
  const result = job.returnvalue as ScrapeJobResult | null;

  if (state === 'completed' && result) {
    return res.json(result);
  }

  if (state === 'failed') {
    return res.json({
      jobId,
      status: 'failed',
      username: job.data.username,
      provider: '',
      media: [],
      error: job.failedReason || 'Unknown error',
    });
  }

  res.json({
    jobId,
    status: state,
    username: job.data.username,
    provider: '',
    media: [],
  });
});

// GET /api/scrape/:jobId/stream — SSE progress stream
app.get('/api/scrape/:jobId/stream', async (req, res) => {
  const { jobId } = req.params;
  const job = await scrapeQueue.getJob(jobId);

  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }

  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Send a heartbeat to keep the connection alive
  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 15_000);

  const sendEvent = (event: SseEvent) => {
    const eventType = event.type === 'progress' ? 'progress' : event.type;
    res.write(`event: ${eventType}\ndata: ${JSON.stringify(event)}\n\n`);
  };

  // Check if the job is already done
  const state = await job.getState();
  if (state === 'completed') {
    const result = job.returnvalue as ScrapeJobResult;
    if (result) {
      for (const media of result.media) {
        sendEvent({
          type: 'media',
          postId: media.postId,
          mediaType: media.type,
          s3Url: media.s3Url,
          caption: media.caption,
          index: 0,
        });
      }
      sendEvent({
        type: 'complete',
        totalMedia: result.media.length,
        provider: result.provider,
      });
    }
    clearInterval(heartbeat);
    res.end();
    return;
  }

  if (state === 'failed') {
    sendEvent({
      type: 'error',
      message: job.failedReason || 'Job failed',
    });
    clearInterval(heartbeat);
    res.end();
    return;
  }

  // Listen for progress events via QueueEvents (NOT Queue — Queue has no event emitter)
  const onProgress = ({ jobId: progressJobId, data }: { jobId: string; data: any }) => {
    if (progressJobId === jobId) {
      sendEvent(data as SseEvent);
    }
  };

  const onCompleted = ({ jobId: completedJobId }: { jobId: string }) => {
    if (completedJobId === jobId) {
      cleanup();
      res.end();
    }
  };

  const onFailed = ({ jobId: failedJobId, failedReason }: { jobId: string; failedReason: string }) => {
    if (failedJobId === jobId) {
      sendEvent({ type: 'error', message: failedReason || 'Job failed' });
      cleanup();
      res.end();
    }
  };

  const cleanup = () => {
    clearInterval(heartbeat);
    scrapeQueueEvents.off('progress', onProgress);
    scrapeQueueEvents.off('completed', onCompleted);
    scrapeQueueEvents.off('failed', onFailed);
  };

  scrapeQueueEvents.on('progress', onProgress);
  scrapeQueueEvents.on('completed', onCompleted);
  scrapeQueueEvents.on('failed', onFailed);

  // Cleanup on client disconnect
  req.on('close', cleanup);
});

// Start the worker in the same process (PoC simplicity)
startWorker();

app.listen(PORT, () => {
  console.log(`Instagulp API running on http://localhost:${PORT}`);
});
