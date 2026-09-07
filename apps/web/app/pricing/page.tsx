'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { SignedIn, SignedOut } from '@clerk/nextjs';
import type { CheckoutSessionResponse, CreateCheckoutSessionRequest, PlanDto } from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';

// Price display only — actual billing amounts live in Stripe's price
// objects, not enforced or read from here. Limits (the part that matters
// for entitlement enforcement) come from GET /plans below.
const PRICE_LABEL: Record<string, string> = {
  free: '$0/mo',
  pro: '$19/mo',
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${Math.round(bytes / (1024 * 1024 * 1024))} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

export default function PricingPage() {
  const api = useApiClient();
  const [plans, setPlans] = useState<PlanDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [checkingOut, setCheckingOut] = useState<string | null>(null);

  useEffect(() => {
    api.get<PlanDto[]>('/plans').then(setPlans).catch((err: Error) => setError(err.message));
  }, []);

  const handleUpgrade = async (planId: string) => {
    setCheckingOut(planId);
    setError(null);
    try {
      const body: CreateCheckoutSessionRequest = { planId };
      const { url } = await api.post<CheckoutSessionResponse>('/billing/checkout-session', body);
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setCheckingOut(null);
    }
  };

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Pricing</h1>
        <Link href="/" className="text-sm underline">
          Home
        </Link>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {plans.map((plan) => (
          <div key={plan.id} className="flex flex-col gap-3 rounded-md border p-6">
            <h2 className="text-lg font-semibold">{plan.name}</h2>
            <p className="text-2xl font-bold">{PRICE_LABEL[plan.id] ?? ''}</p>
            <ul className="flex flex-col gap-1 text-sm text-neutral-600">
              <li>Up to {plan.maxDocuments} documents</li>
              <li>{formatBytes(plan.maxStorageBytes)} total storage</li>
              <li>Up to {formatBytes(plan.maxDocSizeBytes)} per document</li>
              <li>{plan.maxMessagesPerMonth} messages/month</li>
            </ul>

            {plan.id === 'free' ? (
              <SignedOut>
                <Link href="/sign-up" className="mt-2 rounded-md border px-3 py-1.5 text-center text-sm">
                  Get started
                </Link>
              </SignedOut>
            ) : (
              <>
                <SignedIn>
                  <button
                    onClick={() => void handleUpgrade(plan.id)}
                    disabled={checkingOut === plan.id}
                    className="mt-2 rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                  >
                    {checkingOut === plan.id ? 'Redirecting…' : 'Upgrade'}
                  </button>
                </SignedIn>
                <SignedOut>
                  <Link href="/sign-in" className="mt-2 rounded-md border px-3 py-1.5 text-center text-sm">
                    Sign in to upgrade
                  </Link>
                </SignedOut>
              </>
            )}
          </div>
        ))}
        {plans.length === 0 && !error && <p className="text-sm text-neutral-500">Loading plans…</p>}
      </div>

      <SignedIn>
        <Link href="/billing" className="text-sm underline">
          Manage billing
        </Link>
      </SignedIn>
    </main>
  );
}
