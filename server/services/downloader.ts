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
