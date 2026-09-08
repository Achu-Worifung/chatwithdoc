import { BlobServiceClient, BlobSASPermissions } from '@azure/storage-blob';

export class BlobStorageClient {
  private readonly containerClient;

  constructor(connectionString: string, containerName: string) {
    const serviceClient = BlobServiceClient.fromConnectionString(connectionString);
    this.containerClient = serviceClient.getContainerClient(containerName);
  }

  async generateUploadUrl(
    blobKey: string,
    contentType: string,
    expiresInMinutes = 15,
  ): Promise<string> {
    const blockBlobClient = this.containerClient.getBlockBlobClient(blobKey);
    const expiresOn = new Date(Date.now() + expiresInMinutes * 60 * 1000);
    return blockBlobClient.generateSasUrl({
      permissions: BlobSASPermissions.parse('cw'),
      expiresOn,
      contentType,
    });
  }

  /**
   * Direct backend upload (bypasses the SAS-URL browser upload flow) — used
   * by the ingestion load-test script, which needs to seed fixture blobs
   * from a trusted backend process rather than simulate a browser PUT.
   */
  async uploadBuffer(blobKey: string, data: Buffer, contentType: string): Promise<void> {
    const blockBlobClient = this.containerClient.getBlockBlobClient(blobKey);
    await blockBlobClient.upload(data, data.length, { blobHTTPHeaders: { blobContentType: contentType } });
  }

  async createContainerIfNotExists(): Promise<void> {
    await this.containerClient.createIfNotExists();
  }

  async downloadToBuffer(blobKey: string): Promise<Buffer> {
    const blockBlobClient = this.containerClient.getBlockBlobClient(blobKey);
    return blockBlobClient.downloadToBuffer();
  }

  async delete(blobKey: string): Promise<void> {
    const blockBlobClient = this.containerClient.getBlockBlobClient(blobKey);
    await blockBlobClient.deleteIfExists();
  }
}
