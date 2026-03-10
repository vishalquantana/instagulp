import type { ScrapingProvider, PostData } from './types.js';

/**
 * HikerAPI provider — uses the HikerAPI Instagram endpoints.
 * Two-step process: resolve username to user PK, then fetch media.
 * Requires a HIKERAPI_KEY.
 */
export class HikerApiProvider implements ScrapingProvider {
  name = 'HikerAPI';

  private apiKey: string;

  constructor() {
    const key = process.env.HIKERAPI_KEY;
    if (!key) throw new Error('HIKERAPI_KEY not set');
    this.apiKey = key;
  }

  static isConfigured(): boolean {
    return !!process.env.HIKERAPI_KEY;
  }

  async scrape(username: string, limit: number): Promise<PostData[]> {
    // Step 1: Resolve username to user PK
    const userRes = await fetch(
      `https://api.hikerapi.com/v1/user/by/username?username=${encodeURIComponent(username)}`,
      { headers: { 'x-access-key': this.apiKey } },
    );

    if (!userRes.ok) {
      const body = await userRes.text();
      throw new Error(`HikerAPI user lookup failed (${userRes.status}): ${body}`);
    }

    const user = (await userRes.json()) as { pk: number; is_private?: boolean };

    if (user.is_private) {
      throw new Error(`Profile @${username} is private`);
    }

    // Step 2: Fetch media posts
    const mediaRes = await fetch(
      `https://api.hikerapi.com/v1/user/medias?user_id=${user.pk}&amount=${limit}`,
      { headers: { 'x-access-key': this.apiKey } },
    );

    if (!mediaRes.ok) {
      const body = await mediaRes.text();
      throw new Error(`HikerAPI media request failed (${mediaRes.status}): ${body}`);
    }

    const items = (await mediaRes.json()) as any[];
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error(`No posts returned by HikerAPI for ${username}`);
    }

    return items.slice(0, limit).map((item: any) => ({
      id: item.code || String(item.pk) || String(Date.now()),
      type: this.mapMediaType(item.media_type),
      mediaUrls: this.extractUrls(item),
      caption: item.caption_text || '',
      timestamp: item.taken_at
        ? new Date(item.taken_at * 1000).toISOString()
        : undefined,
      thumbnailUrl: item.thumbnail_url,
    }));
  }

  /** HikerAPI uses numeric media_type: 1 = image, 2 = video, 8 = carousel. */
  private mapMediaType(mediaType: number): 'image' | 'video' | 'carousel' {
    if (mediaType === 2) return 'video';
    if (mediaType === 8) return 'carousel';
    return 'image';
  }

  private extractUrls(item: any): string[] {
    if (Array.isArray(item.resources) && item.resources.length > 0) {
      return item.resources
        .map((r: any) => r.video_url || r.thumbnail_url)
        .filter(Boolean);
    }
    const url = item.video_url || item.thumbnail_url;
    return url ? [url] : [];
  }
}
