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
import { cn } from '@/lib/cn';
import { AppHeader } from '../_components/app-header';

const POLL_INTERVAL_MS = 2000;
const POLL_MAX_ATTEMPTS = 60;

const STATUS_LABEL: Record<DocumentDto['status'], string> = {
  pending_upload: 'uploading',
  uploaded: 'queued',
  processing: 'processing',
  ready: 'ready',
  failed: 'failed',
};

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
  const [loaded, setLoaded] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    const docs = await api.get<DocumentDto[]>('/documents');
    setDocuments(docs);
  }, [api]);

  useEffect(() => {
    refresh()
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoaded(true));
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

      // Content-Type is signed into the presigned URL — it has to match what the
      // api signed (the same file.type sent above) or S3 rejects the PUT as a 403.
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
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

  const hasReady = documents.some((d) => d.status === 'ready');

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <AppHeader current="documents" />

      <main className="mx-auto w-full max-w-measure flex-1 px-5 py-12 sm:px-8">
        <h1 className="font-reading text-[clamp(1.5rem,2.2vw,1.9rem)] leading-tight tracking-[-0.01em] text-ink">
          Documents
        </h1>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-b border-rule pb-6">
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_DOCUMENT_MIME_TYPES.join(',')}
            className="max-w-full font-chrome text-sm text-ink-soft file:mr-3 file:cursor-pointer file:border file:border-rule file:bg-paper-raised file:px-3 file:py-1.5 file:font-chrome file:text-sm file:text-ink hover:file:bg-paper-sunk"
          />
          <button
            onClick={handleUpload}
            disabled={uploading}
            className="border border-ink bg-ink px-4 py-1.5 font-chrome text-sm font-medium text-paper transition-colors hover:border-rubric hover:bg-rubric disabled:opacity-40"
          >
            {uploading ? 'Uploading…' : 'Upload'}
          </button>
        </div>

        {error && (
          <p className="mt-4 font-reading text-[0.9375rem] text-rubric">
            {error}
            {limitExceeded && (
              <>
                {' — '}
                <Link
                  href="/pricing"
                  className="underline decoration-rubric underline-offset-4 hover:text-ink"
                >
                  upgrade your plan
                </Link>
              </>
            )}
          </p>
        )}

        {loaded && !error && documents.length === 0 ? (
          <p className="mt-6 font-reading text-[1.0625rem] italic leading-relaxed text-ink-soft">
            No documents yet. Upload a PDF, Word file, or plain text to begin.
          </p>
        ) : (
          <ul className="mt-8">
            {documents.map((doc) => {
              const isReady = doc.status === 'ready';
              return (
                <li
                  key={doc.id}
                  className="flex items-baseline justify-between gap-4 border-t border-rule py-3"
                >
                  <span className="flex min-w-0 items-baseline gap-2.5">
                    {isReady && (
                      <input
                        type="checkbox"
                        checked={selected.has(doc.id)}
                        onChange={() => toggleSelected(doc.id)}
                        aria-label={`Select ${doc.filename}`}
                        className="translate-y-0.5 [accent-color:var(--ink)]"
                      />
                    )}
                    <span className="truncate font-reading text-[1.0625rem] text-ink">
                      {doc.filename}
                      {doc.pageCount != null && (
                        <span className="tnum text-[0.8125rem] text-ink-faint">
                          {' · '}
                          {doc.pageCount} pp.
                        </span>
                      )}
                    </span>
                  </span>

                  <span className="flex shrink-0 items-baseline gap-3 font-chrome text-[0.8125rem]">
                    <span
                      title={doc.errorMessage ?? undefined}
                      className={cn(
                        'uppercase tracking-label',
                        doc.status === 'failed'
                          ? 'text-rubric'
                          : isReady
                            ? 'text-ink-soft'
                            : 'text-ink-faint',
                      )}
                    >
                      {STATUS_LABEL[doc.status]}
                    </span>
                    {doc.status === 'failed' && (
                      <button
                        onClick={() => void handleRetry(doc.id)}
                        disabled={retryingIds.has(doc.id)}
                        className="underline decoration-rule underline-offset-2 transition-colors hover:text-rubric hover:decoration-rubric disabled:opacity-40"
                      >
                        {retryingIds.has(doc.id) ? 'Retrying…' : 'Retry'}
                      </button>
                    )}
                    <button
                      onClick={() => void handleDelete(doc.id)}
                      disabled={deletingIds.has(doc.id)}
                      className="text-ink-faint underline decoration-rule underline-offset-2 transition-colors hover:text-rubric hover:decoration-rubric disabled:opacity-40"
                    >
                      {deletingIds.has(doc.id) ? 'Deleting…' : 'Delete'}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {hasReady && (
          <button
            onClick={startChat}
            disabled={selected.size === 0}
            className="mt-8 border border-ink bg-ink px-4 py-1.5 font-chrome text-sm font-medium text-paper transition-colors hover:border-rubric hover:bg-rubric disabled:opacity-40"
          >
            Start chat{selected.size > 0 ? ` (${selected.size} selected)` : ''}
          </button>
        )}
      </main>
    </div>
  );
}
