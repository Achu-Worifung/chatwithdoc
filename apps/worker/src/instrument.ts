// Must be imported before any other module (see index.ts) — Sentry's
// auto-instrumentation patches Postgres/Redis/http clients at require-time.
import * as Sentry from '@sentry/node';

// Guarded so the worker boots identically with or without a real Sentry
// project configured — matches apps/api's instrument.ts and every other
// third-party client in this repo.
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV,
    // Deliberately not the api's 1.0. An http service emits a transaction per
    // request; a queue consumer emits them continuously as it polls Redis,
    // whether or not any work arrives — measured at ~28 transactions per job
    // against one error. Sampling keeps latency data available for diagnosing
    // slow ingestion without spending the whole Sentry quota on idle polling.
    tracesSampleRate: 0.05,
    // The api and worker can share one Sentry project (DEPLOY.md suggests a
    // single Node project for both), so tag which process an event came from.
    initialScope: { tags: { service: 'worker' } },
  });
}
