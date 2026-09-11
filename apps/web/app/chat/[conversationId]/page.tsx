'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useAuth } from '@clerk/nextjs';
import type {
  ConversationDto,
  DocumentDto,
  MessageDto,
  SourceSnippetDto,
  UpdateConversationDocumentsRequest,
  UpdateConversationLinksRequest,
} from '@chatwithdoc/shared-types';
import { isLimitExceededError, useApiClient } from '@/lib/use-api-client';
import { streamChatMessage } from '@/lib/chat-stream';
import { citationExportFilename, formatCitationMarkdown } from '@/lib/format-citation';
import { AppHeader } from '../../_components/app-header';
// react-pdf/pdfjs-dist touch `window` at module scope, which crashes SSR —
// ssr: false keeps this out of the server bundle entirely.
const DocumentViewer = dynamic(
  () => import('../../_components/document-viewer').then((m) => m.DocumentViewer),
  { ssr: false },
);

interface DisplayMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: SourceSnippetDto[];
}

interface ViewerTarget {
  documentId: string;
  documentFilename: string;
  pageNumber: number;
  highlightRects: SourceSnippetDto['highlightRects'];
}

export default function ChatPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const api = useApiClient();
  const { getToken } = useAuth();

  const [conversation, setConversation] = useState<ConversationDto | null>(null);
  const [allDocuments, setAllDocuments] = useState<DocumentDto[]>([]);
  const [allConversations, setAllConversations] = useState<ConversationDto[]>([]);
  const [docsLoaded, setDocsLoaded] = useState(false);
  const [convosLoaded, setConvosLoaded] = useState(false);
  const [docPickerOpen, setDocPickerOpen] = useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const [docBusy, setDocBusy] = useState(false);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitExceeded, setLimitExceeded] = useState(false);
  const [viewerTarget, setViewerTarget] = useState<ViewerTarget | null>(null);
  const [copyStatus, setCopyStatus] = useState<{ messageId: string; ok: boolean } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadDocs = useCallback(() => {
    if (docsLoaded) return;
    setDocsLoaded(true);
    api.get<DocumentDto[]>('/documents').then(setAllDocuments).catch(() => setDocsLoaded(false));
  }, [api, docsLoaded]);

  const loadConvos = useCallback(() => {
    if (convosLoaded) return;
    setConvosLoaded(true);
    api.get<ConversationDto[]>('/conversations').then(setAllConversations).catch(() => setConvosLoaded(false));
  }, [api, convosLoaded]);

  useEffect(() => {
    api
      .get<MessageDto[]>(`/conversations/${conversationId}/messages`)
      .then((history) =>
        setMessages(
          history.map((m) => ({
            id: m.id,
            role: m.role as 'user' | 'assistant',
            content: m.content,
            sources: m.sources,
          })),
        ),
      )
      .catch((err: Error) => setError(err.message));
    api
      .get<ConversationDto>(`/conversations/${conversationId}`)
      .then(setConversation)
      .catch(() => {
        /* non-critical — only used for placeholder text + chips */
      });
    // Documents are loaded eagerly (not lazily like conversations below) —
    // sources need allDocuments on first render to know which citations are
    // PDFs and clickable; waiting for the "Add document" picker to load it
    // left every citation inert until that picker was opened once. Fetched
    // directly here rather than via loadDocs (below) so this effect doesn't
    // depend on that callback's identity, which changes once docsLoaded
    // flips and would otherwise re-run this effect and re-fetch messages.
    setDocsLoaded(true);
    api.get<DocumentDto[]>('/documents').then(setAllDocuments).catch(() => setDocsLoaded(false));
    // The full /conversations list feeds the "link a conversation" picker
    // only — loaded lazily on first open so the chat page doesn't pull every
    // conversation on every visit.
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleCopyAnswer = useCallback(async (m: DisplayMessage) => {
    try {
      await navigator.clipboard.writeText(formatCitationMarkdown(m));
      setCopyStatus({ messageId: m.id, ok: true });
    } catch {
      // Clipboard permission can be denied (browser prompt dismissed,
      // non-secure context) — Download stays available as a fallback.
      setCopyStatus({ messageId: m.id, ok: false });
    }
    setTimeout(() => setCopyStatus((s) => (s?.messageId === m.id ? null : s)), 2000);
  }, []);

  const handleDownloadAnswer = useCallback(
    (m: DisplayMessage) => {
      const blob = new Blob([formatCitationMarkdown(m)], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = citationExportFilename(conversationId, m.id);
      a.click();
      URL.revokeObjectURL(url);
    },
    [conversationId],
  );

  const handleSend = useCallback(async () => {
    const content = input.trim();
    if (!content || sending) return;

    setInput('');
    setSending(true);
    setError(null);
    setLimitExceeded(false);
    setMessages((prev) => [...prev, { id: `local-user-${Date.now()}`, role: 'user', content }]);

    const assistantId = `local-assistant-${Date.now()}`;
    setMessages((prev) => [...prev, { id: assistantId, role: 'assistant', content: '' }]);

    try {
      const token = await getToken();
      await streamChatMessage(conversationId, content, token, (event) => {
        if (event.type === 'delta') {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + event.content } : m)),
          );
        } else if (event.type === 'done') {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, id: event.messageId, sources: event.sources } : m)),
          );
        } else if (event.type === 'error') {
          setError(event.message);
          setMessages((prev) => {
            if (event.messageId) {
              // Partial content was persisted server-side — reconcile the
              // local placeholder with the real id and mark it truncated
              // rather than leaving an unlabeled partial response.
              return prev.map((m) =>
                m.id === assistantId
                  ? { ...m, id: event.messageId!, content: `${m.content}\n\n— response interrupted —` }
                  : m,
              );
            }
            // Nothing was saved (failure before any content streamed) —
            // drop the empty placeholder instead of leaving a blank line.
            return prev.filter((m) => m.id !== assistantId);
          });
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setLimitExceeded(isLimitExceededError(err));
    } finally {
      setSending(false);
    }
  }, [input, sending, conversationId, getToken]);

  const pollDocUntilSettled = useCallback(
    async (documentId: string) => {
      for (let attempt = 0; attempt < 60; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const doc = await api.get<DocumentDto>(`/documents/${documentId}`).catch(() => null);
        if (!doc) return;
        setAllDocuments((prev) => {
          const seen = prev.some((d) => d.id === doc.id);
          return seen ? prev.map((d) => (d.id === doc.id ? doc : d)) : [...prev, doc];
        });
        if (doc.status === 'ready' || doc.status === 'failed') return;
      }
    },
    [api],
  );

  const patchDocuments = useCallback(
    async (body: UpdateConversationDocumentsRequest) => {
      setDocBusy(true);
      setError(null);
      try {
        const updated = await api.patch<ConversationDto>(
          `/conversations/${conversationId}/documents`,
          body,
        );
        setConversation(updated);
        setDocPickerOpen(false);
        // A doc attached mid-chat may still be ingesting — poll it to `ready`
        // so its chip stops showing "processing" without a page reload.
        for (const id of body.add ?? []) {
          if (allDocuments.find((d) => d.id === id)?.status !== 'ready') void pollDocUntilSettled(id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setDocBusy(false);
      }
    },
    [api, conversationId, allDocuments, pollDocUntilSettled],
  );

  const patchLinks = useCallback(
    async (body: UpdateConversationLinksRequest) => {
      setDocBusy(true);
      setError(null);
      try {
        const updated = await api.patch<ConversationDto>(
          `/conversations/${conversationId}/links`,
          body,
        );
        setConversation(updated);
        setLinkPickerOpen(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setDocBusy(false);
      }
    },
    [api, conversationId],
  );

  const attachedDocs = (conversation?.documentIds ?? []).map((id, i) => {
    const doc = allDocuments.find((d) => d.id === id);
    return { id, filename: doc?.filename ?? conversation?.documentTitles[i] ?? id, status: doc?.status };
  });
  const unattachedDocs = allDocuments.filter(
    (d) => !(conversation?.documentIds ?? []).includes(d.id) && d.status !== 'failed',
  );

  const linkedConvs = conversation?.links ?? [];
  const linkableConvs = allConversations.filter(
    (c) => c.id !== conversationId && !linkedConvs.some((l) => l.id === c.id),
  );

  const placeholder =
    conversation && conversation.documentIds.length > 1
      ? 'Ask a question about these documents…'
      : 'Ask a question about this document…';

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <AppHeader current="chat" />

      <main className="mx-auto flex w-full max-w-measure flex-1 flex-col px-5 sm:px-8">
        <div className="border-b border-rule py-4">
          <Link
            href="/chat"
            className="font-chrome text-xs uppercase tracking-label text-ink-faint transition-colors hover:text-ink"
          >
            ‹ Conversations
          </Link>
          <h1 className="mt-1 font-reading text-[1.25rem] leading-tight tracking-[-0.01em] text-ink">
            {conversation?.title ?? 'Chat'}
          </h1>
          {conversation && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {attachedDocs.map((doc) => (
                <span
                  key={doc.id}
                  className="inline-flex items-center gap-1.5 border border-rule px-2 py-0.5 font-chrome text-xs text-ink-soft"
                >
                  <span className="max-w-[16rem] truncate">{doc.filename}</span>
                  {doc.status && doc.status !== 'ready' && (
                    <span className="uppercase tracking-label text-ink-faint">{doc.status}</span>
                  )}
                  <button
                    onClick={() => void patchDocuments({ remove: [doc.id] })}
                    disabled={docBusy || attachedDocs.length <= 1}
                    aria-label={`Remove ${doc.filename}`}
                    title={attachedDocs.length <= 1 ? 'A conversation must keep at least one document' : 'Remove'}
                    className="text-ink-faint transition-colors hover:text-rubric disabled:opacity-30 disabled:hover:text-ink-faint"
                  >
                    ×
                  </button>
                </span>
              ))}
              <button
                onClick={() => {
                  loadDocs();
                  setDocPickerOpen((o) => !o);
                }}
                disabled={docBusy || (docsLoaded && unattachedDocs.length === 0)}
                className="border border-rule px-2 py-0.5 font-chrome text-xs text-ink-faint transition-colors hover:border-ink hover:text-ink disabled:opacity-30"
              >
                ＋ Add document
              </button>
            </div>
          )}
          {docPickerOpen && unattachedDocs.length > 0 && (
            <ul className="mt-2 flex flex-col border border-rule">
              {unattachedDocs.map((doc) => (
                <li key={doc.id} className="border-b border-rule last:border-b-0">
                  <button
                    onClick={() => void patchDocuments({ add: [doc.id] })}
                    disabled={docBusy}
                    className="flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left font-chrome text-xs text-ink-soft transition-colors hover:bg-paper-sunk disabled:opacity-40"
                  >
                    <span className="truncate">{doc.filename}</span>
                    {doc.status !== 'ready' && (
                      <span className="shrink-0 uppercase tracking-label text-ink-faint">{doc.status}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {conversation && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="font-chrome text-xs uppercase tracking-label text-ink-faint">
                Referenced:
              </span>
              {linkedConvs.length === 0 && (
                <span className="font-chrome text-xs italic text-ink-faint">none</span>
              )}
              {linkedConvs.map((link) => (
                <span
                  key={link.id}
                  className="inline-flex items-center gap-1.5 border border-rule px-2 py-0.5 font-chrome text-xs text-ink-soft"
                >
                  <Link href={`/chat/${link.id}`} className="max-w-[16rem] truncate hover:text-ink">
                    {link.title ?? 'Untitled chat'}
                  </Link>
                  <button
                    onClick={() => void patchLinks({ remove: [link.id] })}
                    disabled={docBusy}
                    aria-label={`Unlink ${link.title ?? 'conversation'}`}
                    className="text-ink-faint transition-colors hover:text-rubric disabled:opacity-30"
                  >
                    ×
                  </button>
                </span>
              ))}
              <button
                onClick={() => {
                  loadConvos();
                  setLinkPickerOpen((o) => !o);
                }}
                disabled={docBusy || linkedConvs.length >= 3 || (convosLoaded && linkableConvs.length === 0)}
                title={linkedConvs.length >= 3 ? 'A conversation can reference at most 3 others' : undefined}
                className="border border-rule px-2 py-0.5 font-chrome text-xs text-ink-faint transition-colors hover:border-ink hover:text-ink disabled:opacity-30"
              >
                ＋ Link a conversation
              </button>
            </div>
          )}
          {linkPickerOpen && linkableConvs.length > 0 && (
            <ul className="mt-2 flex flex-col border border-rule">
              {linkableConvs.map((c) => (
                <li key={c.id} className="border-b border-rule last:border-b-0">
                  <button
                    onClick={() => void patchLinks({ add: [c.id] })}
                    disabled={docBusy}
                    className="flex w-full items-baseline gap-3 px-3 py-1.5 text-left font-chrome text-xs text-ink-soft transition-colors hover:bg-paper-sunk disabled:opacity-40"
                  >
                    <span className="truncate">{c.title ?? 'Untitled chat'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto py-8">
          {messages.length === 0 && !error && (
            <p className="font-reading text-[1.0625rem] italic leading-relaxed text-ink-soft">
              Ask a question below to begin. Each answer cites the passages it draws on.
            </p>
          )}

          {messages.map((m, i) =>
            m.role === 'user' ? (
              <p
                key={m.id}
                className={`font-chrome text-[0.9375rem] font-medium leading-relaxed text-ink ${
                  i === 0 ? '' : 'mt-8 border-t border-rule pt-8'
                }`}
              >
                {m.content}
              </p>
            ) : (
              <div key={m.id} className="mt-3">
                <div className="max-w-measure whitespace-pre-wrap font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
                  {m.content ||
                    (sending ? <span className="italic text-ink-faint">‹reading…›</span> : null)}
                </div>

                {m.sources && m.sources.length > 0 && (
                  <details className="mt-4">
                    <summary className="cursor-pointer font-chrome text-xs uppercase tracking-label text-ink-faint transition-colors hover:text-ink-soft">
                      Sources ({m.sources.length})
                    </summary>
                    <ul className="mt-3 flex flex-col gap-3 border-t border-rule pt-3">
                      {m.sources.map((s) => {
                        // The viewer renders a real PDF via react-pdf — only
                        // offer it for sources that are actually a PDF page.
                        const canView =
                          s.pageNumber != null &&
                          allDocuments.find((d) => d.id === s.documentId)?.mimeType === 'application/pdf';
                        return (
                        <li key={s.chunkId} className="border-l border-rule pl-3">
                          <p className="font-reading text-[0.9375rem] text-ink">
                            {canView ? (
                              <button
                                onClick={() =>
                                  setViewerTarget({
                                    documentId: s.documentId,
                                    documentFilename: s.documentFilename,
                                    pageNumber: s.pageNumber!,
                                    highlightRects: s.highlightRects,
                                  })
                                }
                                className="underline decoration-rule underline-offset-4 transition-colors hover:decoration-rubric hover:text-rubric"
                              >
                                {s.documentFilename}
                              </button>
                            ) : (
                              s.documentFilename
                            )}
                            {s.pageNumber != null && (
                              <span className="tnum text-rubric">&ensp;p. {s.pageNumber}</span>
                            )}
                          </p>
                          {s.viaConversationTitle && (
                            <p className="mt-0.5 font-chrome text-[0.75rem] uppercase tracking-label text-ink-faint">
                              referenced via “{s.viaConversationTitle}”
                            </p>
                          )}
                          <p className="mt-1 font-reading text-[0.8125rem] leading-normal text-ink-soft">
                            {s.snippet}
                          </p>
                        </li>
                        );
                      })}
                    </ul>
                  </details>
                )}

                {m.content && (
                  <div className="mt-3 flex items-center gap-4">
                    <button
                      onClick={() => void handleCopyAnswer(m)}
                      className="font-chrome text-xs uppercase tracking-label text-ink-faint transition-colors hover:text-ink-soft"
                    >
                      {copyStatus?.messageId === m.id
                        ? copyStatus.ok
                          ? 'Copied — sources included'
                          : 'Copy failed — try Download'
                        : 'Copy with sources'}
                    </button>
                    <button
                      onClick={() => handleDownloadAnswer(m)}
                      className="font-chrome text-xs uppercase tracking-label text-ink-faint transition-colors hover:text-ink-soft"
                    >
                      Download .md
                    </button>
                  </div>
                )}
              </div>
            ),
          )}
          <div ref={bottomRef} />
        </div>

        {viewerTarget && (
          <DocumentViewer
            documentId={viewerTarget.documentId}
            documentFilename={viewerTarget.documentFilename}
            pageNumber={viewerTarget.pageNumber}
            highlightRects={viewerTarget.highlightRects}
            onClose={() => setViewerTarget(null)}
          />
        )}

        {error && (
          <p className="border-t border-rule py-3 font-reading text-[0.9375rem] text-rubric">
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

        <div className="flex gap-2 border-t border-rule py-4">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder={placeholder}
            className="flex-1 border border-rule bg-paper px-3 py-2 font-reading text-[0.9375rem] text-ink placeholder:text-ink-faint focus:border-ink focus:outline-none"
          />
          <button
            onClick={() => void handleSend()}
            disabled={sending}
            className="border border-ink bg-ink px-4 py-2 font-chrome text-sm font-medium text-paper transition-colors hover:border-rubric hover:bg-rubric disabled:opacity-40"
          >
            Send
          </button>
        </div>
      </main>
    </div>
  );
}
