import type { ScrapingProvider, PostData } from './types.js';

const APIFY_BASE = 'https://api.apify.com/v2';

// Using official apify~instagram-scraper actor.
// NOTE: If you want to switch to a cheaper alternative, you can use:
//   const ACTOR_ID = 'sones~instagram-posts-scraper-lowcost';
// The input/output schema may differ — check the actor's API docs.
const ACTOR_ID = 'apify~instagram-scraper';

/**
 * Apify provider — uses the official Instagram Scraper actor on the Apify
 * platform. Starts an async actor run, polls for completion, then fetches
 * the dataset items. This avoids HTTP timeouts that the sync endpoint can hit.
 */
export class ApifyProvider implements ScrapingProvider {
  name = 'Apify';

  private token: string;

  constructor() {
    const token = process.env.APIFY_TOKEN;
    if (!token) throw new Error('APIFY_TOKEN not set');
    this.token = token;
  }

  static isConfigured(): boolean {
    return !!process.env.APIFY_TOKEN;
  }

  async scrape(username: string, limit: number): Promise<PostData[]> {
    // Start the actor run (async)
    const runResponse = await fetch(
      `${APIFY_BASE}/acts/${ACTOR_ID}/runs?token=${this.token}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directUrls: [`https://www.instagram.com/${username}/`],
          resultsType: 'posts',
          resultsLimit: limit,
        }),
      },
    );

    if (!runResponse.ok) {
      const body = await runResponse.text();
      throw new Error(`Apify run start failed (${runResponse.status}): ${body}`);
    }

    const run = (await runResponse.json()) as { data: { id: string } };
    const runId = run.data.id;

    // Poll for completion, then fetch dataset items
    const items = await this.waitForRun(runId);
    if (items.length === 0) {
      throw new Error(`No posts returned by Apify for ${username}`);
    }
    return this.mapResults(items);
  }

  /** Poll the run status every 5 s for up to 2 minutes. */
  private async waitForRun(runId: string): Promise<any[]> {
    const maxWait = 120_000;
    const pollInterval = 5_000;
    const start = Date.now();

    while (Date.now() - start < maxWait) {
      const statusRes = await fetch(
        `${APIFY_BASE}/actor-runs/${runId}?token=${this.token}`,
      );
      if (!statusRes.ok) {
        throw new Error(`Apify status check failed: ${statusRes.status}`);
      }

      const status = (await statusRes.json()) as {
        data: { status: string; defaultDatasetId: string };
      };

      if (status.data.status === 'SUCCEEDED') {
        const datasetId = status.data.defaultDatasetId;
        const datasetRes = await fetch(
          `${APIFY_BASE}/datasets/${datasetId}/items?token=${this.token}`,
        );
        if (!datasetRes.ok) {
          throw new Error(`Apify dataset fetch failed: ${datasetRes.status}`);
        }
        return (await datasetRes.json()) as any[];
      }

      if (status.data.status === 'FAILED' || status.data.status === 'ABORTED') {
        throw new Error(`Apify run ${status.data.status}`);
      }

      await new Promise((r) => setTimeout(r, pollInterval));
    }

    throw new Error('Apify run timed out after 2 minutes');
  }

  /**
   * Map Apify's output schema to our PostData interface.
   * The official actor returns fields like: shortCode, type, displayUrl,
   * videoUrl, caption, timestamp, childPosts (for carousels).
   */
  private mapResults(items: any[]): PostData[] {
    return items.map((item) => ({
      id: item.shortCode || item.id || String(Date.now()),
      type: this.mapType(item.type),
      mediaUrls: this.extractUrls(item),
      caption: item.caption || '',
      timestamp: item.timestamp,
      thumbnailUrl: item.displayUrl,
    }));
  }

  private mapType(type: string): 'image' | 'video' | 'carousel' {
    if (type === 'Video') return 'video';
    if (type === 'Sidecar') return 'carousel';
    return 'image';
  }

  private extractUrls(item: any): string[] {
    if (item.type === 'Sidecar' && Array.isArray(item.childPosts)) {
      return item.childPosts.map(
        (c: any) => c.videoUrl || c.displayUrl,
      ).filter(Boolean);
    }
    const url = item.videoUrl || item.displayUrl;
    return url ? [url] : [];
  }
}
