'use client';

import Link from 'next/link';
import { UserButton } from '@clerk/nextjs';
import { cn } from '@/lib/cn';

const NAV = [
  { key: 'chat', href: '/chat', label: 'Conversations' },
  { key: 'documents', href: '/documents', label: 'Documents' },
  { key: 'billing', href: '/billing', label: 'Billing' },
] as const;

/** The in-product running head: wordmark, section nav, account menu. */
export function AppHeader({ current }: { current?: (typeof NAV)[number]['key'] }) {
  return (
    <header className="border-b border-rule">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3.5 sm:px-8">
        <Link
          href="/"
          className="font-reading text-[0.9375rem] uppercase tracking-[0.18em] text-ink transition-colors hover:text-rubric"
        >
          ChatWithDoc
        </Link>
        <nav className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-[0.8125rem] sm:gap-x-5 sm:text-sm">
          {NAV.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={current === item.key ? 'page' : undefined}
              className={cn(
                'font-chrome underline decoration-1 underline-offset-4 transition-colors hover:text-rubric hover:decoration-rubric',
                current === item.key
                  ? 'text-ink decoration-ink'
                  : 'text-ink-soft decoration-rule',
              )}
            >
              {item.label}
            </Link>
          ))}
          <UserButton />
        </nav>
      </div>
    </header>
  );
}
