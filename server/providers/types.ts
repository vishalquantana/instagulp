export interface PostData {
  id: string;
  type: 'image' | 'video' | 'carousel';
  mediaUrls: string[];
  caption?: string;
  timestamp?: string;
  thumbnailUrl?: string;
}

export interface ScrapingProvider {
  name: string;
  scrape(username: string, limit: number): Promise<PostData[]>;
}

// SSE event types sent to the frontend
export type SseEvent =
  | { type: 'progress'; stage: 'provider'; message: string; provider: string }
  | { type: 'progress'; stage: 'scraping'; message: string; postsFound: number; postsTotal: number }
  | { type: 'progress'; stage: 'downloading'; message: string; current: number; total: number }
  | { type: 'progress'; stage: 'uploading'; message: string; current: number; total: number }
  | { type: 'media'; postId: string; mediaType: string; s3Url: string; caption?: string; index: number }
  | { type: 'complete'; totalMedia: number; provider: string }
  | { type: 'error'; message: string; details?: string[] };

// Job data stored in BullMQ
export interface ScrapeJobData {
  url: string;
  username: string;
  limit: number;
}

// Media item in the completed job result
export interface MediaResult {
  postId: string;
  type: 'image' | 'video';
  s3Url: string;
  caption?: string;
  timestamp?: string;
}

// Completed job result
export interface ScrapeJobResult {
  jobId: string;
  status: 'completed' | 'failed';
  username: string;
  provider: string;
  media: MediaResult[];
  error?: string;
  details?: string[];
}
