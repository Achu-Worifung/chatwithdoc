import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface ObjectStorageConfig {
  /** Regional S3 endpoint, e.g. https://nyc3.digitaloceanspaces.com */
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /**
   * Address buckets as `<endpoint>/<bucket>` rather than
   * `<bucket>.<endpoint>`. Needed for MinIO (local dev), which has no
   * wildcard DNS to resolve a bucket subdomain on an IP address. Spaces and
   * S3 both use the virtual-host default.
   */
  forcePathStyle?: boolean;
}

export class BlobStorageClient {
  private readonly s3: S3Client;
  private readonly bucket: string;

  constructor(config: ObjectStorageConfig) {
    this.s3 = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: config.forcePathStyle ?? false,
      // SDK >=3.729 defaults to WHEN_SUPPORTED, which bakes the CRC32 of an
      // empty body into presigned PUT URLs — the browser's real file then
      // fails the checksum and Spaces rejects it (surfacing as a CORS error).
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
    this.bucket = config.bucket;
  }

  /**
   * Presigned PUT for the browser's direct upload. The caller must send
   * exactly this `contentType` as its Content-Type header — S3 signs the
   * header into the signature, so a mismatch fails as a 403 rather than as
   * anything that reads like a configuration problem.
   */
  generateUploadUrl(blobKey: string, contentType: string, expiresInMinutes = 15): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: blobKey,
      ContentType: contentType,
    });
    return getSignedUrl(this.s3, command, { expiresIn: expiresInMinutes * 60 });
  }

  /** Presigned GET for the browser's document viewer — short-lived, re-requested on each open. */
  generateDownloadUrl(blobKey: string, expiresInMinutes = 10): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: blobKey });
    return getSignedUrl(this.s3, command, { expiresIn: expiresInMinutes * 60 });
  }

  /**
   * Direct backend upload (bypasses the presigned-URL browser upload flow) —
   * used by the ingestion load-test script, which needs to seed fixture blobs
   * from a trusted backend process rather than simulate a browser PUT.
   */
  async uploadBuffer(blobKey: string, data: Buffer, contentType: string): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: blobKey,
        Body: data,
        ContentType: contentType,
      }),
    );
  }

  async createContainerIfNotExists(): Promise<void> {
    try {
      await this.s3.send(new CreateBucketCommand({ Bucket: this.bucket }));
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name !== 'BucketAlreadyOwnedByYou' && name !== 'BucketAlreadyExists') {
        throw err;
      }
    }
  }

  async downloadToBuffer(blobKey: string): Promise<Buffer> {
    const res = await this.s3.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: blobKey }),
    );
    if (!res.Body) {
      throw new Error(`Object has no body: ${blobKey}`);
    }
    return Buffer.from(await res.Body.transformToByteArray());
  }

  async delete(blobKey: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: blobKey }));
  }
}
