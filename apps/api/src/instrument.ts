// Must be imported before any other module (see main.ts) — @sentry/nestjs's
// auto-instrumentation patches Nest's internals at require-time.
import * as Sentry from '@sentry/nestjs';

// Guarded so the app boots identically with or without a real Sentry
// project configured — matches every other third-party client in this repo
// (ClerkAuthGuard, OpenaiService, ObjectStorageService all lazy-error at point
// of use instead of requiring their credentials to exist).
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV,
    // One transaction per request at 1.0 outgrows Sentry's included quota as
    // soon as there is real traffic, and the sampled tenth still describes
    // the latency distribution. Errors are quota'd separately and are never
    // sampled — this only affects performance data.
    tracesSampleRate: 0.1,
    // Distinguishes these events from the worker's, which tags service=worker
    // so both processes can share one Sentry project.
    initialScope: { tags: { service: 'api' } },
  });
}
