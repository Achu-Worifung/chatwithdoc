# Multi-stage build following Turborepo's documented pnpm+Docker pattern
# (turbo prune --docker). Not locally build-tested — this sandbox has no
# Docker daemon — so this is hand-reviewed against the actual nest-cli.json/
# tsconfig.json output paths and turbo.json task graph rather than verified
# with a real `docker build`. See DEPLOY.md for the first real build/deploy.

FROM node:22-alpine AS base

# 1. Prune the monorepo down to just what @chatwithdoc/api needs to build —
#    its own source plus the workspace packages it depends on
#    (@chatwithdoc/db, @chatwithdoc/shared-types, @chatwithdoc/storage).
FROM base AS pruner
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN npm install -g turbo@^2.3.0
COPY . .
RUN turbo prune @chatwithdoc/api --docker

# 2. Install the pruned workspace's dependencies, then build.
FROM base AS installer
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
RUN corepack enable
# Installed first, from just the pruned package.json files, so this layer
# only invalidates when dependencies change, not on every source edit.
COPY --from=pruner /app/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=pruner /app/out/full/ .
# turbo prune only copies workspace-package files, not root-level configs
# that individual packages' tsconfig.json `extends` by relative path (not a
# package dependency turbo's graph tracks) — copy it explicitly or every
# package's tsc build fails with TS5083 "Cannot read file
# tsconfig.base.json". Confirmed by an actual dry run of this build outside
# Docker (see PLAN.md's Phase 4 notes) since there's no Docker daemon here
# to catch this with a real `docker build`.
COPY tsconfig.base.json .
# prisma generate (part of @chatwithdoc/db's build script, which
# @chatwithdoc/api's build depends on per turbo.json) reads schema.prisma's
# datasource block but doesn't need a reachable DATABASE_URL — only a
# syntactically present one.
ENV DATABASE_URL="postgresql://user:password@localhost:5432/chatwithdoc"
RUN pnpm turbo run build --filter=@chatwithdoc/api...

# 3. Slim runtime image — the whole installer stage, not a further-pruned
#    copy: pnpm's workspace node_modules are symlink-heavy, and correctness
#    here matters more than shaving image size given this can't be
#    build-tested in this sandbox.
FROM base AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 chatwithdoc
USER chatwithdoc
COPY --from=installer --chown=chatwithdoc:nodejs /app .

EXPOSE 4000
CMD ["node", "apps/api/dist/main.js"]
