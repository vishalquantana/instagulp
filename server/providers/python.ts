import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ScrapingProvider, PostData } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Python provider — shells out to scripts/scrape.py which uses instagrapi
 * (a Python library) to scrape Instagram via a logged-in session.
 *
 * Requires INSTAGRAM_USERNAME and INSTAGRAM_PASSWORD env vars pointing to
 * a throwaway Instagram account.
 *
 * The Python script outputs a JSON array of PostData to stdout.
 */
export class PythonProvider implements ScrapingProvider {
  name = 'Python';

  static isConfigured(): boolean {
    return !!process.env.INSTAGRAM_USERNAME && !!process.env.INSTAGRAM_PASSWORD;
  }

  async scrape(username: string, limit: number): Promise<PostData[]> {
    const scriptPath = path.resolve(__dirname, '../../scripts/scrape.py');

    return new Promise((resolve, reject) => {
      const proc = spawn('python3', [scriptPath, username, String(limit)], {
        env: { ...process.env },
        timeout: 60_000,
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data: Buffer) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data: Buffer) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        if (code !== 0) {
          reject(
            new Error(
              `Python scraper exited with code ${code}: ${stderr.trim()}`,
            ),
          );
          return;
        }

        try {
          const result = JSON.parse(stdout) as PostData[];
          resolve(result);
        } catch {
          reject(
            new Error(
              `Failed to parse Python output: ${stdout.slice(0, 200)}`,
            ),
          );
        }
      });

      proc.on('error', (err) => {
        reject(new Error(`Failed to spawn Python: ${err.message}`));
      });
    });
  }
}
