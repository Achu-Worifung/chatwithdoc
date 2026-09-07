import { BlobStorageClient } from '@chatwithdoc/storage';
import { env } from './env';

let client: BlobStorageClient | null = null;

/**
 * Constructed lazily so the worker process can still boot with no Azure
 * credentials set. The worker downloads directly with the storage
 * connection string (it's already a trusted backend process) rather than
 * requesting a SAS URL from the api — see PLAN §1.
 */
export function getBlobClient(): BlobStorageClient {
  if (client) {
    return client;
  }
  if (!env.AZURE_STORAGE_CONNECTION_STRING || !env.AZURE_STORAGE_CONTAINER) {
    throw new Error(
      'Azure Blob Storage is not configured (missing AZURE_STORAGE_CONNECTION_STRING / AZURE_STORAGE_CONTAINER)',
    );
  }
  client = new BlobStorageClient(env.AZURE_STORAGE_CONNECTION_STRING, env.AZURE_STORAGE_CONTAINER);
  return client;
}
