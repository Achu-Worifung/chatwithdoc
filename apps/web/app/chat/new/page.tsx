'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ConversationDto } from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';

function NewConversationRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const api = useApiClient();
  const [error, setError] = useState<string | null>(null);
  const documentId = searchParams.get('documentId');

  useEffect(() => {
    if (!documentId) {
      setError('Missing documentId');
      return;
    }
    api
      .post<ConversationDto>('/conversations', { documentId })
      .then((conversation) => router.replace(`/chat/${conversation.id}`))
      .catch((err: Error) => setError(err.message));
  }, [documentId]);

  if (error) {
    return <p className="p-12 text-sm text-red-600">{error}</p>;
  }
  return <p className="p-12 text-sm text-neutral-500">Starting conversation…</p>;
}

export default function NewChatPage() {
  return (
    <Suspense fallback={<p className="p-12 text-sm text-neutral-500">Loading…</p>}>
      <NewConversationRedirect />
    </Suspense>
  );
}
