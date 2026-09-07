export type DocumentStatus = 'pending_upload' | 'uploaded' | 'processing' | 'ready' | 'failed';

export interface DocumentDto {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  status: DocumentStatus;
  errorMessage: string | null;
  pageCount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDocumentRequest {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface CreateDocumentResponse {
  documentId: string;
  uploadUrl: string;
}
