'use client';

import { useAuth } from '@clerk/nextjs';
import { useCallback, useMemo } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface ApiClient {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  patch<T>(path: string, body?: unknown): Promise<T>;
  del(path: string): Promise<void>;
}

/** Thrown on any non-2xx response — carries the status and parsed body so
 * callers can distinguish e.g. a 403 LimitExceeded from any other failure. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
  ) {
    super(typeof body === 'object' && body && 'message' in body ? String(body.message) : `API request failed with ${status}`);
    this.name = 'ApiError';
  }
}

export function isLimitExceededError(err: unknown): err is ApiError & { body: { limitType: string; planId: string } } {
  return (
    err instanceof ApiError &&
    typeof err.body === 'object' &&
    err.body !== null &&
    (err.body as { error?: string }).error === 'LimitExceeded'
  );
}

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON — keep the raw text as the body */
    }
    throw new ApiError(res.status, body);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

/** Authenticated API client — attaches the current Clerk session token. */
export function useApiClient(): ApiClient {
  const { getToken } = useAuth();

  const request = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const token = await getToken();
      const res = await fetch(`${API_URL}${path}`, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...init?.headers,
        },
      });
      return parseResponse<T>(res);
    },
    [getToken],
  );

  return useMemo(
    () => ({
      get: (path) => request(path),
      post: (path, body) => request(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
      patch: (path, body) => request(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),
      del: (path) => request(path, { method: 'DELETE' }),
    }),
    [request],
  );
}
