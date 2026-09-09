'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ConversationDto, CreateConversationRequest } from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';

function NewConversationRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const api = useApiClient();
  const [error, setError] = useState<string | null>(null);
  const documentIds = searchParams.get('documentIds')?.split(',').filter(Boolean) ?? [];

  useEffect(() => {
    if (documentIds.length === 0) {
      setError('Missing documentIds');
      return;
    }
    const body: CreateConversationRequest = { documentIds };
    api
      .post<ConversationDto>('/conversations', body)
      .then((conversation) => router.replace(`/chat/${conversation.id}`))
      .catch((err: Error) => setError(err.message));
  }, [searchParams]);

  if (error) {
    return <p className="p-12 font-reading text-[0.9375rem] text-rubric">{error}</p>;
  }
  return (
    <p className="p-12 font-reading text-[1.0625rem] italic text-ink-soft">
      Starting conversation…
    </p>
  );
}

export default function NewChatPage() {
  return (
    <Suspense
      fallback={
        <p className="p-12 font-reading text-[1.0625rem] italic text-ink-soft">Loading…</p>
      }
    >
      <NewConversationRedirect />
    </Suspense>
  );
}
