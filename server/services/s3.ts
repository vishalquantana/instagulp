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
