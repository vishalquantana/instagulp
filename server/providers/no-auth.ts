import type { ScrapingProvider, PostData } from './types.js';

/**
 * NoAuth provider — uses @aduptive/instagram-scraper which scrapes Instagram's
 * public API endpoints without authentication. Works for public profiles only.
 * Rate-limited and may break if Instagram changes their API.
 */
export class NoAuthProvider implements ScrapingProvider {
  name = 'NoAuth';

  async scrape(username: string, limit: number): Promise<PostData[]> {
    const { InstagramScraper } = await import('@aduptive/instagram-scraper');
    const scraper = new InstagramScraper({ rateLimitPerMinute: 30 });

    const result = await scraper.getPosts(username, limit);

    if (!result.success) {
      throw new Error(result.error || `Failed to scrape ${username}`);
    }

    const posts = result.posts;
    if (!posts || posts.length === 0) {
      throw new Error(`No posts found for ${username}`);
    }

    return posts.slice(0, limit).map((post) => ({
      id: post.shortcode || post.id || String(Date.now()),
      type: post.media_type,
      mediaUrls: this.extractMediaUrls(post),
      caption: post.caption || '',
      timestamp: post.timestamp
        ? new Date(post.timestamp * 1000).toISOString()
        : undefined,
      thumbnailUrl: post.display_url || post.thumbnail_url,
    }));
  }

  private extractMediaUrls(post: {
    media_type: string;
    media_items: { url: string; type: string }[];
    video_url?: string;
    display_url?: string;
    thumbnail_url?: string;
  }): string[] {
    // media_items contains the detailed media from fetchPostMedia
    if (post.media_items && post.media_items.length > 0) {
      // For carousels: all items; for video: prefer video URL; for image: image URL
      const urls = post.media_items
        .filter((item) => item.type === 'video' || item.type === 'image')
        .map((item) => item.url);
      if (urls.length > 0) return urls;
    }

    // Fallback to top-level URLs
    if (post.video_url) return [post.video_url];
    if (post.display_url) return [post.display_url];
    if (post.thumbnail_url) return [post.thumbnail_url];

    return [];
  }
}
