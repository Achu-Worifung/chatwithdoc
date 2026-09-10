export type DocumentStatus = 'pending_upload' | 'uploaded' | 'processing' | 'ready' | 'failed';

/**
 * The single source of truth for which document formats ingestion supports
 * — consumed by apps/api's upload DTO validator, apps/web's file picker,
 * and (via packages/storage's buildDocumentBlobKey) the blob key extension.
 * Adding a new format here is one line; the actual extraction logic lives
 * in apps/worker/src/ingestion/extractors/ (a pluggable registry keyed on
 * these same mime types).
 */
export const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/html': 'html',
  'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
};

export const ALLOWED_DOCUMENT_MIME_TYPES = Object.keys(EXTENSION_BY_MIME_TYPE);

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

/** Short-lived signed GET for the citation viewer to open the original file. */
export interface DocumentViewUrlResponse {
  url: string;
  expiresAt: string;
}
