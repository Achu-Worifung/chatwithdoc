'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ConversationDto } from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';
import { AppHeader } from '../_components/app-header';

export default function ConversationsPage() {
  const api = useApiClient();
  const [conversations, setConversations] = useState<ConversationDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<ConversationDto[]>('/conversations')
      .then(setConversations)
      .catch((err: Error) => setError(err.message));
  }, [api]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      await api.del(`/conversations/${id}`);
      setConversations((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <AppHeader current="chat" />

      <main className="mx-auto w-full max-w-measure flex-1 px-5 py-12 sm:px-8">
        <h1 className="font-reading text-[clamp(1.5rem,2.2vw,1.9rem)] leading-tight tracking-[-0.01em] text-ink">
          Conversations
        </h1>

        {error && (
          <p className="mt-4 font-reading text-[0.9375rem] text-rubric">{error}</p>
        )}

        {conversations.length === 0 && !error ? (
          <p className="mt-6 font-reading text-[1.0625rem] italic leading-relaxed text-ink-soft">
            No conversations yet — start one from{' '}
            <Link
              href="/documents"
              className="not-italic text-ink underline decoration-ink underline-offset-4 transition-colors hover:text-rubric hover:decoration-rubric"
            >
              your documents
            </Link>
            .
          </p>
        ) : (
          <ul className="mt-8">
            {conversations.map((c) => {
              const docs = c.documentTitles.join(', ');
              return (
                <li
                  key={c.id}
                  className="flex items-start gap-4 border-t border-rule transition-colors hover:bg-paper-raised"
                >
                  <Link href={`/chat/${c.id}`} className="block flex-1 py-4">
                    <span className="block font-reading text-[1.0625rem] leading-snug text-ink">
                      {c.title ?? 'Untitled conversation'}
                    </span>
                    {docs && docs !== c.title && (
                      <span className="mt-0.5 block font-reading text-[0.9375rem] text-ink-soft">
                        {docs}
                      </span>
                    )}
                    <span className="mt-1 block tnum text-xs text-ink-faint">
                      Updated{' '}
                      {new Date(c.updatedAt).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </Link>
                  <button
                    onClick={() => void handleDelete(c.id)}
                    disabled={deletingId === c.id}
                    className="shrink-0 py-4 font-chrome text-xs uppercase tracking-label text-ink-faint transition-colors hover:text-rubric disabled:opacity-40"
                  >
                    {deletingId === c.id ? 'Deleting…' : 'Delete'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
