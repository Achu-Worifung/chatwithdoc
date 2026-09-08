import { EXTENSION_BY_MIME_TYPE, ALLOWED_DOCUMENT_MIME_TYPES } from '@chatwithdoc/shared-types';

export { ALLOWED_DOCUMENT_MIME_TYPES };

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
