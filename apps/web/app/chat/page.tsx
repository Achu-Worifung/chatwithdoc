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

  useEffect(() => {
    api
      .get<ConversationDto[]>('/conversations')
      .then(setConversations)
      .catch((err: Error) => setError(err.message));
  }, [api]);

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
            {conversations.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/chat/${c.id}`}
                  className="block border-t border-rule py-4 transition-colors hover:bg-paper-raised"
                >
                  <span className="block font-reading text-[1.0625rem] leading-snug text-ink">
                    {c.title ?? 'Untitled conversation'}
                  </span>
                  {c.documentTitles.length > 0 && (
                    <span className="mt-0.5 block font-reading text-[0.9375rem] text-ink-soft">
                      {c.documentTitles.join(', ')}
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
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
