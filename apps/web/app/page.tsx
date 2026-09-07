'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { SignedIn, SignedOut, UserButton } from '@clerk/nextjs';
import { getHealth } from '@/lib/api-client';

export default function HomePage() {
  const [apiStatus, setApiStatus] = useState<'checking' | 'ok' | 'unreachable'>('checking');

  useEffect(() => {
    getHealth()
      .then((res) => setApiStatus(res.status))
      .catch(() => setApiStatus('unreachable'));
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-24">
      <div className="absolute right-6 top-6 flex items-center gap-4">
        <SignedOut>
          <Link href="/sign-in" className="text-sm underline">
            Sign in
          </Link>
        </SignedOut>
        <SignedIn>
          <Link href="/documents" className="text-sm underline">
            My documents
          </Link>
          <UserButton />
        </SignedIn>
      </div>
      <h1 className="text-3xl font-semibold">ChatWithDoc</h1>
      <p className="text-neutral-500">Chat with your documents.</p>
      <p className="rounded-md border px-4 py-2 text-sm">
        API:{' '}
        <span
          className={
            apiStatus === 'ok'
              ? 'text-green-600'
              : apiStatus === 'unreachable'
                ? 'text-red-600'
                : 'text-neutral-500'
          }
        >
          {apiStatus}
        </span>
      </p>
    </main>
  );
}
