'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type {
  CreateDocumentRequest,
  CreateDocumentResponse,
  DocumentDto,
} from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
];

const POLL_INTERVAL_MS = 2000;
const POLL_MAX_ATTEMPTS = 60;

export default function DocumentsPage() {
  const api = useApiClient();
  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    const docs = await api.get<DocumentDto[]>('/documents');
    setDocuments(docs);
  }, [api]);

  useEffect(() => {
    refresh().catch((err: Error) => setError(err.message));
  }, [refresh]);

  const pollUntilSettled = useCallback(
    async (documentId: string) => {
      for (let attempt = 0; attempt < POLL_MAX_ATTEMPTS; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
        const doc = await api.get<DocumentDto>(`/documents/${documentId}`);
        setDocuments((prev) => prev.map((d) => (d.id === doc.id ? doc : d)));
        if (doc.status === 'ready' || doc.status === 'failed') {
          return;
        }
      }
    },
    [api],
  );

  const handleUpload = useCallback(async () => {
    const file = fileInputRef.current?.files?.[0];
    if (!file) return;
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setError(`Unsupported file type: ${file.type || 'unknown'}`);
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const createReq: CreateDocumentRequest = {
        filename: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      };
      const { documentId, uploadUrl } = await api.post<CreateDocumentResponse>(
        '/documents',
        createReq,
      );

      // Azure requires this header on a direct block-blob PUT, or the upload is rejected.
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'x-ms-blob-type': 'BlockBlob', 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error(`Upload to storage failed with ${putRes.status}`);
      }

      await api.post(`/documents/${documentId}/confirm`);
      await refresh();
      if (fileInputRef.current) fileInputRef.current.value = '';

      void pollUntilSettled(documentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  }, [api, refresh, pollUntilSettled]);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">My documents</h1>
        <Link href="/" className="text-sm underline">
          Home
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <input ref={fileInputRef} type="file" accept={ALLOWED_MIME_TYPES.join(',')} />
        <button
          onClick={handleUpload}
          disabled={uploading}
          className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <ul className="flex flex-col gap-2">
        {documents.map((doc) => (
          <li key={doc.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
            <span>{doc.filename}</span>
            <span className="flex items-center gap-3">
              <StatusBadge status={doc.status} errorMessage={doc.errorMessage} />
              {doc.status === 'ready' && (
                <Link href={`/chat/new?documentId=${doc.id}`} className="underline">
                  Chat
                </Link>
              )}
            </span>
          </li>
        ))}
        {documents.length === 0 && <p className="text-sm text-neutral-500">No documents yet.</p>}
      </ul>
    </main>
  );
}

function StatusBadge({
  status,
  errorMessage,
}: {
  status: DocumentDto['status'];
  errorMessage: string | null;
}) {
  const color =
    status === 'ready'
      ? 'text-green-600'
      : status === 'failed'
        ? 'text-red-600'
        : 'text-neutral-500';
  return (
    <span className={color} title={errorMessage ?? undefined}>
      {status}
    </span>
  );
}
