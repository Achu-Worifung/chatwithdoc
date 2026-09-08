import type { ChatStreamEvent } from '@chatwithdoc/shared-types';
import { ApiError } from './use-api-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/**
 * Streams a chat message response over SSE-over-POST. EventSource can't do
 * POST or custom (Authorization) headers, so this parses the stream by hand
 * from a fetch() ReadableStream instead.
 */
export async function streamChatMessage(
  conversationId: string,
  content: string,
  token: string | null,
  onEvent: (event: ChatStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${API_URL}/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ content }),
    signal,
  });
  if (!res.ok) {
    // The controller sends a proper JSON error body (e.g. LimitExceeded)
    // for failures before streaming starts — parse it so callers can tell
    // those apart from a generic failure, same as useApiClient does.
    const text = await res.text().catch(() => '');
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON — keep the raw text as the body */
    }
    throw new ApiError(res.status, body);
  }
  if (!res.body) {
    throw new Error('Chat request returned no response body');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data: ')) continue;
      onEvent(JSON.parse(line.slice('data: '.length)) as ChatStreamEvent);
    }
  }
}
