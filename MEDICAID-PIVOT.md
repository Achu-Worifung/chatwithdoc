# Medicaid Look-Back Analyzer: Pivot Assessment & Implementation Plan

Status: **draft for review**. Nothing here has been built. File references point at
the current `main` so each finding can be checked.

---

## 1. Verdict

**Moderate pivot. Roughly 40% of the codebase carries over. The core product logic
is new.**

TryDocChat is a *retrieval* product: it chunks text, embeds it, and answers
free-form questions with citations. The look-back analyzer is an *extraction and
ledger* product: turn statements into a complete, reconciled transaction table,
run deterministic rules over it, have a human review the results, and export a
court-grade binder. Chunking, embeddings, hybrid search and chat streaming don't
help with any of that.

What carries over is the plumbing, and it's decent plumbing:

| Keep as-is | Keep, but change | Replace / new |
|---|---|---|
| Turborepo layout, Dockerfiles, CI skeleton | Auth → Clerk **Organizations** (firm tenancy, roles) | Case / Account / Statement / Transaction data model |
| Presigned direct-to-S3 upload pattern | Upload flow (size enforcement, images/TIFF, multi-file) | Transaction extraction (layout + OCR, structured output) |
| BullMQ worker process, retry/backoff | Worker → per-page fan-out jobs, progress, cost tracking | Reconciliation + statement-gap detection |
| pdfjs text layer **with x/y boxes** (`extractors/pdf.ts`) | Vision pass: OCR to structured rows, not captions | Rules engine (flags), transfer matching |
| Sentry wiring, rate-limit module | Stripe: per-case purchase + firm subscription | Review UI (page image ↔ rows, corrections) |
| Citation viewer + highlight rects (`highlight-rects.ts`) | Entitlements: case credits instead of messages/docs | Explanation checklist, exports (XLSX, PDF binder) |
| Landing/pricing/auth shells | | Audit log, retention, encryption |

The citation viewer and highlight rects are the most useful piece to reuse. "Every
flagged row links to the exact spot on the statement page" is TryDocChat's whole
positioning, applied to a buyer who pays for it.

**Timeline, honestly:**

- **4–6 weeks** is realistic for a **design-partner pilot**: 2–3 firms, invoiced
  by hand, XLSX schedule plus a simple PDF binder, no client portal, text-layer
  PDFs and clean scans only.
- **8–10 weeks solo** for something you can sell to strangers at $199 per case:
  the hardening in §3, firm billing, a binder a caseworker will accept, and
  enough extraction accuracy across banks that paralegals trust it.
- Most of the risk sits in **extraction accuracy on old scans and check images**
  and in **law-firm security expectations**, not in the application code.

---

## 2. What the product needs that doesn't exist today

### 2.1 Domain model (new Prisma models)

```
Firm (Clerk org id, name, state(s) of practice, settings: flag thresholds)
Membership (firm, user, role: owner | attorney | paralegal)
Case (firm, applicant name, spouse?, state, application/snapshot date,
      lookback_start (derived: date − 60 mo, or state rule), status, retention_until)
Account (case, institution, type, owner(s), last4 ONLY, is_in_case)
Document (existing, re-parented to case; adds page_count, sha256, source: upload|plaid)
Statement (account, document, page range, period_start/end,
           opening_balance, closing_balance, reconciled: bool, reconcile_delta)
Transaction (statement, posted_date, description_raw, amount_cents (signed BIGINT),
             check_no?, running_balance?, category, source_page, bbox,
             extraction_method: text|ocr|manual, confidence, reviewed_by/at)
TransactionRevision (append-only: before/after, user, reason)   ← edits never overwrite silently
Flag (transaction or group, rule_id, rule_version, severity, rationale,
      status: open | explained | cleared | needs_docs)
Explanation (flag, client_answer, supporting document ids, entered_by, status)
Export (case, kind: schedule_xlsx | schedule_pdf | binder_pdf, rule_version set,
        sha256, created_by, blob_key)
AuditEvent (firm, actor, action, entity, entity_id, ip, ua, at)   ← append-only
```

Two rules that apply to the whole model: **money is integer cents** (never
floats), and **every derived artifact records the rule and extractor versions
that produced it**. A caseworker or opposing party can ask "why was this
flagged in March?", and you need to be able to answer.

### 2.2 Extraction pipeline

Today's `processDocumentIngestion` is download → extract text → chunk → embed.
The replacement:

1. **Intake:** accept PDF, JPEG/PNG/HEIC/TIFF (check images and phone photos),
   and zip bundles. Split into pages, hash each page, store rendered page images
   for the review UI.
2. **Page classification:** statement page, check image (front/back), cover or
   legal page, or other. This stops disclosure pages from polluting extraction.
3. **Statement header extraction:** institution, account last4, period,
   opening and closing balance.
4. **Transaction extraction:**
   - *Text-layer PDFs:* use the positioned text items `pdf.ts` already captures
     to rebuild table rows by coordinates, then an LLM with a strict JSON schema
     to normalize them. This is cheap and accurate.
   - *Scans:* page image → vision/OCR model with structured output (rows with
     date, description, amount, balance, and a bbox per row). Before committing,
     run an A/B eval of **OpenAI vision vs. a document-AI service with a
     bank-statement or table model** (Azure Document Intelligence and AWS
     Textract both have table/statement capabilities; check what's current) on
     your own labeled set.
   - *Check images:* payee, amount, date, memo. Payee matters most, because a
     check to a grandchild is the classic gift.
5. **Validation:** this is what makes the tool trustworthy.
   - Per-statement reconciliation: `opening + Σ txns == closing`. A mismatch
     means rows were missed, so the page gets routed to human review.
   - Running-balance continuity row by row, where the bank prints it.
   - **Gap detection across the 60 months:** "Account ••4412 is missing
     Mar–May 2022." Paralegals would pay for this feature alone.
   - Duplicate detection across overlapping statements and uploads.
6. **Human review queue:** low-confidence rows, unreconciled statements, and
   pages that failed extraction.

Two specific problems in the current pipeline for this domain:

- `extractors/pdf.ts:29`: vision only runs when a page has **< 20 tokens** of
  text layer. Many old scanned statements carry a partial or garbage OCR layer,
  so they'd skip the vision pass entirely.
- `extractors/pdf.ts:49`: `max_tokens: 500` per page would **truncate** a dense
  transaction page. Captions are the wrong output shape anyway; this needs
  per-page structured output with retry-on-truncation.

### 2.3 Analysis (deterministic rules, LLM-assisted categorization)

Flags come from **deterministic, versioned, unit-tested rules**. The LLM may only
*suggest a category* (for example "P2P payment", "payroll", "Social Security").
It never decides that something is a flag.

| Rule | Notes |
|---|---|
| Outflow ≥ firm threshold | Threshold is a firm setting, with a per-case override |
| Cash withdrawals (ATM, counter, cash-back) | Aggregate rule too: many small withdrawals in a window |
| Checks to individuals | Needs check-image payee; falls back to "check, payee unknown" |
| P2P / wires / transfers out (Zelle, Venmo, PayPal, wire) | |
| Transfers between **case** accounts | **Suppress** when a matching inflow (same amount, ±3 days) lands in another in-case account. This removes a lot of noise |
| Unexplained deposits ≥ threshold | Not recurring income (SS, pension, payroll are detected as recurring) |
| Round-number / repeated-amount patterns | Lower severity |
| Account closed or opened during look-back | Where did the money go? |

State rules (look-back length, the California phase-in, penalty divisor) are
**data, not code**: a `state_rules` table reviewed by an attorney, with
effective dates. The California look-back has been changing, so confirm the
current rule with a partner firm and don't hardcode "30". Penalty-period
calculation is post-MVP and needs legal review before it ships.

### 2.4 Explanation checklist

Each flag generates a question in plain English ("On 3/14/2021 $5,000 was
withdrawn in cash. What was it used for? Receipts?"). Answers can come from the
paralegal or from the client portal later. Each item has a status, and the case
dashboard shows "37 flags · 29 explained · 8 open".

### 2.5 Exports

- **Look-back schedule:** XLSX (paralegals will edit it) plus PDF. Columns follow
  what caseworkers expect, so get two real samples from partner firms before
  designing this.
- **Exhibit binder PDF:** cover, table of contents, schedule, then one exhibit
  per flag: a cropped statement page with the row highlighted (reusing highlight
  rects), the explanation, and supporting docs. Bates-numbered.
- Generated as a background job, stored immutably with a sha256 and linked to
  rule and extractor versions.

### 2.6 Billing changes

The current model is per-user Free/Pro with message and document caps
(`Plan`, `UsageCounter`, `entitlements.service.ts`). It needs to become:

- Billing owner = **Firm**, not User.
- **$199/case**: Stripe one-time payment that grants a case credit, consumed
  when a case is created (or at first export, which is friendlier for trials).
- **$499/mo unlimited**: subscription with a **fair-use page cap** (for example
  N pages a month). OCR cost scales with pages, not cases.
- Drop the Free tier. Offer one free pilot case per firm instead.

Rough cost check: 5 years × 12 months × ~3 accounts × ~4 pages ≈ **700 pages per
case**, plus check images. Measure it on the eval set, but vision cost per case
should land in single-digit dollars, which leaves healthy margin at $199. The
unlimited plan is where the cap matters.

---

## 3. Production-grade gaps in the current codebase

Found by reading the code. Severity is relative to **holding bank statements for
law firms**, which is a much higher bar than a document-chat app.

### 3.1 Security

| # | Sev | Finding | Where | Fix |
|---|---|---|---|---|
| S1 | **High** | Upload size is never enforced. The presigned PUT signs only `ContentType`, and `confirm` never checks the stored object, so a client can declare 1 KB and upload gigabytes. This bypasses storage quotas, and the worker then `downloadToBuffer`s the whole thing (OOM). | `packages/storage/src/blob-storage-client.ts:49`, `apps/api/src/documents/documents.service.ts:65`, `blob-storage-client.ts:91` | Presigned **POST** with `content-length-range`, or `HeadObject` on confirm and reject on mismatch; worker enforces a max and streams |
| S2 | **High** | File type is whatever the client claims. No magic-byte check, and untrusted PDFs are parsed in the long-lived worker process. | `create-document.dto.ts`, `extractors/pdf.ts` | Sniff magic bytes on confirm; pass `isEvalSupported: false` to pdfjs; run parsing in a sandboxed child process with memory/time limits |
| S3 | **High** | Tenant isolation is app-layer except for one table. RLS covers only `document_chunks`, and every other table relies on each handler remembering `userId`. Moving to firm tenancy and 10+ new tables multiplies the chance of a cross-firm leak. | `migrations/…document_chunks_rls`, `documents.service.ts:getOwned` | Prisma client extension that runs each request in a tx with `set_config('app.firm_id')`, plus RLS on **every** case table; cross-tenant integration tests |
| S4 | **High** | Backups are plaintext, stored in the **same bucket with the same credentials** as documents, never pruned remotely, and never restore-tested. A single leaked key exposes both live data and every backup. | `scripts/backup-db.sh` | Managed Postgres with PITR; if self-hosting, encrypt (age/gpg) and use a separate bucket + write-only key, lifecycle retention, quarterly restore drill |
| S5 | **High** | No audit trail of who viewed, edited, or exported which case. Firms will ask, and legal defensibility needs it. | none | `AuditEvent` append-only table + interceptor; surface per-case history |
| S6 | **High** | Sensitive financial PII goes to a third-party LLM with no data-handling posture. | `openai-client.ts`, `extractors/pdf.ts` | Zero-data-retention / DPA terms with the model vendor; document it on a security page; redact SSNs before any LLM call; store account **last4 only** |
| S7 | Med | No encryption beyond provider defaults. | storage, db | Enforce bucket SSE; app-level envelope encryption for any SSN / full account number you must keep (better: don't keep them) |
| S8 | Med | `trust proxy` isn't set behind Caddy, so `req.ip` is Caddy's IP. Every unauthenticated request shares one throttle bucket, and audit IPs would be wrong. | `apps/api/src/main.ts`, `user-or-ip-throttler.guard.ts` | `app.set('trust proxy', 1)` (Express adapter) |
| S9 | Med | No security headers. No helmet on the API; no CSP/HSTS/frame-ancestors on web. | `main.ts`, `apps/web/next.config.mjs` | helmet; Next `headers()` with CSP, HSTS, `X-Frame-Options`; HSTS in Caddyfile |
| S10 | Med | Single-user identity model. No roles, invites, or MFA requirement. | `users.service.ts`, `clerk-auth.guard.ts` | Clerk Organizations + roles; require MFA for firm members; shorter session lifetime |
| S11 | Med | No data lifecycle. Users deleted in Clerk remain locally (no Clerk webhook), and there's no case retention or deletion policy. | `users.service.ts` | Clerk `user.deleted` / `organizationMembership.*` webhooks; per-case `retention_until` + purge job that deletes blobs, rows, and rendered pages |
| S12 | Med | Sentry may capture PII (request bodies, error messages with statement text). | `instrument.ts` (api/worker/web) | `sendDefaultPii: false`, `beforeSend` scrubbing, no request bodies |
| S13 | Low | Raw exception messages are stored and returned to the client as `errorMessage`. | `document-ingestion.processor.ts` | Map to user-safe error codes; keep raw detail in logs |
| S14 | Low | Stripe webhook has no event-id idempotency store (handlers look idempotent, but only by construction). | `stripe-webhook.controller.ts` | `processed_stripe_events` table |
| S15 | Low | Redis has no password in prod compose; no dependency or secret scanning in CI. | `docker-compose.prod.yml`, `.github/workflows/ci.yml` | `requirepass`; Dependabot, `pnpm audit`, CodeQL, gitleaks |

### 3.2 Architecture and reliability

| # | Finding | Fix |
|---|---|---|
| A1 | **No automated tests.** Not one `*.spec.ts` / `*.test.ts` in the repo. This is the biggest gap for a product whose output goes to a government caseworker. | Vitest unit tests (rules, reconciliation, money math: target near-100% on these); Testcontainers Postgres integration tests (tenancy, RLS); Playwright e2e for upload → review → export; **extraction golden-set eval in CI** (extend the existing `retrieval-eval.ts` pattern) |
| A2 | One job per document, whole file in memory, no progress. A case is 50–200 files and ~700+ pages. | BullMQ flows: case → document → page jobs; separate queues (`ocr`, `extract`, `analyze`, `export`) with their own concurrency; per-page idempotency keyed on page sha256; progress written to the case |
| A3 | Single droplet: Postgres, Redis, API, worker, and web on one box, with manual migrations. | Managed Postgres (PITR) + managed Redis; separate **staging** env; migrations as a deploy step; worker scaled independently |
| A4 | No cost accounting. LLM usage isn't recorded anywhere. | Record tokens/pages per job → `usage_events`; per-case cost visible internally; alert on outliers |
| A5 | Worker has no health signal (API has `/health`, worker has none). | Heartbeat key in Redis + queue-depth / stalled-job alerts |
| A6 | Allowed formats omit images/TIFF, and the 50 MB cap is too small for one scanned multi-year PDF. | Add image types, multi-file and zip upload, raise the cap once S1 is fixed |
| A7 | Chat/RAG stack (embeddings, tsvector, conversation links) doesn't serve the new core flow. | Put it behind a flag. Revive later as "Ask this case" over the **structured** transaction table, not chunks |

### 3.3 Tracking and observability

| # | Gap | Add |
|---|---|---|
| T1 | `console.log` only: no structured logs, no request ids. | pino (`nestjs-pino`) with `requestId`, `firmId`, `caseId`, PII redaction paths; ship to a log store |
| T2 | No product analytics. | PostHog (or similar) with **no PII in events**. Funnel: signup → first case → first upload → extraction done → review complete → export. Activation = first export |
| T3 | No accuracy tracking. | Every paralegal correction is a labeled example; dashboard of row-level precision/recall by bank and by extraction method. This becomes the moat |
| T4 | No operational metrics or alerting beyond Sentry exceptions. | Queue depth, job latency p95, pages/min, reconciliation pass rate, cost per case; uptime monitor on web/API; Sentry alert rules |
| T5 | No business metrics. | MRR, cases per firm per month, time-to-export, flags per case, % flags explained |

### 3.4 Legal and compliance (non-code, but blocks sales)

- **Security page, DPA, and updated ToS/Privacy.** The current `/terms` and
  `/privacy` are written for a consumer doc-chat product.
- **Firms send vendor security questionnaires.** Plan a lightweight SOC 2 path
  (Type I within ~6–12 months) and keep evidence from day one: access reviews,
  change log, backups, incident runbook.
- **Get a lawyer's opinion on HIPAA.** Elder-law files often include medical
  records; decide whether you accept them (probably reject by page
  classification) and whether you'd act as a business associate.
- **"Not legal advice" framing.** The tool prepares a draft schedule for
  attorney review, and the export footer says so. Carry E&O/cyber insurance.

---

## 4. Implementation plan

Assumes one full-time developer. Each phase ends in something demoable. Phases
1 and 2 can overlap.

### Phase 0: Validation and data (week 0–1, before code)

- Line up **3–5 design-partner firms**. Get from each: 1–2 redacted real case
  files, the schedule format they submit, and their state(s).
- Build a **labeled eval set**: ≥ 10 banks, mixed text-layer and scanned, with
  hand-verified transactions for at least 30 statements.
- Confirm the competitive gap yourself (Medicaidsoft's actual history limit and
  pricing) and the current state look-back rules with a partner attorney.
- **Go/no-go gate:** do firms confirm they'd pay $199/case for *reviewed*
  output, and does a quick vision-model spike reach ≥ 95% row recall on
  scans in the eval set?

### Phase 1: Foundations and hardening (weeks 1–2)

- Clerk Organizations → `Firm`, `Membership`, roles; require MFA.
- Tenancy: Prisma extension + RLS on all tenant tables; cross-tenant tests.
- Fix S1, S2, S8, S9, S12, S13; `AuditEvent` + interceptor (S5).
- pino structured logs; worker heartbeat; Sentry scrubbing.
- Test harness: Vitest + Testcontainers + Playwright wired into CI; add
  dependency and secret scanning.
- Infra: managed Postgres (PITR), staging env, migrations in the deploy step,
  fixed backups (S4).

*Exit:* two firms, each with two users, cannot see each other's data (tested),
and every read and write shows up in the audit log.

### Phase 2: Extraction (weeks 2–4)

- New schema: Case, Account, Statement, Transaction, TransactionRevision.
- Intake: multi-file, zip, and image uploads; page split and render; page
  hashing.
- Page classification → header extraction → transaction extraction (text-layer
  path first, then OCR path) → check-image extraction.
- Reconciliation, running-balance checks, duplicate detection, **gap
  detection**.
- Review UI: page image with highlighted rows next to an editable grid;
  low-confidence and unreconciled items first; edits write revisions.
- Extraction eval running in CI against the golden set; fail the build on a
  regression.

*Exit:* a design partner's real 5-year file goes in, and a reconciled
transaction table plus a missing-statements list comes out, with a paralegal
able to fix any row in under 10 seconds.

### Phase 3: Analysis and checklist (weeks 4–5)

- `state_rules` table (look-back window by state, effective dates).
- Rules engine (pure functions, versioned) and in-case transfer matching.
- LLM category suggestions; recurring-income detection.
- Flag list with rationale and a link to the source row and page; explanation
  checklist with statuses; firm-level thresholds.

*Exit:* partner paralegals agree with ≥ 90% of flags on their own past cases
and miss nothing they had flagged by hand.

### Phase 4: Exports (weeks 5–6)

- Schedule XLSX + PDF in the partner-supplied format.
- Exhibit binder PDF: cover, TOC, schedule, per-flag exhibits with highlighted
  crops, Bates numbering.
- Background job, immutable storage, sha256, version stamps, audit event.

*Exit:* a partner attorney files a real application with the binder.

### Phase 5: Commercialization (weeks 6–8)

- Stripe: firm customer, per-case credit purchase, $499/mo plan with page
  fair-use cap, one free pilot case.
- Onboarding: create a firm, invite a paralegal, first case wizard.
- Rebrand the landing page for elder-law firms; security page, DPA, new
  ToS/Privacy.
- PostHog funnel, cost-per-case dashboard, accuracy dashboard.
- Retention/purge job (S11); external pen test or at least an OWASP ZAP pass.

*Exit:* a firm you've never talked to can sign up, pay, and export without
help.

### Post-MVP (ranked by likely ROI)

1. **Client portal:** magic-link page where the family answers checklist
   questions and uploads receipts. Cuts the paralegal's back-and-forth.
2. **Plaid import** for the recent 24 months, alongside PDF for the older years.
3. **Penalty-period estimate** per state divisor (needs legal review).
4. Practice-management integrations (Clio, MyCase); SSO (SAML) for larger firms.
5. "Ask this case": chat over the structured ledger, reusing the existing SSE
   and citation UI.
6. SOC 2 Type I.

---

## 5. Decisions needed from you

1. **Brand:** `PRODUCT.md` locks the name *TryDocChat*. Do you rebrand for the
   elder-law buyer, or run a separate brand on the same codebase?
2. **Keep the doc-chat product alive?** Recommendation: freeze it behind a flag
   and don't maintain both.
3. **OCR engine:** decide after the Phase 0 eval, not before.
4. **Hosting:** stay on DigitalOcean (fine with managed DB + staging), or move
   to AWS/Azure because it's easier to answer security questionnaires there?
5. **Pilot scope:** is 4–6 weeks to a manually invoiced pilot acceptable before
   building self-serve billing?

## 6. Top risks

| Risk | Mitigation |
|---|---|
| Extraction accuracy on old scans and check images falls short | Phase 0 gate; reconciliation catches missed rows; the review UI is the product, not a fallback |
| A missed transfer causes a Medicaid denial and blame lands on you | Attorney-review framing, reconciliation proof in the binder, audit trail, insurance |
| Law-firm sales cycles are slow | Design partners first; per-case pricing lowers the commitment |
| Cross-firm data leak | RLS on all tenant tables + tests from Phase 1, not later |
| "Unlimited" plan margin erodes | Page-based fair-use cap and cost-per-case tracking |
