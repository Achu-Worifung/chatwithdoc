'use client';

import { type ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { ClerkLoaded, ClerkLoading, SignedIn, SignedOut } from '@clerk/nextjs';
import type {
  CheckoutSessionResponse,
  CreateCheckoutSessionRequest,
  PlanDto,
} from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';
import { Reveal } from '../_components/landing/primitives';

type Row = { label: string; value: string };
type PlanId = 'free' | 'pro';

/**
 * Copy and the publicly documented figures. The limits that actually govern
 * entitlement come from GET /plans and replace these once loaded; the static
 * set keeps the page useful and honest if that request is slow or fails.
 * Per-document size is not published, so it appears only from live data.
 */
const PLAN_COPY: Record<
  PlanId,
  { name: string; price: string; cadence: string; published: Row[]; featured?: boolean }
> = {
  free: {
    name: 'Free',
    price: '$0',
    cadence: 'forever',
    published: [
      { label: 'Documents', value: '5' },
      { label: 'Questions a month', value: '50' },
    ],
  },
  pro: {
    name: 'Pro',
    price: '$19',
    cadence: 'per month',
    published: [
      { label: 'Documents', value: '200' },
      { label: 'Storage', value: '10 GB' },
      { label: 'Questions a month', value: '2,000' },
    ],
    featured: true,
  },
};

const ORDER: PlanId[] = ['free', 'pro'];

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${Math.round(bytes / (1024 * 1024 * 1024))} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

function liveRows(plan: PlanDto): Row[] {
  return [
    { label: 'Documents', value: plan.maxDocuments.toLocaleString('en-US') },
    { label: 'Storage', value: formatBytes(plan.maxStorageBytes) },
    { label: 'Per document', value: formatBytes(plan.maxDocSizeBytes) },
    { label: 'Questions a month', value: plan.maxMessagesPerMonth.toLocaleString('en-US') },
  ];
}

const primaryButton =
  'inline-flex items-center bg-ink px-5 py-2.5 font-chrome text-sm font-medium tracking-wide text-paper transition-colors hover:bg-rubric focus-visible:bg-rubric disabled:opacity-50';
const underlinedLink =
  'font-chrome text-sm text-ink underline decoration-rule decoration-1 underline-offset-4 transition-colors hover:text-rubric hover:decoration-rubric';

/**
 * Auth-aware CTA. The signed-out action is also the fallback while Clerk is
 * still loading, so a working call to action always renders.
 */
function PlanCta({
  fallback,
  signedIn,
}: {
  fallback: ReactNode;
  signedIn: ReactNode;
}) {
  return (
    <>
      <ClerkLoading>{fallback}</ClerkLoading>
      <ClerkLoaded>
        <SignedOut>{fallback}</SignedOut>
        <SignedIn>{signedIn}</SignedIn>
      </ClerkLoaded>
    </>
  );
}

export function PlanEditions() {
  const api = useApiClient();
  const [plans, setPlans] = useState<PlanDto[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [checkingOut, setCheckingOut] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<PlanDto[]>('/plans')
      .then(setPlans)
      .catch(() => setLoadFailed(true));
  }, []);

  const handleUpgrade = async (planId: string) => {
    setCheckingOut(planId);
    setCheckoutError(null);
    try {
      const body: CreateCheckoutSessionRequest = { planId };
      const { url } = await api.post<CheckoutSessionResponse>('/billing/checkout-session', body);
      window.location.href = url;
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : String(err));
      setCheckingOut(null);
    }
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-5 sm:px-8">
      <div className="md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:gap-x-14">
        <Reveal className="mb-8 md:mb-0 md:sticky md:top-14 md:h-fit">
          <h2 className="text-balance font-reading text-[clamp(1.35rem,2vw,1.75rem)] leading-[1.22] tracking-[-0.01em]">
            The two editions
          </h2>
        </Reveal>

        <div>
          <div className="grid gap-6 sm:grid-cols-2">
            {ORDER.map((id, i) => {
              const copy = PLAN_COPY[id];
              const live = plans.find((p) => p.id === id);
              const rows = live ? liveRows(live) : copy.published;
              return (
                <Reveal
                  key={id}
                  delay={i * 0.06}
                  className={`flex flex-col border p-6 ${
                    copy.featured ? 'border-ink bg-paper-raised' : 'border-rule'
                  }`}
                >
                  <div className="flex items-baseline justify-between">
                    <h3 className="font-reading text-xl text-ink">{copy.name}</h3>
                    <p className="font-reading">
                      <span className="tnum text-2xl text-ink">{copy.price}</span>{' '}
                      <span className="font-chrome text-xs text-ink-faint">{copy.cadence}</span>
                    </p>
                  </div>

                  <ul className="mt-4 space-y-2 border-t border-rule pt-4 font-reading text-[0.9375rem] leading-snug text-ink-soft">
                    {rows.map((r) => (
                      <li key={r.label}>
                        <span className="text-ink">{r.label}</span>
                        <span className="mx-1.5 text-ink-faint">]</span>
                        <span className="tnum text-ink">{r.value}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-6">
                    {id === 'free' ? (
                      <PlanCta
                        fallback={
                          <Link href="/sign-up" className={primaryButton}>
                            Get started free
                          </Link>
                        }
                        signedIn={
                          <p className="font-chrome text-xs uppercase tracking-label text-ink-faint">
                            Included with your account
                          </p>
                        }
                      />
                    ) : (
                      <PlanCta
                        fallback={
                          <Link href="/sign-in" className={underlinedLink}>
                            Sign in to upgrade
                          </Link>
                        }
                        signedIn={
                          <button
                            type="button"
                            onClick={() => void handleUpgrade(id)}
                            disabled={checkingOut === id}
                            className={primaryButton}
                          >
                            {checkingOut === id ? 'Redirecting…' : 'Upgrade to Pro'}
                          </button>
                        }
                      />
                    )}
                  </div>
                </Reveal>
              );
            })}
          </div>

          {checkoutError && (
            <p className="mt-5 max-w-measure font-reading text-[0.9375rem] italic leading-relaxed text-ink-soft">
              That didn’t go through — {checkoutError}. Try again, or open Manage billing below.
            </p>
          )}
          {loadFailed && (
            <p className="mt-5 font-reading text-[0.8125rem] italic text-ink-faint">
              Showing published figures; live limits couldn’t be loaded.
            </p>
          )}

          <SignedIn>
            <Link href="/billing" className={`mt-6 inline-block ${underlinedLink}`}>
              Manage billing
            </Link>
          </SignedIn>
        </div>
      </div>
    </section>
  );
}
