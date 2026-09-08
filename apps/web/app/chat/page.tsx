'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ConversationDto } from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';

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
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Conversations</h1>
        <Link href="/documents" className="text-sm underline">
          Documents
        </Link>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <ul className="flex flex-col gap-2">
        {conversations.map((c) => (
          <li key={c.id}>
            <Link
              href={`/chat/${c.id}`}
              className="flex flex-col gap-1 rounded-md border px-3 py-2 text-sm hover:bg-neutral-50"
            >
              <span className="font-medium">{c.title ?? 'Untitled conversation'}</span>
              <span className="text-neutral-500">{c.documentTitles.join(', ')}</span>
              <span className="text-xs text-neutral-400">
                Updated {new Date(c.updatedAt).toLocaleString()}
              </span>
            </Link>
          </li>
        ))}
        {conversations.length === 0 && !error && (
          <p className="text-sm text-neutral-500">
            No conversations yet — start one from{' '}
            <Link href="/documents" className="underline">
              your documents
            </Link>
            .
          </p>
        )}
      </ul>
    </main>
  );
}
