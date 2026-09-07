'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type { PortalSessionResponse, SubscriptionDto, UsageDto } from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

function UsageBar({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-neutral-500">
          {used} / {max}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-neutral-100">
        <div
          className={`h-2 rounded-full ${pct >= 100 ? 'bg-red-500' : 'bg-neutral-900'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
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
    <main className="mx-auto flex max-w-2xl flex-col gap-6 p-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Billing</h1>
        <div className="flex items-center gap-4">
          <Link href="/pricing" className="text-sm underline">
            Pricing
          </Link>
          <Link href="/documents" className="text-sm underline">
            Documents
          </Link>
        </div>
      </div>

      {checkoutStatus === 'success' && (
        <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          Subscription updated — thanks!
        </p>
      )}
      {checkoutStatus === 'cancel' && (
        <p className="rounded-md border px-3 py-2 text-sm text-neutral-500">Checkout was canceled.</p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {subscription && (
        <div className="rounded-md border p-4 text-sm">
          <p className="font-medium">{subscription.planName} plan</p>
          <p className="text-neutral-500">Status: {subscription.status}</p>
          {subscription.currentPeriodEnd && (
            <p className="text-neutral-500">
              {subscription.cancelAtPeriodEnd ? 'Ends' : 'Renews'}{' '}
              {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
            </p>
          )}
          <button
            onClick={() => void handleManageBilling()}
            disabled={openingPortal}
            className="mt-3 rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
          >
            {openingPortal ? 'Opening…' : 'Manage billing'}
          </button>
        </div>
      )}

      {usage && (
        <div className="flex flex-col gap-4 rounded-md border p-4">
          <h2 className="text-sm font-medium">Usage this period</h2>
          <UsageBar label="Documents" used={usage.documentsCount} max={usage.maxDocuments} />
          <UsageBar label="Messages" used={usage.messagesUsed} max={usage.maxMessagesPerMonth} />
          <div className="flex justify-between text-sm">
            <span>Storage</span>
            <span className="text-neutral-500">
              {formatBytes(usage.storageBytesUsed)} / {formatBytes(usage.maxStorageBytes)}
            </span>
          </div>
        </div>
      )}
    </main>
  );
}

export default function BillingPage() {
  return (
    <Suspense fallback={<p className="p-12 text-sm text-neutral-500">Loading…</p>}>
      <BillingContent />
    </Suspense>
  );
}
