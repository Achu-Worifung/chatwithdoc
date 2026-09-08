import type { Instrumentation } from 'next';

// Next.js 15's instrumentation hook — register() runs once per server
// runtime (nodejs and edge separately) before any route handles a request.
// Guarded the same way as apps/api/src/instrument.ts: boots identically
// with or without a real Sentry project configured.
export async function register(): Promise<void> {
  if (!process.env.SENTRY_DSN) return;

  const Sentry = await import('@sentry/nextjs');
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    tracesSampleRate: 1.0,
  });
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!process.env.SENTRY_DSN) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.captureRequestError(...args);
};
