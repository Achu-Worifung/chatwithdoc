# ChatWithDoc — Full-Stack Architecture & Implementation Plan

## Context

The user wants to build "chatwithdoc" — a SaaS product that lets users upload documents and chat with them using AI — and asked for a detailed end-to-end plan covering payments, AI integration, authentication, and databases before any implementation begins.

The `chatwithdoc` repository is currently a blank slate: one commit, a placeholder `README.md`, no code, no config. This is a from-scratch greenfield design — there is no existing architecture to work around, so every layer (frontend, backend, database, auth, billing, AI/RAG pipeline, infra) needs to be chosen and specified here.

Confirmed decisions from the user:
- **AI provider**: OpenAI (GPT for chat, OpenAI embeddings for retrieval) — kept end-to-end after a review of RAG quality tradeoffs (see §2).
- **Architecture shape**: separate frontend and backend apps (not a monolithic Next.js full-stack app)
- **Billing model**: Stripe subscription tiers (Free / Pro / Team) with per-tier usage limits
- **Auth & DB**: user asked for a recommendation — see below

This document is the plan to hand to an implementation agent in phases; no code is written yet.

---

## 1. High-Level Architecture

```
                                   ┌─────────────────────┐
                                   │      Browser         │
                                   │  (Frontend SPA/SSR)  │
                                   └──────────┬────────────┘
                                              │ HTTPS (REST + SSE stream)
                                              │ Authorization: Bearer <JWT>
                                              ▼
                                   ┌─────────────────────┐
                     ┌────────────►│   Backend API         │◄────────────┐
                     │             │  (Node/NestJS)         │              │
                     │             └──────────┬────────────┘              │
                     │                        │                           │
        ┌────────────┴───────┐   ┌────────────┴───────────┐   ┌───────────┴──────────┐
        │  Auth provider      │   │  Postgres (Neon)        │   │  Stripe (billing)     │
        │  (Clerk) — issues   │   │  + pgvector extension    │   │  Checkout/Portal/     │
        │  JWTs, verified by  │   │  users, docs, chunks,    │   │  webhooks             │
        │  backend via JWKS   │   │  conversations, plans    │   └───────────────────────┘
        └─────────────────────┘   └───────────┬───────────────┘
                                              │
                       ┌──────────────────────┼───────────────────────┐
                       ▼                       ▼                       ▼
             ┌──────────────────┐   ┌──────────────────┐   ┌──────────────────────┐
             │  Object storage   │   │  Redis (queue +   │   │  OpenAI API           │
             │  Azure Blob        │   │  cache, BullMQ)    │   │  (chat + embeddings)  │
             │  (raw doc files)  │   └────────┬───────────┘   └───────────────────────┘
             └──────────────────┘             │
                                               ▼
                                    ┌──────────────────────┐
                                    │  Ingestion Worker(s)  │
                                    │  parse → chunk →      │
                                    │  embed → upsert        │
                                    └──────────────────────┘
```

- Frontend and backend are fully decoupled — the frontend never talks to Postgres/Azure Blob Storage/OpenAI directly; it only calls the backend REST API over HTTPS with a bearer JWT.
- The backend is the single trust boundary: validates JWTs, enforces tenant isolation, enforces usage/plan limits, and is the only thing talking to Postgres, Azure Blob Storage, Redis, OpenAI, and Stripe.
- Document upload is synchronous only for the file transfer (backend issues an Azure Blob SAS upload URL); parsing/chunking/embedding is asynchronous via a job queue so large files don't block HTTP requests.
- Chat requests are synchronous but streamed (Server-Sent Events) from backend → frontend, with the backend itself streaming from OpenAI → client for low latency.
- Stripe webhooks land on the backend and are the sole source of truth for plan/entitlement updates — never trust client-reported plan state.

---

## 2. Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | **Next.js (App Router), pure client of the backend API** | Great DX, RSC for fast marketing/pricing pages, deploys cleanly to a Node host. No Next.js API routes/server actions touch the DB directly — it's purely presentational + calls the backend, honoring the separate-frontend/backend requirement. |
| Backend | **Node.js + NestJS (TypeScript)** | Modular DI-based structure scales better than raw Express as auth/docs/chat/billing surface grows; easy to unit-test by mocking OpenAI/Stripe; same language as frontend, so types can be shared via a workspace package. |
| Database | **PostgreSQL** (Neon, serverless w/ branching) | Relational integrity where correctness matters most (billing, usage), mature tooling, and doubles as the vector store. |
| ORM | **Prisma** | Best migration ergonomics for a small team, type-safe client matching the TS backend. |
| Vector store | **pgvector on the same Postgres instance** (not a separate vector DB) | Keeps chunk metadata (doc_id, user_id, page) and embeddings in one row — tenant filtering is a single SQL query, and deleting a document deletes its vectors in the same transaction. Fast enough via HNSW/IVFFlat indexing at SaaS-MVP scale. Revisit a dedicated store (Qdrant/Pinecone) only if vector volume/QPS outgrows it later — the retrieval logic is isolated to one service so the swap is contained. |
| Object storage | **Azure Blob Storage** | Standard for raw file storage; SAS (Shared Access Signature) URLs let the browser upload directly to a block blob, bypassing the backend for large file bytes — same role a pre-signed S3 URL plays, via `@azure/storage-blob`'s `generateSasUrl`. (Originally planned as S3-compatible/Cloudflare R2; switched to Azure Blob Storage during Phase 1 implementation; switched back to S3-compatible — DigitalOcean Spaces — when the deployment target moved to DigitalOcean, since Spaces speaks S3, not Azure.) |
| Auth | **Clerk** | Issues short-lived JWTs (RS256) verifiable statelessly by any backend via Clerk's JWKS — works cleanly with a separate NestJS backend, unlike NextAuth/Auth.js which assumes a Next.js server runtime holding sessions. Ships prebuilt sign-in/sign-up/user-profile components (saves frontend build time) and has an "organizations" primitive that maps naturally onto a future Team tier. (Alternatives considered: Auth0 — pricier/heavier; Supabase Auth — ties auth conceptually to Supabase's Postgres.) |
| Job queue | **BullMQ + Redis** | Ingestion (download → parse → chunk → embed → upsert) needs retries/backoff and concurrency caps so bursts don't blow OpenAI rate limits. Workers run as a separate deployable process so ingestion load never starves chat latency. |
| AI provider | **OpenAI**, end-to-end | Chat: `gpt-4.1-mini`/`gpt-4o-mini` class by default, with an upgrade path to a larger model per plan tier. Embeddings: `text-embedding-3-small` (1536 dims). Single provider avoids embedding-space mismatches. **Note on RAG quality**: if grounding/hallucination issues resurface once this is live (a common complaint with GPT-class models on strict "answer only from context" tasks), the two highest-leverage fixes — in priority order — are (1) add a rerank step (e.g. Cohere Rerank or a cross-encoder) over the top-K pgvector results before they hit the prompt, since bad answers are very often a retrieval-precision problem rather than a generation-model problem, and (2) swap just the generation step to Claude (Anthropic), which tends to follow strict grounding instructions more reliably, while keeping OpenAI for embeddings. The retrieval/generation split in `chat.service.ts` (see §8) is deliberately isolated so either change can be made later without touching the rest of the pipeline. |
| Payments | **Stripe** — Checkout + Billing Portal + Webhooks | Standard, minimal custom UI, handles proration/cancellation/dunning out of the box. |
| Hosting | All on **DigitalOcean**: web + API + worker as three components of one App Platform app, managed Postgres, managed Redis/Valkey, Spaces for object storage. (Planned during Phase 4 as Vercel + Fly.io + Neon + Upstash + Azure Blob; consolidated onto one provider before launch — see `DEPLOY.md`.) | Minimal ops for a small team, one bill and one support relationship, still independently scalable per component. |
| Monorepo | **Turborepo**: `apps/web`, `apps/api`, `apps/worker`, `packages/db` (Prisma schema, shared by api+worker), `packages/shared-types`, `packages/storage` (Azure Blob client + blob-key convention, shared by api+worker) | One repo, independent deploys, no schema/type/storage-key duplication between API and worker. |

---

## 3. Core User Flows

### 3.1 Signup / Login
1. User hits the frontend → Clerk sign-up/sign-in component (email+password, Google/GitHub OAuth).
2. Clerk issues a session JWT, auto-refreshed by its frontend SDK.
3. Frontend attaches `Authorization: Bearer <token>` on every backend call.
4. Backend's `ClerkAuthGuard` verifies the JWT against Clerk's JWKS (cached) and extracts `clerkUserId`.
5. On first authenticated call, backend lazily upserts a row in the local `users` table keyed by `clerk_user_id`, defaulting to the Free plan — Clerk stays the identity source of truth; Postgres holds app-domain data that everything else (documents, conversations, subscriptions) foreign-keys against. A Clerk `user.created`/`user.deleted` webhook can keep this in sync proactively too.

### 3.2 Document Upload → Ingestion Pipeline
1. `POST /documents` (filename/mime/size) → backend checks plan limits (doc count, storage quota) → creates a `documents` row (`status = pending_upload`) → returns a presigned S3 PUT URL.
2. Frontend uploads the file directly to object storage with that URL (the `Content-Type` header must match the one signed into the URL).
3. `POST /documents/:id/confirm` → backend flips status to `uploaded`, enqueues a BullMQ `ingest-document` job.
4. Worker: download from object storage → extract text via a pluggable per-mime-type extractor registry (`apps/worker/src/ingestion/extractors/` — PDF via `pdfjs-dist` with `gpt-4o-mini` vision captioning for image-heavy/scanned pages, DOCX via `mammoth`, Markdown/plaintext passthrough, HTML via `cheerio`, CSV via `csv-parse`, PowerPoint via `jszip`) → chunk (~500–1000 tokens, overlap, page/slide metadata retained) → batch-embed via OpenAI → insert into `document_chunks` (text + vector + metadata) in a transaction → set `documents.status = ready` (or `failed` with retry/backoff via BullMQ).
5. Frontend polls `GET /documents/:id` (or SSE) to show "Processing…" → "Ready".

### 3.3 Chat (RAG)
1. `POST /conversations/:id/messages` with the question, scoped to one or more selected documents.
2. Backend: enforce message/month usage limit → embed the question → pgvector cosine-similarity search scoped to `user_id` + `document_id(s)`, top-K chunks → assemble prompt (system instructions + retrieved context + trimmed prior turns + question) → call OpenAI Chat Completions with `stream: true` → stream tokens to frontend via SSE.
3. On stream completion: persist user + assistant messages (with cited chunk IDs for a "Sources" UI), increment the usage counter atomically.

### 3.4 Chat History
- `conversations` belong to a user, link to one or more `documents` (many-to-many; MVP can start 1:1).
- `GET /conversations`, `GET /conversations/:id/messages` (paginated) drive the history UI. Conversation titles: simple truncation of the first question for MVP.

### 3.5 Subscription / Billing
1. Pricing page (public) renders tiers from `GET /plans` — limits live in the backend, not hardcoded in the frontend.
2. "Upgrade" → `POST /billing/subscribe` → backend creates the Stripe Subscription directly (`payment_behavior: default_incomplete`, customer tagged via `metadata.userId`) and writes the local `subscriptions` row itself → frontend confirms payment against a Payment Element it renders on its own `/checkout` page (no Stripe-hosted Checkout page).
3. Stripe webhook `POST /webhooks/stripe` (signature-verified, raw body, API version pinned to match the SDK) then syncs subsequent state:
   - `customer.subscription.updated` → sync incomplete→active, upgrade/downgrade/past_due.
   - `customer.subscription.deleted` → downgrade to Free.
   - `invoice.payment_failed` → mark `past_due`.
   - `invoice.paid` → also a natural point to reset the period's `usage_counters` row, since it aligns exactly to the user's billing cycle.
4. "Manage billing" → `POST /billing/portal-session` → Stripe Billing Portal (cancel/upgrade/payment method — no custom UI needed).
5. **Usage enforcement**: an `EntitlementsService`/guard runs before every gated action (upload, chat message): load the user's plan + current period's `usage_counters`, compare against plan limits, reject with a typed `403 LimitExceeded` if over — frontend shows an upgrade prompt.

---

## 4. Database Schema (conceptual)

```
users               (id, clerk_user_id unique, email, timestamps)
plans                (id, name, stripe_price_id, max_documents, max_storage_bytes,
                       max_messages_per_month, max_doc_size_bytes)   -- seed data
subscriptions        (id, user_id fk unique, plan_id fk, stripe_customer_id,
                       stripe_subscription_id, status, current_period_start/end,
                       cancel_at_period_end, timestamps)
usage_counters       (id, user_id fk, period_start, period_end, messages_used,
                       documents_count, storage_bytes_used; unique(user_id, period_start))
documents            (id, user_id fk, filename, mime_type, size_bytes, blob_key,
                       status, error_message, page_count, timestamps)
document_chunks      (id, document_id fk, user_id fk [denormalized for fast filtering],
                       chunk_index, content, page_number, embedding vector(1536),
                       token_count, created_at)
conversations         (id, user_id fk, title, timestamps)
conversation_documents (conversation_id fk, document_id fk)   -- many-to-many
messages              (id, conversation_id fk, role, content, cited_chunk_ids uuid[],
                        token_count, created_at)
```

Key indexes: `document_chunks(user_id, document_id)`, an HNSW/IVFFlat vector index on `document_chunks.embedding`, `documents(user_id, status)`, unique `usage_counters(user_id, period_start)`, and `subscriptions(stripe_customer_id)` / `(stripe_subscription_id)` for fast webhook lookups.

---

## 5. API Design (REST)

Base: `/v1`. All authenticated routes require `Authorization: Bearer <clerk-jwt>`.

- **Documents**: `POST /documents` (request upload), `POST /documents/:id/confirm`, `GET /documents`, `GET /documents/:id`, `DELETE /documents/:id`
- **Conversations/Chat**: `POST /conversations`, `GET /conversations`, `GET /conversations/:id`, `DELETE /conversations/:id`, `GET /conversations/:id/messages`, `POST /conversations/:id/messages` (SSE stream response, final event carries message id + sources)
- **Plans/Billing**: `GET /plans` (public), `GET /billing/subscription`, `POST /billing/subscribe`, `POST /billing/portal-session`, `POST /webhooks/stripe` (Stripe-signature verified, no JWT guard)
- **Usage**: `GET /usage` (current period vs. limits, drives in-app usage meter)

SSE is preferred over WebSockets for chat streaming — traffic is one long server→client stream per request, not bidirectional, and every serverless-friendly host supports it without extra ports.

---

## 6. Security & Multi-Tenancy

- **Tenant isolation**: every query on `documents`/`document_chunks`/`conversations`/`messages` filters by the `user_id` from the verified JWT, never a client-supplied field — enforced centrally (base repository/interceptor pattern), with Postgres Row-Level Security as defense-in-depth later.
- **JWT verification**: Clerk JWKS, checked `exp`/`iss`/`aud`; only the Clerk publishable key ships to the frontend.
- **Object storage isolation**: Azure blob keys namespaced `{userId}/{documentId}/original.ext`; SAS upload URLs scoped to a single blob key, short expiry.
- **Rate limiting**: per-user/per-IP (`@nestjs/throttler` + Redis), especially on upload and chat endpoints to bound OpenAI cost exposure.
- **Secrets**: OpenAI/Stripe secret keys live only in backend/worker env, never the frontend; use the hosting platform's secrets manager in production; Stripe webhook signature verified on every event.
- **Input validation**: strict mime/size checks before issuing pre-signed URLs (enforce the plan's `max_doc_size_bytes`); DTO validation (`class-validator`) on all endpoints.
- **Data at rest**: Azure Storage encryption at rest (enabled by default), managed Postgres encryption at rest; consider a delete-on-cancel retention policy.
- **CORS**: backend allows only known frontend origin(s); bearer-token auth avoids cookie CSRF concerns.
- **Observability**: structured logs correlated by `user_id`/`request_id`, Sentry on both apps to catch cross-tenant bugs early.

---

## 7. Suggested Build Order

- **Phase 0 — Scaffolding**: Turborepo (`apps/web`, `apps/api`, `apps/worker`, `packages/db`, `packages/shared-types`); local docker-compose (Postgres+pgvector, Redis); CI skeleton (lint/typecheck/build).
- **Phase 1 — Auth + Upload + Basic Chat** (no billing/limits yet): Clerk wired end-to-end; `users` table; upload flow + Azure Blob Storage; ingestion worker (parse→chunk→embed→store); single-document chat with streamed OpenAI completion. Goal: a logged-in user uploads a PDF and asks questions about it, start to finish.
- **Phase 2 — RAG Quality + Chat History**: `conversations`/`messages` persistence, full chat UI with source citations, multi-document conversations, chunking/prompt tuning, ingestion failure/retry UX.
- **Phase 3 — Stripe Billing + Usage Limits**: `plans`/`subscriptions`/`usage_counters`, pricing page, Checkout + Billing Portal, full webhook handler, `EntitlementsService` enforcement on upload/chat, usage meter UI.
- **Phase 4 — Hardening & Deploy**: rate limiting, RLS, Sentry, load-testing the ingestion pipeline and BullMQ concurrency vs. OpenAI rate limits, production deploy, staging env with Stripe+Clerk test modes, `.env.example` + onboarding docs. Deploy scope for this build: real Dockerfiles, a CI workflow, and an App Platform spec, hand-reviewed and dry-run-verified without a live account or local Docker daemon — see `DEPLOY.md` for the runbook to actually deploy.

Each phase is independently shippable/demoable, so it can be handed to an implementation agent one phase at a time.

---

## 8. Critical Files to Create First

Since the repo is empty, these anchor the whole architecture and should exist before anything else is built on top of them:

- `packages/db/prisma/schema.prisma` — the canonical data model (§4 above); everything else depends on it.
- `apps/worker/src/processors/document-ingestion.processor.ts` — the BullMQ parse→chunk→embed→upsert pipeline; core of ingestion/RAG quality. (Lives in the standalone `apps/worker` process, not `apps/api` — corrected during Phase 1 implementation to match the rest of this doc's architecture.)
- `apps/api/src/chat/chat.service.ts` — retrieval + prompt assembly + OpenAI streaming; core of answer quality. Keep retrieval (vector search / future rerank step) and generation (the OpenAI call) as clearly separated internal methods, so either can be swapped independently later (see the RAG quality note in §2).
- `apps/api/src/billing/stripe-webhook.controller.ts` — sole writer of subscription/plan truth; billing correctness hinges on this.
- `apps/api/src/common/guards/clerk-auth.guard.ts` and `entitlements.guard.ts` — the tenant-isolation and usage-limit enforcement chokepoint every protected route runs through.

---

## Verification (once implementation begins)

- **Phase 1 smoke test**: sign up via Clerk, upload a small PDF, confirm `documents.status` reaches `ready`, ask a question in the chat UI, confirm a streamed answer arrives referencing content from the PDF.
- **Ingestion correctness**: check `document_chunks` row count/content matches expected chunking for a known test PDF; verify vector similarity search returns the right chunks for an obvious test question.
- **Billing correctness**: use Stripe test mode + CLI (`stripe trigger checkout.session.completed`, etc.) to confirm webhooks update `subscriptions`/`usage_counters` correctly; verify upload/chat are blocked once a test user's usage exceeds Free-tier limits, and unblocked after a simulated upgrade.
- **Tenant isolation**: as two different test users, confirm neither can see or query the other's documents/conversations via the API (attempt cross-user IDs directly against endpoints).
- **CI**: lint/typecheck/build passing on GitHub Actions for all three apps before merge.
