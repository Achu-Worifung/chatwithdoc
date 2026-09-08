# Same pattern as apps/api/Dockerfile — see its comments for the rationale.
# Not locally build-tested (no Docker daemon in this sandbox); hand-reviewed
# against the actual tsconfig.json output path and turbo.json task graph.
#
# One dependency worth flagging for a real `docker build` to double-check:
# @napi-rs/canvas (used by src/ingestion/extractors/pdf.ts to render PDF
# pages for vision captioning). It ships prebuilt native binaries per
# platform, including a linux-musl variant for Alpine — and `ldd` on the
# linux-x64-gnu build in this sandbox shows it only links libc/libgcc/libm/
# libpthread (Skia is statically linked in), so it very likely needs no
# extra `apk add` packages here. Still genuinely unverified on musl/Alpine
# specifically without a real build — if the worker fails to boot with a
# native-module error, this is the first thing to check.

FROM node:22-alpine AS base

FROM base AS pruner
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN npm install -g turbo@^2.3.0
COPY . .
RUN turbo prune @chatwithdoc/worker --docker

FROM base AS installer
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
RUN corepack enable
COPY --from=pruner /app/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=pruner /app/out/full/ .
# See apps/api/Dockerfile's matching comment — turbo prune doesn't copy
# root-level configs reached only via tsconfig `extends`, not its package
# dependency graph.
COPY tsconfig.base.json .
ENV DATABASE_URL="postgresql://user:password@localhost:5432/chatwithdoc"
RUN pnpm turbo run build --filter=@chatwithdoc/worker...

FROM base AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 chatwithdoc
USER chatwithdoc
COPY --from=installer --chown=chatwithdoc:nodejs /app .

# No EXPOSE — this is a background BullMQ consumer, not an HTTP service
# (see fly.worker.toml, which has no [http_service] block either).
CMD ["node", "apps/worker/dist/index.js"]
