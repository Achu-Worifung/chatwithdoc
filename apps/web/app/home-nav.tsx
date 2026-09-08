'use client';

import Link from 'next/link';
import { SignedIn, SignedOut, UserButton } from '@clerk/nextjs';

// The auth-aware corner nav — split out of the (server) homepage so the
// page itself can stay a server component and export real metadata; only
// this small piece needs Clerk's client hooks.
export function HomeNav() {
  return (
    <div className="flex items-center gap-4">
      <SignedOut>
        <Link href="/pricing" className="text-sm underline">
          Pricing
        </Link>
        <Link href="/sign-in" className="text-sm underline">
          Sign in
        </Link>
      </SignedOut>
      <SignedIn>
        <Link href="/pricing" className="text-sm underline">
          Pricing
        </Link>
        <Link href="/documents" className="text-sm underline">
          My documents
        </Link>
        <UserButton />
      </SignedIn>
    </div>
  );
}
