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

  async downloadToBuffer(blobKey: string): Promise<Buffer> {
    const blockBlobClient = this.containerClient.getBlockBlobClient(blobKey);
    return blockBlobClient.downloadToBuffer();
  }

  async delete(blobKey: string): Promise<void> {
    const blockBlobClient = this.containerClient.getBlockBlobClient(blobKey);
    await blockBlobClient.deleteIfExists();
  }
}
