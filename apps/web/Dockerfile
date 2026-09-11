# Same turbo prune --docker pattern as apps/api/Dockerfile and
# apps/worker/Dockerfile — see those files' comments for why each step is
# there (tsconfig.base.json copy, full installer stage instead of a
# further-pruned copy). Not build-tested against a Docker daemon.

FROM node:22-alpine AS base

FROM base AS pruner
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN npm install -g turbo@^2.3.0
COPY . .
RUN turbo prune @chatwithdoc/web --docker

FROM base AS installer
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
RUN corepack enable
COPY --from=pruner /app/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=pruner /app/out/full/ .
COPY tsconfig.base.json .
# Next.js inlines NEXT_PUBLIC_* vars into the browser bundle at build time —
# unlike the api/worker, setting these only at container run time has no
# effect. Pass them with --build-arg at `docker build` / `docker compose build`.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
ENV NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=$NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
RUN pnpm turbo run build --filter=@chatwithdoc/web...

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
# corepack enable in the installer stage only sets up shims there — this is
# a fresh stage (just `/app` copied over), so `pnpm` isn't on PATH without
# doing it again here. `prepare --activate` (not just `enable`) fetches and
# caches the actual pnpm binary at build time — otherwise corepack downloads
# it from the registry on every container start, a runtime network
# dependency this image shouldn't have.
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 chatwithdoc
USER chatwithdoc
COPY --from=installer --chown=chatwithdoc:nodejs /app .

EXPOSE 3000
CMD ["pnpm", "--filter", "@chatwithdoc/web", "start"]
