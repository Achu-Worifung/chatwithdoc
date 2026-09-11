# chatwithdoc

Upload a document, ask questions about it, get streamed answers grounded in
the document's own text with inline citations back to the source page.
Subscription billing (Free / Pro tiers) gates usage; everything runs as
three independently-deployable services in a single monorepo.

See [`PLAN.md`](./PLAN.md) for the full architecture writeup (data model,
RAG pipeline design, billing/entitlement model, security notes),
[`RUNNING.md`](./RUNNING.md) for a step-by-step local setup walkthrough
(Windows/PowerShell, with a troubleshooting section for the gotchas that
actually come up on a fresh machine), and [`DEPLOY.md`](./DEPLOY.md) for
taking this to a real staging/production environment.

## Stack

- **apps/web** — Next.js (App Router), Clerk auth, pure client of the API (no direct DB/queue access)
- **apps/api** — NestJS REST API: auth, document/conversation CRUD, RAG chat streaming (SSE), Stripe billing, rate limiting
- **apps/worker** — standalone BullMQ consumer: download → extract → chunk → embed → store, for every uploaded document
- **packages/db** — Prisma schema + client (Postgres + pgvector), shared by api and worker
- **packages/shared-types** — DTOs and constants shared across all three apps
- **packages/storage** — S3-compatible object storage client + blob-key convention, shared by api and worker

## Prerequisites

- Node.js 22.13+ ([pdfjs-dist](https://www.npmjs.com/package/pdfjs-dist) requires stable `require(esm)`, only available from 22.13 onward — see `apps/worker/package.json`'s `engines`), [pnpm](https://pnpm.io) 10 (`corepack enable` picks up the pinned version from `package.json`)
- Postgres 16 with the [pgvector](https://github.com/pgvector/pgvector) extension, Redis 7, and an S3-compatible bucket for uploads — all three are in `docker-compose.yml` (Postgres, Redis, MinIO), or run your own natively (this repo's own dev sandbox has no Docker daemon, so every phase of this build was verified against natively-installed Postgres/Redis instead)

## Local setup

```bash
cp .env.example .env
# The Prisma CLI (migrate/generate/studio) only reads a .env file sitting
# next to prisma/schema.prisma — the repo-root .env above is for the running
# apps (api/worker read it via dotenv at startup), not for Prisma's own CLI.
cp packages/db/.env.example packages/db/.env
pnpm install

# Postgres + Redis + MinIO — pick one:
docker compose up -d                      # if you have Docker
# ...or start your own local Postgres 16 (with pgvector), Redis 7 and any
# S3-compatible store, then update DATABASE_URL/REDIS_URL/S3_* in .env AND
# DATABASE_URL in packages/db/.env to match

pnpm db:migrate     # applies packages/db/prisma/migrations/
pnpm db:seed        # seeds the Free/Pro Plan rows billing depends on

pnpm dev            # runs web (:3000), api (:4000), and worker together
```

At this point `apps/web` and `apps/api` are up, `apps/worker` is
connected to Redis waiting for jobs, and `GET http://localhost:4000/health`
returns `{"status":"ok"}`. Every third-party integration below is
optional at this stage — the whole stack boots and builds cleanly with
none of them configured; each one just fails clearly, at the point it's
actually used, until you add its keys.

## Adding real third-party accounts

`.env.example` documents every variable inline; the summary:

| Service | Vars | What breaks without it |
|---|---|---|
| [Clerk](https://clerk.com) (auth) | `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Sign-in redirects work, but no real session is ever created — every protected API route returns 401 |
| [OpenAI](https://platform.openai.com) | `OPENAI_API_KEY` | Document ingestion fails at the embedding step; chat requests 500 |
| S3-compatible storage ([Spaces](https://www.digitalocean.com/products/spaces), S3, MinIO) | `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET` | `POST /documents` 500s (can't issue an upload URL) |
| [Stripe](https://stripe.com) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_PRO`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Everyone stays on the Free plan; `POST /billing/subscribe` 500s |
| [Sentry](https://sentry.io) | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | No error tracking — apps behave identically otherwise |

Each service's client is constructed lazily and only throws when a request
actually needs it — nothing above prevents `pnpm dev`/`pnpm build` from
working.

## Commands

Run from the repo root (fans out to every package via Turborepo):

```bash
pnpm dev              # start web + api + worker
pnpm build             # build all apps/packages
pnpm lint              # eslint, all packages
pnpm typecheck          # tsc --noEmit, all packages
```

Database (forwards to `packages/db`):

```bash
pnpm db:migrate         # prisma migrate deploy — applies pending migrations, safe to
                         # run repeatedly and non-interactively (see note below)
pnpm db:seed             # prisma db seed
pnpm db:studio           # prisma studio
```

`db:migrate` deliberately runs `prisma migrate deploy`, not `migrate dev`.
A few migrations in this repo do things Prisma's schema language can't
express (the pgvector HNSW index, `document_chunks`'s row-level security
policy) via hand-written raw SQL — `migrate dev`'s drift-detection sees
those as unrepresented changes and tries to interactively prompt for a new
migration name every time it runs, which hangs in any non-interactive
shell (CI, this setup flow, a fresh clone). `migrate deploy` just applies
whatever's pending, no diffing, no prompts. If you're adding a *new*
migration, use `pnpm --filter @chatwithdoc/db db:migrate:create` (`prisma
migrate dev --create-only`) to generate the file without auto-applying it,
then hand-edit it before running `db:migrate`.

Ingestion load test (see `apps/worker/scripts/load-test-ingestion.ts`):

```bash
pnpm load-test -- --count 20 --concurrency 5           # needs a real OPENAI_API_KEY
pnpm load-test -- --count 20 --concurrency 5 --mock    # no key needed — mocked embeddings
```

## Deploying

Deploys to **DigitalOcean App Platform** as one app with three components
(web, api, worker), backed by managed Postgres, managed Redis/Valkey, and a
Space. Dockerfiles (`apps/api/Dockerfile`, `apps/worker/Dockerfile`) and a
reference app spec (`.do/app.yaml`) are in this repo; App Platform deploys
on push to `main`, so there's no separate CD workflow. See
[`DEPLOY.md`](./DEPLOY.md) for the actual runbook — accounts needed, secrets
to set, first-deploy steps, staging environment setup.
