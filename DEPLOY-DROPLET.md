# Deploying chatwithdoc — single droplet

This is the **live** deploy path (cheaper than `DEPLOY.md`'s App Platform +
managed services plan: ~$17/mo vs ~$50/mo). `DEPLOY.md` is kept for
reference and for switching back later — its App Platform/`.do/app.yaml`
steps are not what's running. Its third-party setup steps (Clerk, OpenAI,
Stripe, Sentry — everything except managed Postgres/Redis) still apply
verbatim; this file only replaces the infra.

## Architecture

One droplet (2GB RAM, `s-1vcpu-2gb`, ~$12/mo), running `docker-compose.prod.yml`:
Postgres+pgvector, Redis, the api, the worker, the web app, and Caddy as a
reverse proxy that gets HTTPS automatically from Let's Encrypt. Object
storage stays on **DO Spaces** ($5/mo) rather than self-hosted MinIO — it
needs to be a real public HTTPS endpoint (the browser uploads straight to
it via a presigned URL), and self-hosting that adds a second exposed
subdomain, MinIO's own CORS setup, and no backups for uploaded documents.

Caddy routes by path on one domain, same split as the App Platform plan:
`/api/*` (prefix stripped) → the api container, everything else → web.

## One-time setup

Do **DEPLOY.md steps 4 (Spaces), 5 (Clerk), 6 (OpenAI), 7 (Stripe), 8
(Sentry)** first — unchanged. Skip its steps 2–3 (managed Postgres/Redis);
this stack runs its own.

Then:

1. **Droplet**: create it from the DO "Docker on Ubuntu" marketplace image
   so Docker is preinstalled — nothing to set up by hand.
2. **DNS**: point `trydocchat.com` and `www.trydocchat.com` A records at the
   droplet's IP. Caddy won't get a certificate until these resolve.
3. **Firewall**: only 22 (SSH), 80, 443 need to be open. Postgres/Redis have
   no host ports in `docker-compose.prod.yml` — they're only reachable from
   other containers on the compose network.

## First deploy

```bash
# On the droplet, as root or a user in the docker group:
git clone https://github.com/Achu-Worifung/chatwithdoc.git
cd chatwithdoc
cp .env.production.example .env.production
nano .env.production   # fill in real secrets — never paste them into git or chat

docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

Then, same ordering as `DEPLOY.md`:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production \
  run --rm api pnpm --filter @chatwithdoc/db db:migrate
```

**Seed only after the live Stripe Price exists**, with its ID already in
`.env.production` (`STRIPE_PRICE_ID_PRO`) — seeding without it leaves every
upgrade broken with no error at boot, see `DEPLOY.md`'s note on this:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production \
  run --rm api pnpm --filter @chatwithdoc/db db:seed
```

Verify: `https://trydocchat.com/api/health` → `{"status":"ok"}`. Then sign
up as a real user, upload a document, watch it leave `processing`, ask it a
question.

## Redeploying after a change

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

This rebuilds only images whose inputs changed. There's no
`deploy_on_push` here (that was an App Platform feature) — redeploying is a
manual `git pull` + rebuild, or wire a simple webhook/cron later if that
becomes annoying.

## Backups

Nothing here is managed by DigitalOcean — `scripts/backup-db.sh` covers it:
`pg_dump` via `docker exec` (no extra tooling on the host), gzipped, uploaded
to the same Spaces bucket under a `backups/` prefix, local copies pruned
after 7 days (remote ones are left to accumulate — cheap for SQL dumps; add
a Spaces lifecycle rule later if that ever needs capping).

Installed as a nightly cron job on the droplet:

```bash
chmod +x /root/chatwithdoc/scripts/backup-db.sh
(crontab -l 2>/dev/null; echo "0 3 * * * /root/chatwithdoc/scripts/backup-db.sh >> /var/log/chatwithdoc-backup.log 2>&1") | crontab -
```

Restore: `gunzip -c chatwithdoc-<stamp>.sql.gz | docker exec -i chatwithdoc-postgres-1 psql -U chatwithdoc chatwithdoc` (pull the file from Spaces first if it's not on the droplet locally).

## Troubleshooting

- **Caddy never gets a certificate**: DNS doesn't resolve to the droplet
  yet, or 80/443 are firewalled. Check `docker compose logs caddy`.
- **`/api/health` doesn't respond**: `docker compose logs api` — almost
  always a bad `DATABASE_URL`/`REDIS_URL` (should be `postgres:5432` /
  `redis:6379`, the compose service names, not `localhost`).
- **Documents stuck in `processing`**: `docker compose logs worker`.
- **Sign-in never sticks / Stripe sends users to `localhost`**:
  `FRONTEND_ORIGIN` in `.env.production` is wrong — see `DEPLOY.md`'s note,
  it fails silently.
- **`docker compose build` OOMs or hangs on the droplet**: 2GB is tight for
  building three Node images back to back. Build one service at a time
  (`docker compose build api`, then `worker`, then `web`) or add swap:
  `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`.
