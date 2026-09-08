'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  type CreateDocumentRequest,
  type CreateDocumentResponse,
  type DocumentDto,
} from '@chatwithdoc/shared-types';
import { isLimitExceededError, useApiClient } from '@/lib/use-api-client';

const POLL_INTERVAL_MS = 2000;
const POLL_MAX_ATTEMPTS = 60;

export default function DocumentsPage() {
  const api = useApiClient();
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentDto[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState(false);
  const [retryingIds, setRetryingIds] = useState<Set<string>>(new Set());
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [limitExceeded, setLimitExceeded] = useState(false);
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
    if (!ALLOWED_DOCUMENT_MIME_TYPES.includes(file.type)) {
      setError(`Unsupported file type: ${file.type || 'unknown'}`);
      return;
    }

    setUploading(true);
    setError(null);
    setLimitExceeded(false);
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
      setLimitExceeded(isLimitExceededError(err));
    } finally {
      setUploading(false);
    }
  }, [api, refresh, pollUntilSettled]);

  const handleRetry = useCallback(
    async (documentId: string) => {
      setRetryingIds((prev) => new Set(prev).add(documentId));
      setError(null);
      try {
        await api.post(`/documents/${documentId}/retry`);
        await refresh();
        void pollUntilSettled(documentId);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setRetryingIds((prev) => {
          const next = new Set(prev);
          next.delete(documentId);
          return next;
        });
      }
    },
    [api, refresh, pollUntilSettled],
  );

  const handleDelete = useCallback(
    async (documentId: string) => {
      setDeletingIds((prev) => new Set(prev).add(documentId));
      setError(null);
      try {
        await api.del(`/documents/${documentId}`);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setDeletingIds((prev) => {
          const next = new Set(prev);
          next.delete(documentId);
          return next;
        });
      }
    },
    [api, refresh],
  );

  const toggleSelected = useCallback((documentId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(documentId)) {
        next.delete(documentId);
      } else {
        next.add(documentId);
      }
      return next;
    });
  }, []);

  const startChat = useCallback(() => {
    if (selected.size === 0) return;
    router.push(`/chat/new?documentIds=${[...selected].join(',')}`);
  }, [selected, router]);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">My documents</h1>
        <div className="flex items-center gap-4">
          <Link href="/chat" className="text-sm underline">
            Conversations
          </Link>
          <Link href="/billing" className="text-sm underline">
            Billing
          </Link>
          <Link href="/" className="text-sm underline">
            Home
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <input ref={fileInputRef} type="file" accept={ALLOWED_DOCUMENT_MIME_TYPES.join(',')} />
        <button
          onClick={handleUpload}
          disabled={uploading}
          className="rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
      </div>

      {error && (
        <p className="text-sm text-red-600">
          {error}
          {limitExceeded && (
            <>
              {' — '}
              <Link href="/pricing" className="underline">
                upgrade your plan
              </Link>
            </>
          )}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {documents.map((doc) => (
          <li key={doc.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
            <span className="flex items-center gap-2">
              {doc.status === 'ready' && (
                <input
                  type="checkbox"
                  checked={selected.has(doc.id)}
                  onChange={() => toggleSelected(doc.id)}
                  aria-label={`Select ${doc.filename}`}
                />
              )}
              <span>{doc.filename}</span>
            </span>
            <span className="flex items-center gap-3">
              <StatusBadge status={doc.status} errorMessage={doc.errorMessage} />
              {doc.status === 'failed' && (
                <button
                  onClick={() => void handleRetry(doc.id)}
                  disabled={retryingIds.has(doc.id)}
                  className="underline disabled:opacity-50"
                >
                  {retryingIds.has(doc.id) ? 'Retrying…' : 'Retry'}
                </button>
              )}
              <button
                onClick={() => void handleDelete(doc.id)}
                disabled={deletingIds.has(doc.id)}
                className="text-red-600 underline disabled:opacity-50"
              >
                {deletingIds.has(doc.id) ? 'Deleting…' : 'Delete'}
              </button>
            </span>
          </li>
        ))}
        {documents.length === 0 && <p className="text-sm text-neutral-500">No documents yet.</p>}
      </ul>

      {documents.some((d) => d.status === 'ready') && (
        <button
          onClick={startChat}
          disabled={selected.size === 0}
          className="self-start rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
        >
          Start chat ({selected.size} selected)
        </button>
      )}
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
