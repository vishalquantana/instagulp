import { describe, it, expect, vi } from 'vitest';
import { StrategyChain } from '../services/strategy.js';
import type { ScrapingProvider, PostData } from '../providers/types.js';

function mockProvider(name: string, result: PostData[] | Error): ScrapingProvider {
  return {
    name,
    scrape: result instanceof Error
      ? vi.fn().mockRejectedValue(result)
      : vi.fn().mockResolvedValue(result),
  };
}

const SAMPLE_POSTS: PostData[] = [
  { id: '1', type: 'image', mediaUrls: ['https://example.com/1.jpg'], caption: 'test' },
];

describe('StrategyChain', () => {
  it('returns result from first successful provider', async () => {
    const chain = new StrategyChain([
      mockProvider('A', SAMPLE_POSTS),
      mockProvider('B', SAMPLE_POSTS),
    ]);
    const result = await chain.execute('user', 20);
    expect(result.provider).toBe('A');
    expect(result.posts).toEqual(SAMPLE_POSTS);
  });

  it('falls through to next provider on failure', async () => {
    const chain = new StrategyChain([
      mockProvider('A', new Error('fail')),
      mockProvider('B', SAMPLE_POSTS),
    ]);
    const result = await chain.execute('user', 20);
    expect(result.provider).toBe('B');
    expect(result.posts).toEqual(SAMPLE_POSTS);
  });

  it('throws when all providers fail', async () => {
    const chain = new StrategyChain([
      mockProvider('A', new Error('fail A')),
      mockProvider('B', new Error('fail B')),
    ]);
    await expect(chain.execute('user', 20)).rejects.toThrow('All providers failed');
  });

  it('treats empty results as failure', async () => {
    const chain = new StrategyChain([
      mockProvider('A', []),
      mockProvider('B', SAMPLE_POSTS),
    ]);
    const result = await chain.execute('user', 20);
    expect(result.provider).toBe('B');
  });

  it('calls onProgress for each provider attempt', async () => {
    const onProgress = vi.fn();
    const chain = new StrategyChain([
      mockProvider('A', new Error('fail')),
      mockProvider('B', SAMPLE_POSTS),
    ]);
    await chain.execute('user', 20, onProgress);
    expect(onProgress).toHaveBeenCalledWith('A');
    expect(onProgress).toHaveBeenCalledWith('B');
  });
});
