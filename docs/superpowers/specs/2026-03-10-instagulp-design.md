# Instagulp - Instagram Profile Media Scraper & S3 Uploader

**Date:** 2026-03-10
**Status:** Approved

## Purpose

Build a web service that accepts an Instagram profile URL, downloads the most recent 20 posts (images and videos), uploads them to Vultr Object Storage (S3-compatible), and presents them in a preview gallery. This is the first step in an e-commerce platform feature where sellers paste their Instagram profile to import content as products.

**"Top 20"** means the 20 most recent posts from the profile. The limit is hardcoded to 20 for the PoC (not user-configurable).

## Architecture

### System Overview

```
React + Vite Frontend
  │
  ├── POST /api/scrape → { jobId }
  └── GET /api/scrape/:jobId/stream (SSE)
         │
    Node.js Express API
         │
    BullMQ + Redis (Job Queue)
         │
    Worker Process
    ├── Strategy Chain:
    │   1. NoAuthProvider (@aduptive/instagram-scraper)
    │   2. ManagedApiProvider (Apify / RapidAPI / HikerAPI)
    │   3. PythonProvider (instagrapi via subprocess)
    ├── Downloader (media → /tmp)
    └── S3 Uploader (Vultr Object Storage)
```

### Key Design Decisions

- **Multi-strategy scraping:** Try no-auth first (free, zero config), fall back to managed APIs (reliable, free tier), then self-hosted Python (most powerful, needs burner account). Resilient against any single approach breaking.
- **BullMQ + Redis:** Job queue for background processing. Supports progress events, retries, concurrency limits, and job expiry.
- **Server-Sent Events:** One-way streaming for real-time progress updates. Simple, no extra dependencies.
- **Provider abstraction:** All scrapers implement the same interface. Easy to add/remove/reorder providers.

## API Contract

### POST /api/scrape

Request:
```json
{ "url": "https://www.instagram.com/username/" }
```

Response:
```json
{ "jobId": "abc123" }
```

The server extracts the username from the URL, validates it, creates a BullMQ job with `{ url, username, limit: 20 }`, and returns the job ID.

### GET /api/scrape/:jobId/stream (SSE)

Returns a Server-Sent Events stream. Each event has a `type` field and event-specific data:

```
event: progress
data: {"type":"progress","stage":"provider","message":"Trying @aduptive/instagram-scraper...","provider":"NoAuth"}

event: progress
data: {"type":"progress","stage":"scraping","message":"Found 12 posts","postsFound":12,"postsTotal":20}

event: progress
data: {"type":"progress","stage":"downloading","message":"Downloading media 5/20","current":5,"total":20}

event: progress
data: {"type":"progress","stage":"uploading","message":"Uploading to S3 8/20","current":8,"total":20}

event: media
data: {"type":"media","postId":"abc","mediaType":"image","s3Url":"https://...","caption":"...","index":1}

event: complete
data: {"type":"complete","totalMedia":20,"provider":"NoAuth"}

event: error
data: {"type":"error","message":"All providers failed","details":["NoAuth: timeout","Apify: no API key"]}
```

`media` events are emitted as each file finishes uploading, so the gallery can render incrementally.

### GET /api/scrape/:jobId

Returns the completed job result (for reconnection / direct access):
```json
{
  "jobId": "abc123",
  "status": "completed",
  "username": "someuser",
  "provider": "NoAuth",
  "media": [
    {
      "postId": "xyz",
      "type": "image",
      "s3Url": "https://del1.vultrobjects.com/tal/instagulp/someuser/abc123/xyz.jpg",
      "caption": "...",
      "timestamp": "2026-01-15T12:00:00Z"
    }
  ]
}
```

## Component Design

### Provider Interface

```typescript
interface ScrapingProvider {
  name: string;
  scrape(username: string, limit: number): Promise<PostData[]>;
}

interface PostData {
  id: string;
  type: 'image' | 'video' | 'carousel';
  mediaUrls: string[];
  caption?: string;
  timestamp?: string;
  thumbnailUrl?: string;
}
```

### Providers

**NoAuthProvider:** Uses `@aduptive/instagram-scraper` npm package. No authentication, no config. May fail due to Instagram anti-bot measures. 30-second timeout.

**ManagedApiProvider:** Pluggable sub-providers, tried in order (first configured one wins):
1. `ApifyProvider` (APIFY_TOKEN) - Apify REST API, Lowcost scraper
2. `RapidApiProvider` (RAPIDAPI_KEY) - Instagram Scraper Stable API
3. `HikerApiProvider` (HIKERAPI_KEY) - HikerAPI/Lamadava

Only providers with their env var set are active. They are tried in the order listed above. If one fails, the next configured managed API is tried before falling through to PythonProvider.

**PythonProvider:** Spawns `python3 scripts/scrape.py <username> <limit>`. Uses instagrapi library. Outputs JSON to stdout. Requires INSTAGRAM_USERNAME and INSTAGRAM_PASSWORD env vars (instagrapi authenticates with username/password, not session ID). A `scripts/requirements.txt` provides `instagrapi` as the dependency.

### S3 Upload Service

- Uses `@aws-sdk/client-s3` with Vultr Object Storage
- Key structure: `instagulp/<username>/<jobId>/<postId>.<ext>`
- Configured via existing .env: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, S3_BUCKET, AWS_S3_ENDPOINT, AWS_REGION
- Returns public URLs (assumes bucket has public-read ACL; for PoC simplicity, no presigned URLs)
- Carousel posts: each media item in the carousel is uploaded as a separate file with key `instagulp/<username>/<jobId>/<postId>-<index>.<ext>`

### Job Queue (BullMQ)

- Queue name: `scrape-jobs`
- Concurrency: 3 concurrent jobs
- Job data: `{ url, username, limit }`
- Progress events emitted per stage
- Jobs expire from Redis after 24 hours
- Temp files cleaned up after upload

### Frontend

**URL Input page:** Paste Instagram profile URL, click "Scrape". Validates URL format client-side.

**Progress view:** Real-time SSE stream showing:
- Which provider is being tried
- Scraping progress (posts found)
- Download progress (files downloaded)
- Upload progress (files uploaded to S3)
- Completion or error

**Gallery view:** Grid of uploaded media with:
- Image thumbnails / video players
- S3 URLs (copy button)
- Post caption
- Media type indicator (image/video/carousel)

## Project Structure

```
instagulp/
├── .env
├── package.json
├── tsconfig.json
├── server/
│   ├── index.ts              # Express app + SSE endpoints
│   ├── queue.ts              # BullMQ queue + worker setup
│   ├── providers/
│   │   ├── types.ts          # Provider interface + PostData
│   │   ├── no-auth.ts        # @aduptive/instagram-scraper
│   │   ├── apify.ts          # Apify REST API
│   │   ├── rapidapi.ts       # RapidAPI
│   │   ├── hikerapi.ts       # HikerAPI
│   │   └── python.ts         # Python subprocess (instagrapi)
│   ├── services/
│   │   ├── strategy.ts       # Chain providers, try in order
│   │   ├── downloader.ts     # Download media to /tmp
│   │   └── s3.ts             # Upload to Vultr S3
│   └── utils/
│       └── instagram.ts      # URL parsing, username extraction
├── client/
│   ├── index.html
│   ├── src/
│   │   ├── App.tsx
│   │   ├── components/
│   │   │   ├── UrlInput.tsx
│   │   │   ├── Progress.tsx
│   │   │   └── Gallery.tsx
│   │   └── hooks/
│   │       └── useScrapeJob.ts
│   └── vite.config.ts
└── scripts/
    └── scrape.py             # instagrapi Python script
```

## Error Handling

### Provider Failover
- Each provider gets a 30-second timeout
- On failure/timeout/empty results, log error and try next provider
- If all fail, job fails with descriptive error listing what was tried
- Progress events include which provider is being attempted

### Instagram-Specific Errors
- Private profile: Fail fast with "Profile is private"
- Profile not found: Fail with "Profile not found"
- Rate limited: Move to next provider
- Partial results (e.g., 12 of 20): Continue with what we have, note in result

### S3 Errors
- Individual upload failure: Retry once, then skip and continue
- Bucket access error: Fail job with config error

### Job Management
- Jobs expire after 24 hours
- Temp files cleaned after S3 upload
- Max 3 concurrent jobs

### Frontend Resilience
- SSE auto-reconnection on disconnect
- Show partial results on mid-job failure
- Clear error messages per failure mode

## Testing Strategy (PoC)

- Manual testing with 2-3 known public Instagram profiles
- Integration test for S3 upload (upload test file, verify accessible)
- Unit test for URL validation (various Instagram URL formats)

## Environment Variables

```env
# Existing (Vultr S3)
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
S3_BUCKET=tal
AWS_S3_ENDPOINT=https://del1.vultrobjects.com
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

## Development Setup

### Prerequisites
- Node.js 20+
- Redis (local install or Docker: `docker run -d -p 6379:6379 redis`)
- Python 3.9+ (only needed for PythonProvider)

### Running
- `npm run dev` -- starts both Express server (port 3001) and Vite dev server (port 5173) via `concurrently`
- Vite is configured with a proxy: `/api` requests forward to `http://localhost:3001`
- Single `package.json` at the root with both client and server dependencies

### Python Setup (optional)
```bash
cd scripts && pip install -r requirements.txt
```

### Temp Files
- Downloaded media is stored in `/tmp/instagulp/<jobId>/`
- Each job gets its own subdirectory (no collisions)
- Directory is deleted after all S3 uploads complete (or on job failure)

## Tech Stack

- **Runtime:** Node.js + TypeScript
- **API:** Express
- **Queue:** BullMQ + Redis
- **Frontend:** React + Vite + TypeScript
- **S3 Client:** @aws-sdk/client-s3
- **Scraping:** @aduptive/instagram-scraper, Apify client, instagrapi (Python)
- **Progress:** Server-Sent Events (SSE)
