'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import type { CreateSubscriptionRequest, SubscriptionIntentResponse } from '@chatwithdoc/shared-types';
import { useApiClient } from '@/lib/use-api-client';
import { AppHeader } from '../_components/app-header';
import { stripeElementsOptions } from '../_components/stripe-appearance';

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '');

const submitButton =
  'w-full bg-ink px-5 py-2.5 font-chrome text-sm font-medium tracking-wide text-paper transition-colors hover:bg-rubric disabled:opacity-50';

/** The actual form — our markup, our submit handling; Stripe only owns the
 * Payment Element's card/wallet fields inside it. */
function PayForm() {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setSubmitting(true);
    setError(null);

    const { error: confirmError } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/billing?checkout=success` },
    });

    // Only reached on immediate failure (declined card, validation) —
    // success/3DS instead navigates the browser to return_url.
    setError(confirmError.message ?? 'Payment failed');
    setSubmitting(false);
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-5">
      <PaymentElement />
      {error && <p className="font-reading text-[0.9375rem] text-rubric">{error}</p>}
      <button type="submit" disabled={!stripe || submitting} className={submitButton}>
        {submitting ? 'Processing…' : 'Subscribe — $18.99/mo'}
      </button>
    </form>
  );
}

function CheckoutContent() {
  const api = useApiClient();
  const planId = useSearchParams().get('plan') ?? 'pro';
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const body: CreateSubscriptionRequest = { planId };
    api
      .post<SubscriptionIntentResponse>('/billing/subscribe', body)
      .then((res) => setClientSecret(res.clientSecret))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [api, planId]);

  if (error) {
    return (
      <p className="font-reading text-[0.9375rem] text-rubric">Couldn’t start checkout — {error}.</p>
    );
  }
  if (!clientSecret) {
    return <p className="font-reading text-[0.9375rem] italic text-ink-soft">Loading…</p>;
  }

  return (
    <Elements stripe={stripePromise} options={{ clientSecret, ...stripeElementsOptions }}>
      <PayForm />
    </Elements>
  );
}

export default function CheckoutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <AppHeader current="billing" />
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-12 sm:px-8">
        <h1 className="mb-6 font-reading text-[1.5rem] leading-tight text-ink">Subscribe to Pro</h1>
        <Suspense fallback={<p className="font-reading text-[0.9375rem] italic text-ink-soft">Loading…</p>}>
          <CheckoutContent />
        </Suspense>
      </main>
    </div>
  );
}
