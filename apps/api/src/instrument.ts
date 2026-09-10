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
    tracesSampleRate: 1.0,
  });
}
