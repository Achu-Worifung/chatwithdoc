import * as Sentry from '@sentry/nextjs';

// Current (post-Next.js-15.3) convention — replaces the legacy
// sentry.client.config.ts file. Runs in the browser, so the DSN must be a
// NEXT_PUBLIC_ var. Guarded the same way as the server-side instrumentation.
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    tracesSampleRate: 1.0,
  });
}
