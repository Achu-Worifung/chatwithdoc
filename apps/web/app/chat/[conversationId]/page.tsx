'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import type { ConversationDto, MessageDto, SourceSnippetDto } from '@chatwithdoc/shared-types';
import { isLimitExceededError, useApiClient } from '@/lib/use-api-client';
import { streamChatMessage } from '@/lib/chat-stream';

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
                  ? { ...m, id: event.messageId!, content: `${m.content}\n\n*(response was interrupted)*` }
                  : m,
              );
            }
            // Nothing was saved (failure before any content streamed) —
            // drop the empty placeholder instead of leaving a blank bubble.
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
    <main className="mx-auto flex h-screen max-w-2xl flex-col p-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold">{conversation?.title ?? 'Chat'}</h1>
        <div className="flex items-center gap-4">
          <Link href="/chat" className="text-sm underline">
            Conversations
          </Link>
          <Link href="/documents" className="text-sm underline">
            My documents
          </Link>
          <Link href="/billing" className="text-sm underline">
            Billing
          </Link>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto rounded-md border p-4">
        {messages.map((m) => (
          <div key={m.id} className={`mb-3 ${m.role === 'user' ? 'text-right' : 'text-left'}`}>
            <span
              className={`inline-block rounded-md px-3 py-2 text-sm ${
                m.role === 'user' ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-900'
              }`}
            >
              {m.content || (sending && m.role === 'assistant' ? '…' : '')}
            </span>
            {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
              <details className="mt-1 text-left text-xs text-neutral-500">
                <summary className="cursor-pointer">Sources ({m.sources.length})</summary>
                <ul className="mt-1 flex flex-col gap-1 pl-4">
                  {m.sources.map((s) => (
                    <li key={s.chunkId} className="border-l pl-2">
                      <span className="font-medium">
                        {s.documentFilename}
                        {s.pageNumber ? `, page ${s.pageNumber}` : ''}
                      </span>
                      <p className="text-neutral-400">{s.snippet}</p>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {error && (
        <p className="mt-2 text-sm text-red-600">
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

      <div className="mt-4 flex gap-2">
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
          className="flex-1 rounded-md border px-3 py-2 text-sm"
        />
        <button
          onClick={() => void handleSend()}
          disabled={sending}
          className="rounded-md border px-3 py-2 text-sm disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </main>
  );
}
