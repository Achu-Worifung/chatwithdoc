import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BlobStorageClient } from '@chatwithdoc/storage';
import type { Env } from '../config/env.validation';

const REQUIRED_VARS = [
  'S3_ENDPOINT',
  'S3_REGION',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
  'S3_BUCKET',
] as const;

@Injectable()
export class ObjectStorageService {
  private client: BlobStorageClient | null = null;

  constructor(private readonly config: ConfigService<Env, true>) {}

  /** Constructed lazily so the app still boots with no storage credentials configured. */
  private getClient(): BlobStorageClient {
    if (this.client) {
      return this.client;
    }
    const missing = REQUIRED_VARS.filter((name) => !this.config.get(name, { infer: true }));
    if (missing.length > 0) {
      throw new InternalServerErrorException(
        `Object storage is not configured (missing ${missing.join(', ')})`,
      );
    }
    this.client = new BlobStorageClient({
      endpoint: this.config.get('S3_ENDPOINT', { infer: true })!,
      region: this.config.get('S3_REGION', { infer: true })!,
      accessKeyId: this.config.get('S3_ACCESS_KEY_ID', { infer: true })!,
      secretAccessKey: this.config.get('S3_SECRET_ACCESS_KEY', { infer: true })!,
      bucket: this.config.get('S3_BUCKET', { infer: true })!,
      forcePathStyle: this.config.get('S3_FORCE_PATH_STYLE', { infer: true }) === '1',
    });
    return this.client;
  }

  generateUploadUrl(blobKey: string, contentType: string): Promise<string> {
    return this.getClient().generateUploadUrl(blobKey, contentType);
  }

  generateDownloadUrl(blobKey: string, expiresInMinutes?: number): Promise<string> {
    return this.getClient().generateDownloadUrl(blobKey, expiresInMinutes);
  }

  delete(blobKey: string): Promise<void> {
    return this.getClient().delete(blobKey);
  }
}
