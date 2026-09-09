'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-5 py-24">
      <div className="w-full max-w-reading">
        <h1 className="font-reading text-[clamp(1.6rem,2.7vw,2.3rem)] leading-[1.32] tracking-[-0.008em] text-ink">
          The reading breaks off here.
        </h1>
        <p className="mt-4 font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
          Something failed while rendering this page. The error has been logged; trying again often
          clears it.
        </p>
        <p className="mt-3 font-reading text-[0.9375rem] text-ink-faint">
          <span className="text-rubric">&dagger;</span>{' '}
          <span className="italic">
            &#10216; text corrupt{error.digest ? ` — ${error.digest}` : ''} &#10217;
          </span>
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            onClick={reset}
            className="border border-ink bg-ink px-4 py-1.5 font-chrome text-sm font-medium text-paper transition-colors hover:border-rubric hover:bg-rubric"
          >
            Try again
          </button>
          <Link
            href="/"
            className="border border-rule px-4 py-1.5 font-chrome text-sm text-ink transition-colors hover:border-ink"
          >
            Front matter
          </Link>
        </div>
      </div>
    </div>
  );
}
