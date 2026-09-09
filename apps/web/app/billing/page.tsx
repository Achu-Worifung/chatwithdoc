'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { PortalSessionResponse, SubscriptionDto, UsageDto } from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';
import { cn } from '@/lib/cn';
import { AppHeader } from '../_components/app-header';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

const formatCount = (n: number) => n.toLocaleString('en-US');

function Meter({
  label,
  used,
  max,
  format = formatCount,
}: {
  label: string;
  used: number;
  max: number;
  format?: (n: number) => string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const over = max > 0 && used >= max;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-reading text-[0.9375rem] text-ink-soft">{label}</span>
        <span className={cn('tnum text-[0.9375rem]', over ? 'text-rubric' : 'text-ink')}>
          {format(used)} <span className="text-ink-faint">of</span> {format(max)}
        </span>
      </div>
      <div className="h-[3px] w-full bg-rule">
        <div
          className={cn('h-full', over ? 'bg-rubric' : 'bg-ink')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline">
      <span className="font-reading text-[0.9375rem] text-ink-soft">{label}</span>
      <span className="mx-1.5 text-ink-faint">]</span>
      <span className="tnum text-[0.9375rem] text-ink">{value}</span>
    </div>
  );
}

function BillingContent() {
  const api = useApiClient();
  const searchParams = useSearchParams();
  const checkoutStatus = searchParams.get('checkout');

  const [subscription, setSubscription] = useState<SubscriptionDto | null>(null);
  const [usage, setUsage] = useState<UsageDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openingPortal, setOpeningPortal] = useState(false);

  const refresh = useCallback(async () => {
    const [sub, use] = await Promise.all([
      api.get<SubscriptionDto>('/billing/subscription'),
      api.get<UsageDto>('/usage'),
    ]);
    setSubscription(sub);
    setUsage(use);
  }, [api]);

  useEffect(() => {
    refresh().catch((err: Error) => setError(err.message));
  }, [refresh]);

  const handleManageBilling = async () => {
    setOpeningPortal(true);
    setError(null);
    try {
      const { url } = await api.post<PortalSessionResponse>('/billing/portal-session');
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setOpeningPortal(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-measure flex-1 px-5 py-12 sm:px-8">
      <h1 className="font-reading text-[clamp(1.5rem,2.2vw,1.9rem)] leading-tight tracking-[-0.01em] text-ink">
        Billing
      </h1>

      {checkoutStatus === 'success' && (
        <p className="mt-4 border-l border-rule pl-3 font-reading text-[0.9375rem] text-ink">
          Subscription updated — thank you.
        </p>
      )}
      {checkoutStatus === 'cancel' && (
        <p className="mt-4 border-l border-rule pl-3 font-reading text-[0.9375rem] italic text-ink-faint">
          Checkout was canceled.
        </p>
      )}
      {error && <p className="mt-4 font-reading text-[0.9375rem] text-rubric">{error}</p>}

      {subscription && (
        <section className="mt-8 border border-rule bg-paper-raised p-5">
          <h2 className="font-reading text-[1.25rem] leading-snug text-ink">
            {subscription.planName} plan
          </h2>
          <div className="mt-3 flex flex-col gap-1">
            <Fact label="Status" value={subscription.status.replace(/_/g, ' ')} />
            {subscription.currentPeriodEnd && (
              <Fact
                label={subscription.cancelAtPeriodEnd ? 'Ends' : 'Renews'}
                value={new Date(subscription.currentPeriodEnd).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              />
            )}
          </div>
          <button
            onClick={() => void handleManageBilling()}
            disabled={openingPortal}
            className="mt-4 border border-ink bg-ink px-4 py-1.5 font-chrome text-sm font-medium text-paper transition-colors hover:border-rubric hover:bg-rubric disabled:opacity-40"
          >
            {openingPortal ? 'Opening…' : 'Manage billing'}
          </button>
        </section>
      )}

      {usage && (
        <section className="mt-6 border border-rule p-5">
          <h2 className="font-reading text-[1.25rem] leading-snug text-ink">Usage this period</h2>
          <div className="mt-4 flex flex-col gap-4">
            <Meter label="Documents" used={usage.documentsCount} max={usage.maxDocuments} />
            <Meter
              label="Questions"
              used={usage.messagesUsed}
              max={usage.maxMessagesPerMonth}
            />
            <Meter
              label="Storage"
              used={usage.storageBytesUsed}
              max={usage.maxStorageBytes}
              format={formatBytes}
            />
          </div>
        </section>
      )}
    </main>
  );
}

export default function BillingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <AppHeader current="billing" />
      <Suspense
        fallback={
          <p className="mx-auto w-full max-w-measure px-5 py-12 font-reading text-[1.0625rem] italic text-ink-soft sm:px-8">
            Loading…
          </p>
        }
      >
        <BillingContent />
      </Suspense>
    </div>
  );
}
