import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { buildDocumentBlobKey, getFileExtension } from '@chatwithdoc/storage';
import type { CreateDocumentResponse, DocumentDto } from '@chatwithdoc/shared-types';
import type { Document, User } from '@chatwithdoc/db';
import { PrismaService } from '../prisma/prisma.service';
import { AzureBlobService } from '../storage/azure-blob.service';
import { IngestionQueueService } from '../queue/ingestion-queue.service';
import type { CreateDocumentDto } from './dto/create-document.dto';

function toDto(document: Document): DocumentDto {
  return {
    id: document.id,
    filename: document.filename,
    mimeType: document.mimeType,
    sizeBytes: Number(document.sizeBytes),
    status: document.status,
    errorMessage: document.errorMessage,
    pageCount: document.pageCount,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly azureBlob: AzureBlobService,
    private readonly ingestionQueue: IngestionQueueService,
  ) {}

  async create(user: User, dto: CreateDocumentDto): Promise<CreateDocumentResponse> {
    const documentId = randomUUID();
    const ext = getFileExtension(dto.mimeType);
    const blobKey = buildDocumentBlobKey(user.id, documentId, ext);
    const uploadUrl = await this.azureBlob.generateUploadUrl(blobKey, dto.mimeType);

    const document = await this.prisma.client.document.create({
      data: {
        id: documentId,
        userId: user.id,
        filename: dto.filename,
        mimeType: dto.mimeType,
        sizeBytes: dto.sizeBytes,
        blobKey,
        status: 'pending_upload',
      },
    });

    return { documentId: document.id, uploadUrl };
  }

  async confirm(user: User, documentId: string): Promise<DocumentDto> {
    const document = await this.getOwned(user, documentId);
    if (document.status !== 'pending_upload') {
      return toDto(document);
    }
    const updated = await this.prisma.client.document.update({
      where: { id: document.id },
      data: { status: 'uploaded' },
    });
    await this.ingestionQueue.enqueueIngestion(document.id);
    return toDto(updated);
  }

  /**
   * Only a `failed` document can be retried. This single status guard is
   * also what prevents a race where retrying a document that's currently
   * `processing` causes two workers to write chunks for it concurrently —
   * no job-level deduplication is needed beyond it.
   */
  async retry(user: User, documentId: string): Promise<DocumentDto> {
    const document = await this.getOwned(user, documentId);
    if (document.status !== 'failed') {
      throw new BadRequestException(`Only failed documents can be retried (status: ${document.status})`);
    }
    const updated = await this.prisma.client.document.update({
      where: { id: document.id },
      data: { status: 'uploaded', errorMessage: null },
    });
    await this.ingestionQueue.enqueueIngestion(document.id);
    return toDto(updated);
  }

  async list(user: User): Promise<DocumentDto[]> {
    const documents = await this.prisma.client.document.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });
    return documents.map(toDto);
  }

  async get(user: User, documentId: string): Promise<DocumentDto> {
    return toDto(await this.getOwned(user, documentId));
  }

  async remove(user: User, documentId: string): Promise<void> {
    const document = await this.getOwned(user, documentId);
    await this.azureBlob.delete(document.blobKey);
    await this.prisma.client.document.delete({ where: { id: document.id } });
  }

  /** 404 (not 403) on a document owned by another user, to avoid leaking existence. */
  private async getOwned(user: User, documentId: string): Promise<Document> {
    const document = await this.prisma.client.document.findUnique({ where: { id: documentId } });
    if (!document || document.userId !== user.id) {
      throw new NotFoundException('Document not found');
    }
    return document;
  }
}
