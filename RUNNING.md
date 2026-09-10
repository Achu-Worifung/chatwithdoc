# Running ChatWithDoc locally (Windows / PowerShell)

Step-by-step local setup, written from an actual first-run on Windows —
including the gotchas that came up along the way (see Troubleshooting at the
bottom for the exact fixes).

## 1. Prerequisites

- **Node.js 22.13+** — required by `pdfjs-dist` (the PDF ingestion library),
  not just a suggestion. Check with:
  ```powershell
  node -v
  ```
- **pnpm**, via corepack (ships with Node — do NOT `npm install -g pnpm` or
  use random `npx get-pnpm`-style installers, they can grab the wrong
  version and land outside PATH):
  ```powershell
  # Run this one line from an elevated (Run as Administrator) PowerShell —
  # it needs to write into C:\Program Files\nodejs.
  corepack enable

  # Back in a normal PowerShell:
  corepack prepare pnpm@10.33.0 --activate
  pnpm --version   # should print 10.33.0
  ```
- **Docker Desktop** (for local Postgres + Redis) — or your own local
  Postgres 16 with the `pgvector` extension and Redis 7, see step 4.

## 2. Clone and install

```powershell
git clone <repo-url> chatwithdoc
cd chatwithdoc
pnpm install
```

## 3. Environment files

Two separate `.env` files are needed — this trips people up, so don't skip
the second one:

```powershell
copy .env.example .env
copy packages\db\.env.example packages\db\.env
```

Why two: the running apps (`api`/`worker`) load the root `.env` via
`dotenv` at startup, but the Prisma CLI (`migrate`/`generate`/`studio`)
only ever reads a `.env` file sitting next to `prisma/schema.prisma` — it
never looks at the repo root. Both files need the same `DATABASE_URL`.

The defaults in both files already match the `docker-compose.yml` in step 4
(`chatwithdoc`/`chatwithdoc`/`chatwithdoc` on `localhost:5432`), so for a
default Docker setup you don't need to edit anything yet.

## 4. Postgres + Redis + object storage

```powershell
docker compose up -d
docker ps   # chatwithdoc-postgres-1, -redis-1 and -minio-1 should all be Up
```

MinIO is the local stand-in for DigitalOcean Spaces; uploads need it, and
`.env.example`'s `S3_*` defaults already point at it. Its console is on
<http://localhost:9001> if you want to look at what got uploaded.

**If you already have a native PostgreSQL install on Windows** (the
official installer runs it as an auto-start Windows service, commonly
`postgresql-x64-17` or similar), it's very likely already bound to port
5432 — Docker's `5432:5432` mapping will then silently connect you to your
native Postgres instead of the container, which doesn't have the
`chatwithdoc` user and fails with a P1000 auth error. Check for this
up front:

```powershell
Get-Service | Where-Object { $_.Name -like "*postgres*" }
```

If something's running, either stop it (`Stop-Service <name>`, if you don't
need it) or move Docker's Postgres to a different host port. Doing the
latter is **three edits that must agree** — miss one and you get a P1000
auth error (missed `packages\db\.env`) or `API: unreachable` in the web UI
(missed the root `.env`):

1. `docker-compose.yml` → postgres service `ports:` to `"5433:5432"`
2. root `.env` → `DATABASE_URL=...@localhost:5433/chatwithdoc`
3. `packages\db\.env` → the **same** `DATABASE_URL` (Prisma CLI + the
   generated client both read this file, not the root `.env`)

Then `docker compose up -d` again. All three must name the same port; a
fresh clone ships all three on `5432`.

## 5. Build the shared packages

The three apps import from `packages/*` (`@chatwithdoc/db`, `@chatwithdoc/shared-types`,
`@chatwithdoc/storage`) via their built `dist/` output, and `@chatwithdoc/db`
additionally needs its generated Prisma client. `pnpm dev` (step 7) runs the
Turborepo `dev` task, which does **not** build these first — so build them once
by hand now:

```powershell
pnpm --filter @chatwithdoc/shared-types --filter @chatwithdoc/storage --filter @chatwithdoc/db build
```

(`@chatwithdoc/db`'s build script runs `prisma generate` for you, so a separate
`pnpm db:generate` isn't needed here.) Skipping this makes `pnpm dev` fail with
`Cannot find module '@chatwithdoc/db'` and the API never comes up — see
Troubleshooting.

## 6. Migrate + seed the database

```powershell
pnpm db:migrate     # applies packages/db/prisma/migrations/
pnpm db:seed        # seeds the Free/Pro Plan rows billing depends on
```

## 7. Run the apps

```powershell
pnpm dev
```

This runs all three apps concurrently via Turborepo:

| App           | URL                      | Notes                                  |
|---------------|---------------------------|-----------------------------------------|
| `apps/web`    | http://localhost:3000     | Next.js frontend                        |
| `apps/api`    | http://localhost:4000     | NestJS API — check `/health`            |
| `apps/worker` | (no HTTP port)            | BullMQ background ingestion worker      |

Confirm the API is up:
```powershell
curl http://localhost:4000/health
# {"status":"ok"}
```

## 8. What works out of the box vs. what needs real API keys

`apps/api` boots fine with only `DATABASE_URL`/`REDIS_URL` set — the vars
below are validated lazily, only when that specific feature is actually
used, so you can browse the public pages and confirm things are wired up
before creating any third-party accounts:

| Feature                          | Needs                                                              |
|-----------------------------------|---------------------------------------------------------------------|
| Sign up / sign in                 | `CLERK_SECRET_KEY` + `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (real Clerk project — the placeholders in `.env.example` let pages *load* but no real auth works) |
| Document upload/ingestion         | The `S3_*` vars (run `docker compose up minio` for a fully local stand-in — `.env.example` already points at it, `S3_FORCE_PATH_STYLE=1` included) |
| Chat answers + embeddings + PDF vision captioning | `OPENAI_API_KEY` |
| Upgrading to Pro / billing portal | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_PRO` |
| Error tracking                    | `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` (optional, skipped entirely if unset) |

Get a free Clerk project at https://clerk.com and an OpenAI API key at
https://platform.openai.com/api-keys — those two are the minimum to get an
actual "upload a doc, ask it a question" flow working end to end locally.
See `.env.example` for exactly which var goes where, and `DEPLOY.md` if
you're setting this up for a real deployment instead of local dev.

## Troubleshooting

**`corepack enable` → `EPERM: operation not permitted, open 'C:\Program Files\nodejs\yarn'`**
Needs admin rights to write shims into the Node install directory. Re-run
`corepack enable` from an elevated PowerShell (Run as Administrator) — just
that one command, nothing else needs elevation.

**`pnpm db:migrate` → `Error: Environment variable not found: DATABASE_URL`**
You copied the root `.env.example` but not `packages/db/.env.example` — see
step 3. The Prisma CLI doesn't read the repo-root `.env`.

**`pnpm db:migrate` → `P1000: Authentication failed against database server`**
Almost always port 5432 already being used by something other than the
Docker container — see step 4's native-Postgres note. Rule it out with:
```powershell
docker exec -it chatwithdoc-postgres-1 psql -U chatwithdoc -d chatwithdoc -c "SELECT 1;"
```
If that succeeds, the container's credentials are fine and it's a port
collision, not a Docker/compose problem. If you remapped the container to
`5433`, this specific error usually means `packages\db\.env` still says
`5432` (it's a separate file from the root `.env` — all three edits in
step 4 have to agree).

**`pnpm dev` → API not listening on :4000 / web UI shows `API: unreachable`**
`apps/api` crashed on startup — scroll up in the `pnpm dev` output for the
real error. Two common ones:
- `Cannot find module '@chatwithdoc/db'` (or `@chatwithdoc/shared-types`,
  `@chatwithdoc/storage`), tens of TS errors, then `nest` never starts the
  server — the shared packages aren't built. Run step 5.
- `PrismaClientInitializationError` / `P1000` from `PrismaService.onModuleInit`
  — the API can't reach Postgres. Same root cause as the `db:migrate` P1000
  above (wrong port in a `.env`, or the container isn't up); the API reads
  the **root** `.env`'s `DATABASE_URL`, and the generated Prisma client also
  picks up `packages\db\.env`, so both must point at the right port.

Verify the fix without the browser:
```powershell
curl http://localhost:4000/health   # {"status":"ok"}
```

**Documents stay stuck in `uploaded`/`processing` forever**
`apps/worker` isn't running (check the `pnpm dev` output for a worker
crash) or can't reach Redis/object storage.

**`next build`/`next dev` errors about a missing/invalid Clerk key**
`@clerk/nextjs` validates the publishable key's *format* even with the
placeholder from `.env.example` — if you've edited `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
to something malformed, put back a real key from a Clerk project or the
original placeholder.
