import { BlobStorageClient } from '@chatwithdoc/storage';
import { env } from './env';

let client: BlobStorageClient | null = null;

const REQUIRED_VARS = [
  'S3_ENDPOINT',
  'S3_REGION',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
  'S3_BUCKET',
] as const;

/**
 * Constructed lazily so the worker process can still boot with no storage
 * credentials set. The worker downloads with the storage credentials
 * directly (it's already a trusted backend process) rather than requesting
 * a presigned URL from the api — see PLAN §1.
 */
export function getBlobClient(): BlobStorageClient {
  if (client) {
    return client;
  }
  const missing = REQUIRED_VARS.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`Object storage is not configured (missing ${missing.join(', ')})`);
  }
  client = new BlobStorageClient({
    endpoint: env.S3_ENDPOINT!,
    region: env.S3_REGION!,
    accessKeyId: env.S3_ACCESS_KEY_ID!,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    bucket: env.S3_BUCKET!,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
  });
  return client;
}
