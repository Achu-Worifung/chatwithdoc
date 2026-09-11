# Deploying chatwithdoc

> **This is not the live deploy path.** Production runs on a single droplet
> — see `DEPLOY-DROPLET.md`. This file's third-party setup steps (Clerk,
> OpenAI, Stripe, Sentry) still apply verbatim; its App Platform/managed-
> database steps do not — kept here in case that's worth switching back to
> later (more $/mo, less to operate yourself).

Target is **DigitalOcean**: App Platform for all three components, managed
Postgres and Redis/Valkey, Spaces for object storage.

None of this has been exercised against a live DigitalOcean account — the
sandbox this was built in has neither an account nor a Docker daemon. The
Dockerfiles were verified as far as possible without one (a dry run of
`turbo prune` → `pnpm install` → `pnpm turbo run build` → running the built
`dist/main.js`/`dist/index.js` against real local Postgres/Redis, but no
actual `docker build`). Treat the App Platform specifics — instance size
slugs, tier prices, which extensions a managed database offers — as things
to confirm in the console rather than as verified fact.

## Architecture

One App Platform app, three components:

| Component | Type | Built from | Route |
|---|---|---|---|
| `web` | service | Node buildpack (`apps/web`) | `/` |
| `api` | service | `apps/api/Dockerfile` | `/api` |
| `worker` | worker | `apps/worker/Dockerfile` | none — no HTTP port |

Backing services: **managed Postgres** (needs `pgvector`), **managed
Redis/Valkey** (BullMQ queue + rate limiter), and a **Space** for uploaded
documents.

`.do/app.yaml` is a checked-in reference spec for the above. It carries no
secrets — see [Secrets](#secrets).

The `web` component is the one most likely to need attention on the first
deploy: it builds with App Platform's Node buildpack rather than a
Dockerfile, and buildpacks and pnpm workspaces don't always agree about
which package manager version to use or where the workspace root is. If it
fails there, the fallback is to give `apps/web` its own Dockerfile modelled
on `apps/api/Dockerfile` — the same `turbo prune --docker` pattern, with
`next build`/`next start` in place of the Nest build.

### Why web and api share one domain

App Platform routes by **path** within an app, not by subdomain, so `web`
and `api` sit on one domain split as `/` and `/api`. The `/api` prefix is
stripped before the request reaches the container, so Nest's own routes
(`/documents`, `/health`, `/webhooks/stripe`) match unchanged.

The useful side effect is that the browser and the api are now the same
origin, so CORS stops being a live failure mode. `FRONTEND_ORIGIN` still
matters — it drives Clerk's authorized-party check and Stripe's return URLs
— but a wrong value no longer breaks every request.

If you'd rather have a real `api.trydocchat.com`, deploy **two apps**
instead (one for `web`, one for `api` + `worker`), give each its own domain,
and set `NEXT_PUBLIC_API_URL` to the api's origin with no path prefix.
Everything below applies unchanged except the routing.

## One-time setup

1. **DigitalOcean**: create an account and a project to hold these
   resources. Install `doctl` if you want to drive things from the CLI.
2. **Managed Postgres**: create a cluster, then — before anything else —
   confirm the extension exists:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ```
   Retrieval is the entire product, so if pgvector isn't available on the
   Postgres version you picked, that's a blocker worth hitting in the first
   five minutes rather than mid-deploy. (The first migration runs this
   itself; you're only checking it *can* run.) Copy the connection string
   into `DATABASE_URL`.
3. **Managed Redis / Valkey**: create it and copy the connection string into
   `REDIS_URL`. Check that `maxmemory-policy` is — or can be set to —
   `noeviction`. BullMQ requires it; under an eviction policy the cluster
   silently drops queue keys under memory pressure, which surfaces as
   documents stuck in `processing` rather than as an error.
4. **Spaces**: create a bucket and an access key pair, then set
   `S3_ENDPOINT` (the regional endpoint, without the bucket in it, e.g.
   `https://nyc3.digitaloceanspaces.com`), `S3_REGION`, `S3_ACCESS_KEY_ID`,
   `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`. **Add a CORS rule** allowing `PUT`
   from your production origin — the browser uploads straight to the bucket,
   so without it uploads fail with a CORS error that never reaches your
   server logs. Leave `S3_FORCE_PATH_STYLE` unset in production; Spaces uses
   virtual-host addressing (it's only needed for local MinIO).
5. **Clerk**: create the **production** instance — it's separate from the
   development one and has different keys, and it requires DNS records on
   your domain, so it can't be done before the domain exists.
6. **OpenAI**: create the key, and set a **hard monthly spend limit** on the
   account before it reaches production. This is the one line item that can
   run away from you: a single abusive account uploading large PDFs bills
   you at OpenAI rates while paying you nothing.
7. **Stripe**: create production keys, a **live-mode** Product and Price, and
   a **new** webhook endpoint pointed at
   `https://<your-domain>/api/webhooks/stripe`. Live-mode price IDs and
   signing secrets are different objects from their test-mode equivalents —
   re-copy both from the live dashboard. Subscribe the endpoint to exactly
   the five events the controller handles:
   ```
   checkout.session.completed
   customer.subscription.updated
   customer.subscription.deleted
   invoice.paid
   invoice.payment_failed
   ```
   Then enable and configure the **customer portal** in live mode —
   `/billing/portal-session` depends on it and it's configured per mode.
8. **Sentry**: create two projects (one Node.js, one Next.js), copy each DSN.
   The Node DSN goes to *both* the api and the worker — they tag their events
   `service=api` / `service=worker`, so one project serves both. Without a
   DSN on the worker, a failed ingestion is reported nowhere: the document
   just sits at `failed` with its `errorMessage` column set.

   `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT` are only needed if you
   want `apps/web`'s build to upload sourcemaps — generate an auth token
   under Sentry's Settings → Auth Tokens with the `project:releases` scope.

## Secrets

**Set `FRONTEND_ORIGIN` on the api, and set it to your real site origin.**
It is the one production variable that fails *silently*: unlike
`DATABASE_URL`/`REDIS_URL`, it has a default (`http://localhost:3000`), so
the api boots fine and `/health` returns `{"status":"ok"}` with it wrong.
It drives Clerk's authorized-party check (`clerk-auth.guard.ts`) and
Stripe's checkout and portal return URLs (`billing.service.ts`) — the latter
sending customers to `localhost` *after* they have paid — plus CORS
(`main.ts`), which the shared-domain routing above makes moot but which
matters immediately if you split into two apps.

Give it the scheme and no trailing slash: `https://example.com`.

Set the rest as **encrypted** environment variables on the right components
in the App Platform console. Scope them per component rather than app-wide —
the worker has no business holding your Stripe keys:

| Secret | web | api | worker |
|---|:--:|:--:|:--:|
| `DATABASE_URL` | | ● | ● |
| `REDIS_URL` | | ● | ● |
| `FRONTEND_ORIGIN` | | ● | |
| `CLERK_SECRET_KEY` | ● | ● | |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | ● | | |
| `OPENAI_API_KEY` | | ● | ● |
| `STRIPE_SECRET_KEY` | | ● | |
| `STRIPE_WEBHOOK_SECRET` | | ● | |
| `STRIPE_PRICE_ID_PRO` | | ● | |
| `S3_ENDPOINT` / `S3_REGION` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` / `S3_BUCKET` | | ● | ● |
| `SENTRY_DSN` | ● | ● | ● |
| `NEXT_PUBLIC_SENTRY_DSN` | ● | | |

`NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SITE_URL` are non-secret and already
in `.do/app.yaml`, derived from the app's own URL. `NEXT_PUBLIC_SITE_URL`
must end up as the real production domain — it drives canonical links, OG
images and `sitemap.xml`, so if it's wrong search engines index the wrong
host. Sourcemap upload additionally needs `SENTRY_ORG`, `SENTRY_PROJECT` and
`SENTRY_AUTH_TOKEN` on `web` at build time.

## First deploy

1. Create the app — from the console pointed at this repo, or
   `doctl apps create --spec .do/app.yaml`. Confirm the instance size slugs
   in that spec still exist (`doctl apps tier instance-size list`).
2. Set the secrets above, then let it build. App Platform deploys on push to
   `main` from then on (`deploy_on_push`), so there is no separate CD
   workflow in this repo.
3. Migrate:
   ```bash
   pnpm db:migrate
   ```
   Run it with `DATABASE_URL` pointing at the managed cluster. If the
   cluster's trusted sources are restricted to the app — they should be —
   add your own IP temporarily.
4. **Seed only after the live Stripe Price exists**, with its ID in the
   environment:
   ```bash
   STRIPE_PRICE_ID_PRO=price_live_xxx pnpm db:seed
   ```
   The seed writes that value into the Pro plan row. Seed without it and
   `stripePriceId` is `null`, so every upgrade fails — while the api boots
   normally and `/health` stays green, because all the Stripe vars are
   optional in the env schema. Nothing surfaces it until a real customer
   clicks Upgrade.
5. Attach the domain and verify. `https://<domain>/api/health` should return
   `{"status":"ok"}`. Then sign up as a real user on the real domain, upload
   a document, watch it leave `processing`, and ask it a question.

## Staging environment

Keep staging and production on separate infrastructure, not just separate
env var values on the same accounts:

- A separate database cluster (or at minimum a separate database on it).
- A separate Redis/Valkey instance.
- Clerk's development instance — a Clerk project has separate development
  and production instances by default.
- Stripe **test mode**, with its own webhook endpoint. Test mode has a
  different signing secret than live mode even within one account.
- A separate Space, e.g. `chatwithdoc-documents-staging`, with its own CORS
  rule for the staging origin.
- A second App Platform app from the same repo on a different branch.
- `FRONTEND_ORIGIN` set to the *staging* origin. It is per environment.
- A separate Sentry project, or the same one with an `environment` tag —
  separate projects keep staging noise out of production alerting.

## Troubleshooting a bad deploy

- **`/api/health` doesn't respond**: check the api component's runtime logs.
  A missing or invalid `DATABASE_URL` or `REDIS_URL` is the usual cause —
  those two are the only variables validated as required at boot, and the
  api exits before binding its HTTP server if either is bad.
- **`/api/health` 404s but the app is up**: the route prefix isn't being
  stripped. Check `preserve_path_prefix` is false on the api's `/api` route.
- **Documents stay stuck in `uploaded`/`processing`**: that's the worker, not
  the api — check its runtime logs. It either isn't running, can't reach
  Redis or the Space, or the queue keys are being evicted (see the
  `noeviction` note above). With `SENTRY_DSN` set on the worker, exhausted
  retries also file an error tagged `service=worker`.
- **`POST /api/documents` 500s with a storage config error**: one of the five
  `S3_*` secrets is missing on the api — the message names which. If the URL
  is issued but the browser's `PUT` fails, that's the bucket's CORS rule, not
  the api.
- **Sign-in never sticks, or paying customers land on `localhost` after
  checkout**: `FRONTEND_ORIGIN` is unset or wrong on the api. Nothing logs an
  error for this; the api considers itself healthy throughout.
- **Stripe webhooks failing signature verification**: `STRIPE_WEBHOOK_SECRET`
  doesn't match the endpoint Stripe is actually sending to — each endpoint
  (test mode, live mode, any Stripe CLI forwarding) has its own secret. The
  endpoint's delivery log in the Stripe dashboard shows the failure directly.
