const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'text/plain': 'txt',
};

/** Mime types accepted for document upload/ingestion. */
export const ALLOWED_DOCUMENT_MIME_TYPES = Object.keys(EXTENSION_BY_MIME_TYPE);

export function getFileExtension(mimeType: string): string {
  const ext = EXTENSION_BY_MIME_TYPE[mimeType];
  if (!ext) {
    throw new Error(`Unsupported mime type: ${mimeType}`);
  }
  return ext;
}

export function buildDocumentBlobKey(userId: string, documentId: string, ext: string): string {
  return `${userId}/${documentId}/original.${ext}`;
}
