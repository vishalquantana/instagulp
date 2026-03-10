import type { ScrapingProvider, PostData } from '../providers/types.js';

export interface StrategyResult {
  provider: string;
  posts: PostData[];
  errors: string[];
}

// Per-provider timeout defaults (managed APIs need longer for polling)
const DEFAULT_TIMEOUTS: Record<string, number> = {
  NoAuth: 30_000,
  Apify: 150_000,    // Apify polls for run completion, needs ~2 min
  RapidAPI: 30_000,
  HikerAPI: 30_000,
  Python: 90_000,    // Python login + scrape can be slow
};

export class StrategyChain {
  constructor(private providers: ScrapingProvider[]) {}

  async execute(
    username: string,
    limit: number,
    onProgress?: (providerName: string) => void,
  ): Promise<StrategyResult> {
    const errors: string[] = [];

    for (const provider of this.providers) {
      onProgress?.(provider.name);
      const timeout = DEFAULT_TIMEOUTS[provider.name] ?? 30_000;

      try {
        const posts = await Promise.race([
          provider.scrape(username, limit),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Timeout')), timeout),
          ),
        ]);

        if (posts.length === 0) {
          errors.push(`${provider.name}: returned empty results`);
          continue;
        }

        return { provider: provider.name, posts, errors };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${provider.name}: ${message}`);
      }
    }

    const error = new Error('All providers failed');
    (error as any).details = errors;
    throw error;
  }
}
