import { withSentryConfig } from '@sentry/nextjs/config';

/** @type {import('next').NextConfig} */
const nextConfig = {};

// Only wrap with withSentryConfig when a real Sentry project is configured
// (SENTRY_AUTH_TOKEN present) — otherwise it would try to create a release
// and upload sourcemaps to Sentry's API during every build, which fails (or
// silently does nothing useful) with no account. Plain nextConfig keeps
// `next build` identical to before this file existed.
export default process.env.SENTRY_AUTH_TOKEN
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: true,
    })
  : nextConfig;
