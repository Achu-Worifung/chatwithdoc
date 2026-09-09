'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import type { ConversationDto, MessageDto, SourceSnippetDto } from '@chatwithdoc/shared-types';
import { isLimitExceededError, useApiClient } from '@/lib/use-api-client';
import { streamChatMessage } from '@/lib/chat-stream';
import { AppHeader } from '../../_components/app-header';

interface DisplayMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: SourceSnippetDto[];
}

export default function ChatPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const api = useApiClient();
  const { getToken } = useAuth();

  const [conversation, setConversation] = useState<ConversationDto | null>(null);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitExceeded, setLimitExceeded] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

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
      .get<ConversationDto[]>('/conversations')
      .then((all) => setConversation(all.find((c) => c.id === conversationId) ?? null))
      .catch(() => {
        /* non-critical — only used for placeholder text */
      });
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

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

  const placeholder =
    conversation && conversation.documentIds.length > 1
      ? 'Ask a question about these documents…'
      : 'Ask a question about this document…';

  return (
    <div className="flex h-dvh flex-col bg-paper">
      <AppHeader current="chat" />

      <main className="mx-auto flex w-full max-w-measure flex-1 flex-col px-5 sm:px-8">
        <div className="border-b border-rule py-4">
          <h1 className="font-reading text-[1.25rem] leading-tight tracking-[-0.01em] text-ink">
            {conversation?.title ?? 'Chat'}
          </h1>
          {conversation && conversation.documentTitles.length > 0 && (
            <p className="mt-1 font-chrome text-xs uppercase tracking-label text-ink-faint">
              {conversation.documentTitles.join(' · ')}
            </p>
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
                      {m.sources.map((s) => (
                        <li key={s.chunkId} className="border-l border-rule pl-3">
                          <p className="font-reading text-[0.9375rem] text-ink">
                            {s.documentFilename}
                            {s.pageNumber != null && (
                              <span className="tnum text-rubric">&ensp;p. {s.pageNumber}</span>
                            )}
                          </p>
                          <p className="mt-1 font-reading text-[0.8125rem] leading-normal text-ink-soft">
                            {s.snippet}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            ),
          )}
          <div ref={bottomRef} />
        </div>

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
