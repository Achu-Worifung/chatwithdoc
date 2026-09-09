'use client';

import Link from 'next/link';
import { SignedIn, SignedOut, UserButton } from '@clerk/nextjs';

const linkClass =
  'font-chrome text-sm text-ink-soft underline decoration-rule decoration-1 underline-offset-4 transition-colors hover:text-rubric hover:decoration-rubric';

// The auth-aware corner nav — split out of the (server) homepage so the
// page itself can stay a server component and export real metadata; only
// this small piece needs Clerk's client hooks.
export function HomeNav() {
  return (
    <nav className="flex items-center gap-5">
      <Link href="/pricing" className={linkClass}>
        Pricing
      </Link>
      <SignedOut>
        <Link href="/sign-in" className={linkClass}>
          Sign in
        </Link>
      </SignedOut>
      <SignedIn>
        <Link href="/documents" className={linkClass}>
          My documents
        </Link>
        <UserButton />
      </SignedIn>
    </nav>
  );
}
