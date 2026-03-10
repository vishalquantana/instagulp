import type { ScrapingProvider, PostData } from './types.js';

/**
 * RapidAPI provider — uses the "Instagram Scraper Stable API" hosted on
 * RapidAPI. Requires a RAPIDAPI_KEY subscription to the endpoint.
 */
export class RapidApiProvider implements ScrapingProvider {
  name = 'RapidAPI';

  private apiKey: string;

  constructor() {
    const key = process.env.RAPIDAPI_KEY;
    if (!key) throw new Error('RAPIDAPI_KEY not set');
    this.apiKey = key;
  }

  static isConfigured(): boolean {
    return !!process.env.RAPIDAPI_KEY;
  }

  async scrape(username: string, limit: number): Promise<PostData[]> {
    const response = await fetch(
      `https://instagram-scraper-stable-api.p.rapidapi.com/user/posts?username=${encodeURIComponent(username)}&count=${limit}`,
      {
        headers: {
          'x-rapidapi-key': this.apiKey,
          'x-rapidapi-host': 'instagram-scraper-stable-api.p.rapidapi.com',
        },
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`RapidAPI request failed (${response.status}): ${body}`);
    }

    const data = (await response.json()) as { data?: any[] };
    const items = data.data || [];
    if (items.length === 0) {
      throw new Error(`No posts returned by RapidAPI for ${username}`);
    }

    return items.slice(0, limit).map((item: any) => ({
      id: item.code || item.id || String(Date.now()),
      type: this.detectType(item),
      mediaUrls: this.extractUrls(item),
      caption: item.caption?.text || '',
      timestamp: item.taken_at
        ? new Date(item.taken_at * 1000).toISOString()
        : undefined,
      thumbnailUrl: item.display_url || item.image_url,
    }));
  }

  private detectType(item: any): 'image' | 'video' | 'carousel' {
    if (item.video_url) return 'video';
    if (item.carousel_media) return 'carousel';
    return 'image';
  }

  private extractUrls(item: any): string[] {
    if (Array.isArray(item.carousel_media)) {
      return item.carousel_media
        .map((m: any) => m.video_url || m.image_url || m.display_url)
        .filter(Boolean);
    }
    const url = item.video_url || item.image_url || item.display_url;
    return url ? [url] : [];
  }
}
