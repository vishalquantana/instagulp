# Instagulp Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a web service that scrapes Instagram profiles, downloads media, uploads to S3, and displays results in a gallery with real-time progress.

**Architecture:** Node.js Express API with BullMQ + Redis job queue. Multi-strategy scraping chain (no-auth -> managed APIs -> Python subprocess). React + Vite frontend with SSE for real-time progress. Vultr Object Storage (S3-compatible) for media.

**Tech Stack:** Node.js, TypeScript, Express, BullMQ, Redis, React, Vite, @aws-sdk/client-s3, @aduptive/instagram-scraper, instagrapi (Python)

**Spec:** `docs/superpowers/specs/2026-03-10-instagulp-design.md`

---

## File Structure

### Files to Create

**Server:**
- `server/providers/types.ts` — Provider interface, PostData type, SSE event types
- `server/utils/instagram.ts` — Instagram URL parsing and username extraction
- `server/services/s3.ts` — S3 upload service (Vultr Object Storage)
- `server/services/downloader.ts` — Download media files from URLs to /tmp
- `server/services/strategy.ts` — Strategy chain: try providers in order
- `server/providers/no-auth.ts` — @aduptive/instagram-scraper provider
- `server/providers/apify.ts` — Apify REST API provider
- `server/providers/rapidapi.ts` — RapidAPI provider
- `server/providers/hikerapi.ts` — HikerAPI provider
- `server/providers/python.ts` — Python subprocess provider (instagrapi)
- `server/queue.ts` — BullMQ queue definition and worker process
- `server/index.ts` — Express app with REST + SSE endpoints

**Client:**
- `client/index.html` — HTML entry point
- `client/src/main.tsx` — React entry point
- `client/src/App.tsx` — Main app component with routing logic
- `client/src/hooks/useScrapeJob.ts` — SSE hook for job progress
- `client/src/components/UrlInput.tsx` — URL input form
- `client/src/components/Progress.tsx` — Progress display
- `client/src/components/Gallery.tsx` — Media gallery grid
- `client/vite.config.ts` — Vite config with API proxy

**Config:**
- `package.json` — Root package.json with all dependencies and scripts
- `tsconfig.json` — TypeScript config
- `tsconfig.server.json` — Server-specific TS config
- `scripts/scrape.py` — Python instagrapi scraper
- `scripts/requirements.txt` — Python dependencies

**Tests:**
- `server/__tests__/instagram.test.ts` — URL parsing tests
- `server/__tests__/s3.test.ts` — S3 upload integration test
- `server/__tests__/strategy.test.ts` — Strategy chain tests

---

## Chunk 1: Project Scaffolding & Core Types

### Task 1: Initialize project with package.json and TypeScript config

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `tsconfig.server.json`
- Create: `.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "instagulp",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "concurrently \"npm run dev:server\" \"npm run dev:client\"",
    "dev:server": "tsx watch server/index.ts",
    "dev:client": "vite --config client/vite.config.ts",
    "build:client": "vite build --config client/vite.config.ts",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@aws-sdk/client-s3": "^3.700.0",
    "bullmq": "^5.30.0",
    "cors": "^2.8.5",
    "dotenv": "^16.4.0",
    "express": "^4.21.0",
    "ioredis": "^5.4.0",
    "uuid": "^11.0.0"
  },
  "devDependencies": {
    "@types/cors": "^2.8.17",
    "@types/express": "^5.0.0",
    "@types/node": "^22.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@types/uuid": "^10.0.0",
    "@vitejs/plugin-react": "^4.3.0",
    "concurrently": "^9.1.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "vite": "^6.0.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "esModuleInterop": true,
    "strict": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "exclude": ["node_modules", "dist"]
}
```

- [ ] **Step 3: Create tsconfig.server.json**

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "outDir": "./dist/server",
    "rootDir": "./server"
  },
  "include": ["server/**/*"]
}
```

- [ ] **Step 4: Create .gitignore**

```
node_modules/
dist/
.env
*.log
/tmp/instagulp/
```

- [ ] **Step 5: Update .env with new variables**

Append to existing `.env`:
```env

# Redis
REDIS_URL=redis://localhost:6379

# Managed API keys (optional, enable providers)
APIFY_TOKEN=
RAPIDAPI_KEY=
HIKERAPI_KEY=

# Python provider (optional, needs throwaway account)
INSTAGRAM_USERNAME=
INSTAGRAM_PASSWORD=

# Server
PORT=3001
```

- [ ] **Step 6: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created, `package-lock.json` generated

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json tsconfig.server.json .gitignore
git commit -m "chore: initialize project with dependencies and TypeScript config"
```

Note: Do NOT commit `.env` — it contains real secrets. It is already in `.gitignore`.

---

### Task 2: Define core types (Provider interface, PostData, SSE events)

**Files:**
- Create: `server/providers/types.ts`

- [ ] **Step 1: Write the types file**

```typescript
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
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit --project tsconfig.server.json`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add server/providers/types.ts
git commit -m "feat: add core types for providers, SSE events, and job data"
```

---

### Task 3: Instagram URL parsing utility with tests

**Files:**
- Create: `server/utils/instagram.ts`
- Create: `server/__tests__/instagram.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
import { describe, it, expect } from 'vitest';
import { extractUsername, isValidInstagramUrl } from '../utils/instagram.js';

describe('extractUsername', () => {
  it('extracts username from standard profile URL', () => {
    expect(extractUsername('https://www.instagram.com/natgeo/')).toBe('natgeo');
  });

  it('extracts username without trailing slash', () => {
    expect(extractUsername('https://www.instagram.com/natgeo')).toBe('natgeo');
  });

  it('extracts username from URL without www', () => {
    expect(extractUsername('https://instagram.com/natgeo')).toBe('natgeo');
  });

  it('extracts username from mobile URL', () => {
    expect(extractUsername('https://m.instagram.com/natgeo/')).toBe('natgeo');
  });

  it('extracts username with dots and underscores', () => {
    expect(extractUsername('https://www.instagram.com/user.name_123/')).toBe('user.name_123');
  });

  it('returns null for non-Instagram URL', () => {
    expect(extractUsername('https://twitter.com/user')).toBeNull();
  });

  it('returns null for Instagram post URL', () => {
    expect(extractUsername('https://www.instagram.com/p/ABC123/')).toBeNull();
  });

  it('returns null for Instagram reel URL', () => {
    expect(extractUsername('https://www.instagram.com/reel/ABC123/')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(extractUsername('')).toBeNull();
  });

  it('returns null for invalid URL', () => {
    expect(extractUsername('not-a-url')).toBeNull();
  });
});

describe('isValidInstagramUrl', () => {
  it('returns true for valid profile URL', () => {
    expect(isValidInstagramUrl('https://www.instagram.com/natgeo/')).toBe(true);
  });

  it('returns false for post URL', () => {
    expect(isValidInstagramUrl('https://www.instagram.com/p/ABC123/')).toBe(false);
  });

  it('returns false for non-Instagram URL', () => {
    expect(isValidInstagramUrl('https://twitter.com/user')).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run server/__tests__/instagram.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write the implementation**

```typescript
const INSTAGRAM_PROFILE_REGEX = /^https?:\/\/(?:www\.|m\.)?instagram\.com\/([a-zA-Z0-9_.]+)\/?$/;

// Non-profile path segments that look like usernames but aren't
const RESERVED_PATHS = new Set([
  'p', 'reel', 'reels', 'stories', 'explore', 'accounts',
  'direct', 'tv', 'about', 'legal', 'developer',
]);

export function extractUsername(url: string): string | null {
  if (!url) return null;

  try {
    const match = url.trim().match(INSTAGRAM_PROFILE_REGEX);
    if (!match) return null;

    const username = match[1];
    if (RESERVED_PATHS.has(username.toLowerCase())) return null;

    return username;
  } catch {
    return null;
  }
}

export function isValidInstagramUrl(url: string): boolean {
  return extractUsername(url) !== null;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run server/__tests__/instagram.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add server/utils/instagram.ts server/__tests__/instagram.test.ts
git commit -m "feat: add Instagram URL parsing with tests"
```

---

## Chunk 2: S3 Upload Service & Media Downloader

### Task 4: S3 upload service

**Files:**
- Create: `server/services/s3.ts`

- [ ] **Step 1: Write the S3 service**

```typescript
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

let s3Client: S3Client | null = null;

function getClient(): S3Client {
  if (!s3Client) {
    s3Client = new S3Client({
      region: process.env.AWS_REGION || 'us-east-1',
      endpoint: process.env.AWS_S3_ENDPOINT,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
      forcePathStyle: true, // Required for Vultr/MinIO S3-compatible stores
    });
  }
  return s3Client;
}

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
};

export async function uploadToS3(
  localPath: string,
  s3Key: string,
): Promise<string> {
  const bucket = process.env.S3_BUCKET!;
  const ext = path.extname(localPath).toLowerCase();
  const contentType = CONTENT_TYPES[ext] || 'application/octet-stream';

  const fileBody = await readFile(localPath);

  await getClient().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: s3Key,
      Body: fileBody,
      ContentType: contentType,
      ACL: 'public-read',
    }),
  );

  // Construct the public URL
  const endpoint = process.env.AWS_S3_ENDPOINT!;
  return `${endpoint}/${bucket}/${s3Key}`;
}

export function buildS3Key(
  username: string,
  jobId: string,
  postId: string,
  index: number,
  ext: string,
): string {
  const suffix = index > 0 ? `-${index}` : '';
  return `instagulp/${username}/${jobId}/${postId}${suffix}${ext}`;
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit --project tsconfig.server.json`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add server/services/s3.ts
git commit -m "feat: add S3 upload service for Vultr Object Storage"
```

---

### Task 5: Media downloader service

**Files:**
- Create: `server/services/downloader.ts`

- [ ] **Step 1: Write the downloader**

```typescript
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const BASE_TMP = '/tmp/instagulp';

export async function createJobTmpDir(jobId: string): Promise<string> {
  const dir = path.join(BASE_TMP, jobId);
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function cleanupJobTmpDir(jobId: string): Promise<void> {
  const dir = path.join(BASE_TMP, jobId);
  await rm(dir, { recursive: true, force: true });
}

function guessExtension(url: string, contentType?: string): string {
  // Try URL path first
  const urlPath = new URL(url).pathname;
  const ext = path.extname(urlPath).split('?')[0];
  if (ext && ext.length <= 5) return ext;

  // Fall back to content-type
  if (contentType?.includes('video')) return '.mp4';
  if (contentType?.includes('png')) return '.png';
  if (contentType?.includes('webp')) return '.webp';
  return '.jpg';
}

export interface DownloadedFile {
  localPath: string;
  extension: string;
}

export async function downloadMedia(
  url: string,
  tmpDir: string,
  filename?: string,
): Promise<DownloadedFile> {
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    },
  });

  if (!response.ok) {
    throw new Error(`Download failed: ${response.status} ${response.statusText} for ${url}`);
  }

  const contentType = response.headers.get('content-type') || undefined;
  const extension = guessExtension(url, contentType);
  const name = filename || randomUUID();
  const localPath = path.join(tmpDir, `${name}${extension}`);

  const buffer = Buffer.from(await response.arrayBuffer());
  await writeFile(localPath, buffer);

  return { localPath, extension };
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit --project tsconfig.server.json`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add server/services/downloader.ts
git commit -m "feat: add media downloader service"
```

---

## Chunk 3: Scraping Providers

### Task 6: NoAuth provider (@aduptive/instagram-scraper)

**Files:**
- Create: `server/providers/no-auth.ts`

- [ ] **Step 1: Install the package**

Run: `npm install @aduptive/instagram-scraper`

- [ ] **Step 2: Write the provider**

```typescript
import type { ScrapingProvider, PostData } from './types.js';

export class NoAuthProvider implements ScrapingProvider {
  name = 'NoAuth';

  async scrape(username: string, limit: number): Promise<PostData[]> {
    // Dynamic import since this package may not have types
    const { InstagramScraper } = await import('@aduptive/instagram-scraper');
    const scraper = new InstagramScraper({
      rateLimitPerMinute: 30,
    });

    const profile = await scraper.getProfile(username);
    if (!profile) {
      throw new Error(`Profile not found: ${username}`);
    }

    const posts = await scraper.getPosts(username, limit);
    if (!posts || posts.length === 0) {
      throw new Error(`No posts found for ${username}`);
    }

    return posts.slice(0, limit).map((post: any) => ({
      id: post.shortcode || post.id || String(Date.now()),
      type: post.is_video ? 'video' : (post.edge_sidecar_to_children ? 'carousel' : 'image'),
      mediaUrls: this.extractMediaUrls(post),
      caption: post.edge_media_to_caption?.edges?.[0]?.node?.text || post.caption || '',
      timestamp: post.taken_at_timestamp
        ? new Date(post.taken_at_timestamp * 1000).toISOString()
        : undefined,
      thumbnailUrl: post.display_url || post.thumbnail_src,
    }));
  }

  private extractMediaUrls(post: any): string[] {
    // Carousel posts
    if (post.edge_sidecar_to_children?.edges) {
      return post.edge_sidecar_to_children.edges.map((edge: any) => {
        const node = edge.node;
        return node.is_video ? node.video_url : node.display_url;
      });
    }
    // Single video or image
    if (post.is_video && post.video_url) {
      return [post.video_url];
    }
    return [post.display_url || post.thumbnail_src];
  }
}
```

Note: The `@aduptive/instagram-scraper` API shape may differ from what's assumed above. The implementer should `npm install @aduptive/instagram-scraper`, check the actual exported API (`node -e "const m = await import('@aduptive/instagram-scraper'); console.log(Object.keys(m))"`), and adapt the code accordingly. The key contract is: return `PostData[]` matching the interface.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit --project tsconfig.server.json`
Expected: No errors (may need to add a declaration file for the untyped package)

- [ ] **Step 4: Commit**

```bash
git add server/providers/no-auth.ts
git commit -m "feat: add NoAuth provider using @aduptive/instagram-scraper"
```

---

### Task 7: Apify provider

**Files:**
- Create: `server/providers/apify.ts`

- [ ] **Step 1: Write the provider**

```typescript
import type { ScrapingProvider, PostData } from './types.js';

const APIFY_BASE = 'https://api.apify.com/v2';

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
    // Start the Apify actor run
    const runResponse = await fetch(
      `${APIFY_BASE}/acts/sones~instagram-posts-scraper-lowcost/runs?token=${this.token}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          directUrls: [`https://www.instagram.com/${username}/`],
          resultsLimit: limit,
        }),
      },
    );

    if (!runResponse.ok) {
      throw new Error(`Apify run failed: ${runResponse.status}`);
    }

    const run = await runResponse.json() as { data: { id: string } };
    const runId = run.data.id;

    // Poll for completion (max 2 minutes)
    const result = await this.waitForRun(runId);
    return this.mapResults(result);
  }

  private async waitForRun(runId: string): Promise<any[]> {
    const maxWait = 120_000;
    const pollInterval = 5_000;
    const start = Date.now();

    while (Date.now() - start < maxWait) {
      const statusRes = await fetch(
        `${APIFY_BASE}/actor-runs/${runId}?token=${this.token}`,
      );
      const status = await statusRes.json() as { data: { status: string } };

      if (status.data.status === 'SUCCEEDED') {
        const datasetRes = await fetch(
          `${APIFY_BASE}/actor-runs/${runId}/dataset/items?token=${this.token}`,
        );
        return (await datasetRes.json()) as any[];
      }

      if (status.data.status === 'FAILED' || status.data.status === 'ABORTED') {
        throw new Error(`Apify run ${status.data.status}`);
      }

      await new Promise((r) => setTimeout(r, pollInterval));
    }

    throw new Error('Apify run timed out');
  }

  private mapResults(items: any[]): PostData[] {
    return items.map((item) => ({
      id: item.shortCode || item.id || String(Date.now()),
      type: item.type === 'Video' ? 'video' : item.type === 'Sidecar' ? 'carousel' : 'image',
      mediaUrls: item.type === 'Sidecar' && item.childPosts
        ? item.childPosts.map((c: any) => c.displayUrl || c.videoUrl)
        : [item.videoUrl || item.displayUrl],
      caption: item.caption || '',
      timestamp: item.timestamp,
      thumbnailUrl: item.displayUrl,
    }));
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add server/providers/apify.ts
git commit -m "feat: add Apify managed API provider"
```

---

### Task 8: RapidAPI provider

**Files:**
- Create: `server/providers/rapidapi.ts`

- [ ] **Step 1: Write the provider**

```typescript
import type { ScrapingProvider, PostData } from './types.js';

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
      throw new Error(`RapidAPI request failed: ${response.status}`);
    }

    const data = await response.json() as { data?: any[] };
    const items = data.data || [];

    if (items.length === 0) {
      throw new Error(`No posts returned for ${username}`);
    }

    return items.slice(0, limit).map((item: any) => ({
      id: item.code || item.id || String(Date.now()),
      type: item.video_url ? 'video' : (item.carousel_media ? 'carousel' : 'image'),
      mediaUrls: item.carousel_media
        ? item.carousel_media.map((m: any) => m.video_url || m.image_url || m.display_url)
        : [item.video_url || item.image_url || item.display_url],
      caption: item.caption?.text || '',
      timestamp: item.taken_at ? new Date(item.taken_at * 1000).toISOString() : undefined,
      thumbnailUrl: item.display_url || item.image_url,
    }));
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add server/providers/rapidapi.ts
git commit -m "feat: add RapidAPI provider"
```

---

### Task 9: HikerAPI provider

**Files:**
- Create: `server/providers/hikerapi.ts`

- [ ] **Step 1: Write the provider**

```typescript
import type { ScrapingProvider, PostData } from './types.js';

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
    // First get user ID
    const userRes = await fetch(
      `https://api.hikerapi.com/v1/user/by/username?username=${encodeURIComponent(username)}`,
      { headers: { 'x-access-key': this.apiKey } },
    );

    if (!userRes.ok) {
      throw new Error(`HikerAPI user lookup failed: ${userRes.status}`);
    }

    const user = await userRes.json() as { pk: number; is_private?: boolean };
    if (user.is_private) {
      throw new Error('Profile is private');
    }

    // Then get media
    const mediaRes = await fetch(
      `https://api.hikerapi.com/v1/user/medias?user_id=${user.pk}&amount=${limit}`,
      { headers: { 'x-access-key': this.apiKey } },
    );

    if (!mediaRes.ok) {
      throw new Error(`HikerAPI media request failed: ${mediaRes.status}`);
    }

    const items = await mediaRes.json() as any[];

    return items.slice(0, limit).map((item: any) => ({
      id: item.code || item.pk || String(Date.now()),
      type: item.media_type === 2 ? 'video' : item.media_type === 8 ? 'carousel' : 'image',
      mediaUrls: item.resources
        ? item.resources.map((r: any) => r.video_url || r.thumbnail_url)
        : [item.video_url || item.thumbnail_url],
      caption: item.caption_text || '',
      timestamp: item.taken_at ? new Date(item.taken_at * 1000).toISOString() : undefined,
      thumbnailUrl: item.thumbnail_url,
    }));
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add server/providers/hikerapi.ts
git commit -m "feat: add HikerAPI provider"
```

---

### Task 10: Python provider (instagrapi subprocess)

**Files:**
- Create: `server/providers/python.ts`
- Create: `scripts/scrape.py`
- Create: `scripts/requirements.txt`

- [ ] **Step 1: Write requirements.txt**

```
instagrapi>=2.0.0
```

- [ ] **Step 2: Write the Python scraper script**

```python
#!/usr/bin/env python3
"""Instagram scraper using instagrapi. Outputs JSON to stdout."""

import json
import sys
import os

def main():
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: scrape.py <username> <limit>"}))
        sys.exit(1)

    username = sys.argv[1]
    limit = int(sys.argv[2])

    ig_user = os.environ.get("INSTAGRAM_USERNAME")
    ig_pass = os.environ.get("INSTAGRAM_PASSWORD")

    if not ig_user or not ig_pass:
        print("INSTAGRAM_USERNAME and INSTAGRAM_PASSWORD required", file=sys.stderr)
        sys.exit(1)

    from instagrapi import Client

    cl = Client()
    try:
        cl.login(ig_user, ig_pass)
    except Exception as e:
        print(f"Login failed: {str(e)}", file=sys.stderr)
        sys.exit(1)

    try:
        user_id = cl.user_id_from_username(username)
        medias = cl.user_medias(user_id, amount=limit)
    except Exception as e:
        print(f"Scrape failed: {str(e)}", file=sys.stderr)
        sys.exit(1)

    posts = []
    for m in medias[:limit]:
        media_urls = []
        media_type = "image"

        if m.media_type == 8 and m.resources:
            media_type = "carousel"
            for r in m.resources:
                if r.video_url:
                    media_urls.append(str(r.video_url))
                elif r.thumbnail_url:
                    media_urls.append(str(r.thumbnail_url))
        elif m.media_type == 2 and m.video_url:
            media_type = "video"
            media_urls.append(str(m.video_url))
        else:
            if m.thumbnail_url:
                media_urls.append(str(m.thumbnail_url))

        posts.append({
            "id": m.code or str(m.pk),
            "type": media_type,
            "mediaUrls": media_urls,
            "caption": m.caption_text or "",
            "timestamp": m.taken_at.isoformat() if m.taken_at else None,
            "thumbnailUrl": str(m.thumbnail_url) if m.thumbnail_url else None,
        })

    print(json.dumps(posts))


if __name__ == "__main__":
    main()
```

- [ ] **Step 3: Write the Node.js Python provider**

```typescript
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ScrapingProvider, PostData } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class PythonProvider implements ScrapingProvider {
  name = 'Python';

  static isConfigured(): boolean {
    return !!process.env.INSTAGRAM_USERNAME && !!process.env.INSTAGRAM_PASSWORD;
  }

  async scrape(username: string, limit: number): Promise<PostData[]> {
    const scriptPath = path.resolve(__dirname, '../../scripts/scrape.py');

    return new Promise((resolve, reject) => {
      const proc = spawn('python3', [scriptPath, username, String(limit)], {
        env: {
          ...process.env,
        },
        timeout: 60_000,
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`Python scraper exited with code ${code}: ${stderr}`));
          return;
        }

        try {
          const result = JSON.parse(stdout);
          if (result.error) {
            reject(new Error(result.error));
            return;
          }
          resolve(result as PostData[]);
        } catch (e) {
          reject(new Error(`Failed to parse Python output: ${stdout.slice(0, 200)}`));
        }
      });

      proc.on('error', (err) => {
        reject(new Error(`Failed to spawn Python: ${err.message}`));
      });
    });
  }
}
```

- [ ] **Step 4: Commit**

```bash
git add server/providers/python.ts scripts/scrape.py scripts/requirements.txt
git commit -m "feat: add Python provider using instagrapi subprocess"
```

---

## Chunk 4: Strategy Chain & Job Queue

### Task 11: Strategy chain service

**Files:**
- Create: `server/services/strategy.ts`
- Create: `server/__tests__/strategy.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run server/__tests__/strategy.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write the strategy chain**

```typescript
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run server/__tests__/strategy.test.ts`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add server/services/strategy.ts server/__tests__/strategy.test.ts
git commit -m "feat: add strategy chain with fallback and tests"
```

---

### Task 12: BullMQ queue and worker

**Files:**
- Create: `server/queue.ts`

- [ ] **Step 1: Write the queue and worker**

```typescript
import { Queue, QueueEvents, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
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
import path from 'node:path';

const QUEUE_NAME = 'scrape-jobs';

const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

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
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit --project tsconfig.server.json`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add server/queue.ts
git commit -m "feat: add BullMQ queue and worker with download/upload pipeline"
```

---

## Chunk 5: Express API Server

### Task 13: Express server with REST + SSE endpoints

**Files:**
- Create: `server/index.ts`

- [ ] **Step 1: Write the Express server**

```typescript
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
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit --project tsconfig.server.json`
Expected: No errors

- [ ] **Step 3: Test server starts**

Run: `npx tsx server/index.ts` (requires Redis running)
Expected: Console output "Instagulp API running on http://localhost:3001"
Stop the server with Ctrl+C.

- [ ] **Step 4: Commit**

```bash
git add server/index.ts
git commit -m "feat: add Express API with REST and SSE endpoints"
```

---

## Chunk 6: React Frontend

### Task 14: Vite config and HTML entry point

**Files:**
- Create: `client/vite.config.ts`
- Create: `client/index.html`
- Create: `client/src/main.tsx`

- [ ] **Step 1: Write vite.config.ts**

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  root: './client',
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: '../dist/client',
  },
});
```

- [ ] **Step 2: Write index.html**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Instagulp</title>
    <style>
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        background: #0a0a0a;
        color: #e5e5e5;
        min-height: 100vh;
      }
      #root { max-width: 1200px; margin: 0 auto; padding: 2rem; }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 3: Write main.tsx**

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

- [ ] **Step 4: Verify Vite starts**

Run: `npx vite --config client/vite.config.ts`
Expected: Vite dev server starts on http://localhost:5173
Stop with Ctrl+C.

- [ ] **Step 5: Commit**

```bash
git add client/vite.config.ts client/index.html client/src/main.tsx
git commit -m "feat: add Vite config and HTML entry point"
```

---

### Task 15: SSE hook (useScrapeJob)

**Files:**
- Create: `client/src/hooks/useScrapeJob.ts`

- [ ] **Step 1: Write the hook**

```typescript
import { useState, useCallback, useRef, useEffect } from 'react';

export type JobStage = 'idle' | 'starting' | 'scraping' | 'downloading' | 'uploading' | 'complete' | 'error';

export interface MediaItem {
  postId: string;
  mediaType: string;
  s3Url: string;
  caption?: string;
  index: number;
}

export interface ProgressInfo {
  stage: string;
  message: string;
  provider?: string;
  current?: number;
  total?: number;
}

export interface ScrapeJobState {
  jobId: string | null;
  stage: JobStage;
  progress: ProgressInfo | null;
  media: MediaItem[];
  error: string | null;
  errorDetails: string[];
  providerName: string;
  totalMedia: number;
}

export function useScrapeJob() {
  const [state, setState] = useState<ScrapeJobState>({
    jobId: null,
    stage: 'idle',
    progress: null,
    media: [],
    error: null,
    errorDetails: [],
    providerName: '',
    totalMedia: 0,
  });

  const eventSourceRef = useRef<EventSource | null>(null);

  // Cleanup EventSource on unmount to prevent connection leaks
  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  const startScrape = useCallback(async (url: string) => {
    // Reset state
    setState({
      jobId: null,
      stage: 'starting',
      progress: null,
      media: [],
      error: null,
      errorDetails: [],
      providerName: '',
      totalMedia: 0,
    });

    // Close any existing SSE connection
    eventSourceRef.current?.close();

    try {
      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      if (!res.ok) {
        const data = await res.json();
        setState((s) => ({ ...s, stage: 'error', error: data.error || 'Request failed' }));
        return;
      }

      const { jobId } = await res.json();
      setState((s) => ({ ...s, jobId }));

      // Connect to SSE stream
      const es = new EventSource(`/api/scrape/${jobId}/stream`);
      eventSourceRef.current = es;

      es.addEventListener('progress', (e) => {
        const data = JSON.parse(e.data);
        setState((s) => ({
          ...s,
          stage: data.stage === 'provider' ? 'scraping' : data.stage,
          progress: data,
          providerName: data.provider || s.providerName,
        }));
      });

      es.addEventListener('media', (e) => {
        const data = JSON.parse(e.data);
        setState((s) => ({
          ...s,
          media: [...s.media, data],
        }));
      });

      es.addEventListener('complete', (e) => {
        const data = JSON.parse(e.data);
        setState((s) => ({
          ...s,
          stage: 'complete',
          providerName: data.provider,
          totalMedia: data.totalMedia,
        }));
        es.close();
      });

      es.addEventListener('error', (e) => {
        // SSE error event — could be connection loss or server error
        try {
          const data = JSON.parse((e as MessageEvent).data);
          setState((s) => ({
            ...s,
            stage: 'error',
            error: data.message,
            errorDetails: data.details || [],
          }));
        } catch {
          // Connection error, not a parsed server error
          setState((s) => ({
            ...s,
            stage: 'error',
            error: 'Connection lost',
          }));
        }
        es.close();
      });
    } catch (err) {
      setState((s) => ({
        ...s,
        stage: 'error',
        error: err instanceof Error ? err.message : 'Unknown error',
      }));
    }
  }, []);

  const reset = useCallback(() => {
    eventSourceRef.current?.close();
    setState({
      jobId: null,
      stage: 'idle',
      progress: null,
      media: [],
      error: null,
      errorDetails: [],
      providerName: '',
      totalMedia: 0,
    });
  }, []);

  return { ...state, startScrape, reset };
}
```

- [ ] **Step 2: Commit**

```bash
git add client/src/hooks/useScrapeJob.ts
git commit -m "feat: add SSE hook for scrape job progress tracking"
```

---

### Task 16: Frontend components (UrlInput, Progress, Gallery, App)

**Files:**
- Create: `client/src/components/UrlInput.tsx`
- Create: `client/src/components/Progress.tsx`
- Create: `client/src/components/Gallery.tsx`
- Create: `client/src/App.tsx`

- [ ] **Step 1: Write UrlInput component**

```tsx
import { useState } from 'react';

interface UrlInputProps {
  onSubmit: (url: string) => void;
  disabled: boolean;
}

export function UrlInput({ onSubmit, disabled }: UrlInputProps) {
  const [url, setUrl] = useState('');

  const isValid = /^https?:\/\/(www\.|m\.)?instagram\.com\/[a-zA-Z0-9_.]+\/?$/.test(url.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isValid && !disabled) {
      onSubmit(url.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '12px', marginBottom: '2rem' }}>
      <input
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://www.instagram.com/username/"
        disabled={disabled}
        style={{
          flex: 1,
          padding: '12px 16px',
          fontSize: '16px',
          borderRadius: '8px',
          border: '1px solid #333',
          background: '#1a1a1a',
          color: '#e5e5e5',
          outline: 'none',
        }}
      />
      <button
        type="submit"
        disabled={!isValid || disabled}
        style={{
          padding: '12px 24px',
          fontSize: '16px',
          borderRadius: '8px',
          border: 'none',
          background: isValid && !disabled ? '#3b82f6' : '#333',
          color: isValid && !disabled ? '#fff' : '#666',
          cursor: isValid && !disabled ? 'pointer' : 'not-allowed',
          fontWeight: 600,
        }}
      >
        Scrape
      </button>
    </form>
  );
}
```

- [ ] **Step 2: Write Progress component**

```tsx
import type { ProgressInfo, JobStage } from '../hooks/useScrapeJob.js';

interface ProgressProps {
  stage: JobStage;
  progress: ProgressInfo | null;
  providerName: string;
  error: string | null;
  errorDetails: string[];
}

const STAGE_LABELS: Record<string, string> = {
  starting: 'Starting...',
  scraping: 'Scraping profile...',
  downloading: 'Downloading media...',
  uploading: 'Uploading to S3...',
  complete: 'Complete!',
  error: 'Failed',
};

export function Progress({ stage, progress, providerName, error, errorDetails }: ProgressProps) {
  if (stage === 'idle') return null;

  const getPercentage = (): number => {
    if (stage === 'complete') return 100;
    if (!progress?.current || !progress?.total) return 0;
    return Math.round((progress.current / progress.total) * 100);
  };

  const pct = getPercentage();

  return (
    <div style={{ marginBottom: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
        <span style={{ fontWeight: 600 }}>
          {STAGE_LABELS[stage] || stage}
          {providerName ? ` (${providerName})` : ''}
        </span>
        {pct > 0 && <span>{pct}%</span>}
      </div>

      <div style={{
        height: '6px',
        background: '#1a1a1a',
        borderRadius: '3px',
        overflow: 'hidden',
      }}>
        <div style={{
          height: '100%',
          width: `${stage === 'complete' ? 100 : Math.max(pct, 5)}%`,
          background: stage === 'error' ? '#ef4444' : stage === 'complete' ? '#22c55e' : '#3b82f6',
          borderRadius: '3px',
          transition: 'width 0.3s ease',
        }} />
      </div>

      {progress?.message && (
        <p style={{ marginTop: '8px', color: '#999', fontSize: '14px' }}>{progress.message}</p>
      )}

      {error && (
        <div style={{ marginTop: '12px', padding: '12px', background: '#1c1517', borderRadius: '8px', border: '1px solid #442024' }}>
          <p style={{ color: '#ef4444', fontWeight: 600 }}>{error}</p>
          {errorDetails.length > 0 && (
            <ul style={{ marginTop: '8px', paddingLeft: '20px', color: '#999', fontSize: '13px' }}>
              {errorDetails.map((d, i) => <li key={i}>{d}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Write Gallery component**

```tsx
import { useState } from 'react';
import type { MediaItem } from '../hooks/useScrapeJob.js';

interface GalleryProps {
  media: MediaItem[];
}

export function Gallery({ media }: GalleryProps) {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  if (media.length === 0) return null;

  const handleCopy = (url: string, index: number) => {
    navigator.clipboard.writeText(url);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div>
      <h2 style={{ marginBottom: '16px', fontSize: '20px' }}>
        Media ({media.length} items)
      </h2>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
        gap: '16px',
      }}>
        {media.map((item, i) => (
          <div key={`${item.postId}-${i}`} style={{
            background: '#1a1a1a',
            borderRadius: '12px',
            overflow: 'hidden',
            border: '1px solid #222',
          }}>
            <div style={{ aspectRatio: '1', overflow: 'hidden', background: '#111' }}>
              {item.mediaType === 'video' ? (
                <video
                  src={item.s3Url}
                  controls
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <img
                  src={item.s3Url}
                  alt={item.caption || 'Instagram post'}
                  loading="lazy"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
            </div>
            <div style={{ padding: '12px' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: item.caption ? '8px' : 0,
              }}>
                <span style={{
                  fontSize: '12px',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  background: item.mediaType === 'video' ? '#7c3aed' : '#2563eb',
                  color: '#fff',
                  textTransform: 'uppercase',
                  fontWeight: 600,
                }}>
                  {item.mediaType}
                </span>
                <button
                  onClick={() => handleCopy(item.s3Url, i)}
                  style={{
                    fontSize: '12px',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    border: '1px solid #333',
                    background: 'transparent',
                    color: copiedIndex === i ? '#22c55e' : '#999',
                    cursor: 'pointer',
                  }}
                >
                  {copiedIndex === i ? 'Copied!' : 'Copy URL'}
                </button>
              </div>
              {item.caption && (
                <p style={{
                  fontSize: '13px',
                  color: '#999',
                  lineHeight: 1.4,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                }}>
                  {item.caption}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Write App component**

```tsx
import { UrlInput } from './components/UrlInput.js';
import { Progress } from './components/Progress.js';
import { Gallery } from './components/Gallery.js';
import { useScrapeJob } from './hooks/useScrapeJob.js';

export function App() {
  const job = useScrapeJob();

  const isRunning = job.stage !== 'idle' && job.stage !== 'complete' && job.stage !== 'error';

  return (
    <div>
      <header style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '4px' }}>
          Instagulp
        </h1>
        <p style={{ color: '#666' }}>
          Paste an Instagram profile URL to download and preview media
        </p>
      </header>

      <UrlInput onSubmit={job.startScrape} disabled={isRunning} />

      <Progress
        stage={job.stage}
        progress={job.progress}
        providerName={job.providerName}
        error={job.error}
        errorDetails={job.errorDetails}
      />

      <Gallery media={job.media} />

      {(job.stage === 'complete' || job.stage === 'error') && (
        <button
          onClick={job.reset}
          style={{
            marginTop: '24px',
            padding: '10px 20px',
            borderRadius: '8px',
            border: '1px solid #333',
            background: 'transparent',
            color: '#e5e5e5',
            cursor: 'pointer',
            fontSize: '14px',
          }}
        >
          Scrape Another Profile
        </button>
      )}
    </div>
  );
}
```

- [ ] **Step 5: Verify frontend builds**

Run: `npx vite build --config client/vite.config.ts`
Expected: Build succeeds, output in `dist/client/`

- [ ] **Step 6: Commit**

```bash
git add client/src/components/ client/src/App.tsx
git commit -m "feat: add React frontend with URL input, progress, and gallery"
```

---

## Chunk 7: Integration & Smoke Test

### Task 17: End-to-end integration test

**Files:** No new files — this task validates everything works together.

- [ ] **Step 1: Start Redis**

Run: `docker run -d -p 6379:6379 --name instagulp-redis redis`
(Or use local Redis if already running)

- [ ] **Step 2: Start the full dev environment**

Run: `npm run dev`
Expected: Both server (port 3001) and Vite (port 5173) start

- [ ] **Step 3: Test the API endpoint directly**

Run:
```bash
curl -X POST http://localhost:3001/api/scrape \
  -H 'Content-Type: application/json' \
  -d '{"url": "https://www.instagram.com/natgeo/"}'
```
Expected: Returns `{ "jobId": "some-uuid" }`

- [ ] **Step 4: Test SSE stream**

Run:
```bash
curl -N http://localhost:3001/api/scrape/<jobId>/stream
```
Expected: SSE events stream in (progress, media, complete or error)

- [ ] **Step 5: Test frontend**

Open `http://localhost:5173` in browser.
1. Paste `https://www.instagram.com/natgeo/`
2. Click "Scrape"
3. Observe progress bar updating
4. If any provider succeeds, media should appear in gallery
5. Media URLs should be clickable and load from Vultr S3

- [ ] **Step 6: Verify S3 uploads**

Check that files exist in the bucket at `instagulp/natgeo/<jobId>/`

- [ ] **Step 7: Commit any fixes**

If any adjustments were needed during testing, commit them:
```bash
git add -A
git commit -m "fix: integration fixes from end-to-end testing"
```

---

### Task 18: Final commit and README

- [ ] **Step 1: Add .env.example (without secrets)**

Create `.env.example`:
```env
# S3-compatible storage (Vultr Object Storage)
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
S3_BUCKET=
AWS_S3_ENDPOINT=
AWS_REGION=us-east-1

# Redis
REDIS_URL=redis://localhost:6379

# Managed API keys (optional, enable providers)
APIFY_TOKEN=
RAPIDAPI_KEY=
HIKERAPI_KEY=

# Python provider (optional, needs throwaway account)
INSTAGRAM_USERNAME=
INSTAGRAM_PASSWORD=

# Server
PORT=3001
```

- [ ] **Step 2: Commit**

```bash
git add .env.example
git commit -m "chore: add .env.example for onboarding"
```
