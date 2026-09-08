import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BlobStorageClient } from '@chatwithdoc/storage';
import type { Env } from '../config/env.validation';

@Injectable()
export class AzureBlobService {
  private client: BlobStorageClient | null = null;

  constructor(private readonly config: ConfigService<Env, true>) {}

  /** Constructed lazily so the app still boots with no Azure credentials configured. */
  private getClient(): BlobStorageClient {
    if (this.client) {
      return this.client;
    }
    const connectionString = this.config.get('AZURE_STORAGE_CONNECTION_STRING', { infer: true });
    const containerName = this.config.get('AZURE_STORAGE_CONTAINER', { infer: true });
    if (!connectionString || !containerName) {
      throw new InternalServerErrorException(
        'Azure Blob Storage is not configured (missing AZURE_STORAGE_CONNECTION_STRING / AZURE_STORAGE_CONTAINER)',
      );
    }
    this.client = new BlobStorageClient(connectionString, containerName);
    return this.client;
  }

  generateUploadUrl(blobKey: string, contentType: string): Promise<string> {
    return this.getClient().generateUploadUrl(blobKey, contentType);
  }

  delete(blobKey: string): Promise<void> {
    return this.getClient().delete(blobKey);
  }
}
