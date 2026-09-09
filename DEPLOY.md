# Deploying chatwithdoc

This repo ships real deploy artifacts (Dockerfiles, Fly.io configs, a
GitHub Actions workflow) but none of them have been exercised against a
live Fly.io account or a real Docker daemon — the sandbox this was built in
has neither. Everything below is written for someone doing the actual
first deploy, and the artifacts themselves were verified as far as
possible without those two things: see the "Deploy artifacts:
Dockerfiles..." commit for exactly what was and wasn't checked (a dry run
of `turbo prune` → `pnpm install` → `pnpm turbo run build` → running the
built `dist/main.js`/`dist/index.js` directly against real local
Postgres/Redis, but no actual `docker build`).

## Architecture

- **apps/web** deploys straight from source to **Vercel** (no Dockerfile —
  Vercel builds Next.js natively). Point it at this repo, set the root
  directory build settings per Vercel's monorepo docs (or use
  `vercel.json` if you prefer explicit config), and set env vars per the
  table below.
- **apps/api** and **apps/worker** each deploy as a separate Fly.io app,
  built from their own multi-stage `Dockerfile` via `fly.api.toml` /
  `fly.worker.toml`. They're separate apps (not two processes in one) so
  they scale independently — a burst of chat traffic shouldn't need to
  scale up ingestion capacity, and vice versa.
- **Postgres** → [Neon](https://neon.tech) (needs the `pgvector` extension
  enabled — Neon supports it natively, just run
  `CREATE EXTENSION IF NOT EXISTS vector;` once, which the first migration
  already does).
- **Redis** → [Upstash](https://upstash.com).
- **Object storage** → any S3-compatible bucket (production uses
  DigitalOcean Spaces). The browser uploads straight to it via a presigned
  PUT, so the bucket needs a CORS rule allowing `PUT` from your site's
  origin.

## One-time setup

1. **Fly.io**: create an account, install `flyctl`, `flyctl auth login`.
   From the repo root:
   ```bash
   flyctl launch --config fly.api.toml --no-deploy
   flyctl launch --config fly.worker.toml --no-deploy
   ```
   `--no-deploy` lets you review/adjust the generated app names (they must
   be globally unique — `chatwithdoc-api`/`chatwithdoc-worker` in the
   checked-in configs are placeholders) before the first real deploy.
2. **Neon**: create a project, enable the `vector` extension, copy the
   pooled connection string into `DATABASE_URL`.
3. **Upstash**: create a Redis database, copy its connection string into
   `REDIS_URL`.
4. **Object storage**: create the bucket and an access key pair, then set
   `S3_ENDPOINT` (the regional endpoint, without the bucket in it),
   `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and
   `S3_BUCKET`. Add a CORS rule on the bucket allowing `PUT` from your
   production origin, or browser uploads fail with a CORS error that never
   reaches your server logs.
5. **Clerk / OpenAI / Stripe**: create production API keys/webhook
   endpoints for each (see `.env.example` for exactly which vars each one
   needs). For Stripe specifically, create a **new** webhook endpoint
   pointed at your deployed api's `/webhooks/stripe` URL — its signing
   secret is different from any endpoint you used locally.
6. **Sentry**: create two projects (one Node.js, one Next.js), copy each
   DSN. The Node DSN goes to *both* the api and the worker — they tag their
   events `service=api` / `service=worker`, so one project serves both.
   Without a DSN on the worker, a failed ingestion is reported nowhere: the
   document just sits at `failed` with its `errorMessage` column set.

   `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT` are only needed if you
   want `apps/web`'s build to upload sourcemaps — generate an auth token
   under Sentry's Settings → Auth Tokens with the `project:releases` scope.

## Secrets

**Set `FRONTEND_ORIGIN` on the api, and set it to your real site origin.**
It is the one production variable that fails *silently*: unlike
`DATABASE_URL`/`REDIS_URL`, it has a default (`http://localhost:3000`), so
the api boots fine and `/health` returns `{"status":"ok"}` with it wrong.
Three things then break at once, none of them at boot:

- **CORS** (`main.ts`) — the deployed web app's requests are rejected by
  the browser.
- **Clerk's authorized-party check** (`clerk-auth.guard.ts`) — auth fails.
- **Stripe's return URLs** (`billing.service.ts`) — checkout and the
  billing portal send customers to `localhost` *after* they have paid.

Give it the scheme and no trailing slash — `https://example.com`, not
`https://example.com/`. A browser's `Origin` header never carries a
trailing slash, so CORS compares the two as different origins and fails.

Fly secrets (never in `fly.*.toml`, which is checked into git):

```bash
flyctl secrets set --config fly.api.toml \
  DATABASE_URL=... REDIS_URL=... \
  FRONTEND_ORIGIN=https://your-real-domain.com \
  CLERK_SECRET_KEY=... OPENAI_API_KEY=... \
  STRIPE_SECRET_KEY=... STRIPE_WEBHOOK_SECRET=... STRIPE_PRICE_ID_PRO=... \
  S3_ENDPOINT=... S3_REGION=... \
  S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=... S3_BUCKET=... \
  SENTRY_DSN=...

flyctl secrets set --config fly.worker.toml \
  DATABASE_URL=... REDIS_URL=... \
  OPENAI_API_KEY=... \
  S3_ENDPOINT=... S3_REGION=... \
  S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=... S3_BUCKET=... \
  SENTRY_DSN=...
```

Vercel env vars (Project Settings → Environment Variables):
`NEXT_PUBLIC_API_URL` (your deployed api's URL),
`NEXT_PUBLIC_SITE_URL` (the real production domain — used for canonical
links, OG/Twitter image URLs, and robots.txt/sitemap.xml; wrong or unset
in production and search engines see localhost URLs),
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`,
`NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_DSN`, and — only if uploading
sourcemaps — `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`.

GitHub Actions secret (Settings → Secrets and variables → Actions), needed
only if you want to deploy the api/worker via `.github/workflows/deploy.yml`
instead of `flyctl deploy` from your own machine:
`FLY_API_TOKEN` — generate with `flyctl tokens create deploy`.

## First deploy

```bash
flyctl deploy --config fly.api.toml
flyctl deploy --config fly.worker.toml
pnpm db:migrate    # run once, from anywhere with network access to Neon —
                    # points at DATABASE_URL, which for a first deploy
                    # should be your Neon connection string
pnpm db:seed       # seeds the Free/Pro Plan rows
```

Then deploy `apps/web` to Vercel (via its GitHub integration, or
`vercel --prod` from the repo root with the project's root directory set
to `apps/web`).

Confirm `https://<your-api>.fly.dev/health` returns `{"status":"ok"}`
before moving on.

Every deploy after the first can go through
`.github/workflows/deploy.yml` (manual `workflow_dispatch` from the
Actions tab) once `FLY_API_TOKEN` is set, or by re-running the two
`flyctl deploy` commands above.

## Staging environment

Keep staging and production on fully separate infrastructure, not just
separate env var values on the same accounts:

- A separate Neon **branch** (or project) — Neon branches are cheap and
  give you a realistic copy-on-write staging DB.
- A separate Upstash Redis database.
- Clerk's built-in dev/staging instance (a Clerk project has separate
  test and live instances by default — use the test one for staging).
- Stripe **test mode** with its own webhook endpoint (test mode has a
  different signing secret than live mode, even for the same Stripe
  account).
- A separate bucket, e.g. `chatwithdoc-documents-staging`, with its own
  CORS rule for the staging origin.
- Separate Fly apps (`chatwithdoc-api-staging`, `chatwithdoc-worker-staging`)
  with their own `fly.toml`s (copy `fly.api.toml`/`fly.worker.toml` and
  change `app`), or a second `flyctl launch` targeting a staging org/name.
- A separate Sentry project (or the same project with an `environment` tag
  — either works; separate projects keep staging noise out of production
  alerting).
- `FRONTEND_ORIGIN` set to the *staging* site's origin. It is per
  environment, and pointing staging at the production origin breaks
  staging's CORS and auth in exactly the ways described under "Secrets".

## Troubleshooting a bad deploy

- **`/health` doesn't respond**: check `flyctl logs --config fly.api.toml`
  first — a missing/invalid `DATABASE_URL` or `REDIS_URL` secret is the
  most common cause (the api fails its Zod env validation at boot and
  exits immediately, before the HTTP server binds).
- **Documents stay stuck in `uploaded`/`processing`**: the worker isn't
  running or can't reach Redis/object storage — check `flyctl logs --config
  fly.worker.toml`.
- **Stripe webhooks failing signature verification**: `STRIPE_WEBHOOK_SECRET`
  doesn't match the endpoint Stripe is actually sending to — each webhook
  endpoint (test mode, live mode, and any Stripe CLI forwarding) has its
  own secret.
- **Every api call from the browser fails CORS, or sign-in never sticks, or
  paying customers land on `localhost` after checkout**: all three are
  `FRONTEND_ORIGIN` unset or wrong on the api — see the note under
  "Secrets". Nothing logs an error for this; the api considers itself
  healthy throughout.
- **`POST /documents` 500s with a storage config error**: one of the five
  `S3_*` secrets is missing — the message names which. If the upload URL is
  issued but the browser's `PUT` fails, that's the bucket's CORS rule, not
  the api.
