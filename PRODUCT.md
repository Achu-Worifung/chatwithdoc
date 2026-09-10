# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are people working with their own documents who need answers they can
trust and trace:

- **Researchers and academics** — reading papers, reports, and dense technical PDFs;
  need every claim traceable to its source.
- **Knowledge workers and consultants** — mixed material (slide decks, specs, Word
  files, PDFs); ad hoc Q&A to move work forward quickly.
- **Students** — course readings, textbooks, lecture slides; studying and
  comprehension.

Common situation: they have one or a handful of related documents in front of them,
a specific question, and no time to read the whole thing — but they still need to
know the answer is actually in the document and not invented.

## Product Purpose

Upload a document (or several related ones) and ask questions about them in plain
English. TryDocChat retrieves the relevant passages and streams back an answer
grounded in the document's own text, with inline citations linking to the exact
source page.

It exists because general chat tools answer confidently whether or not the answer is
in your document; TryDocChat's answer is only as good as what it can cite. Success
is a user getting a verifiable answer faster than reading or searching the document
themselves, and trusting it enough to act on it.

Usage is gated by a Free / Pro subscription.

## Positioning

**Page-level citation rigor.** Every answer links back to the exact document and page
it came from, verifiable in one click. Trust and verifiability are the product, not a
feature bolted onto a chat box — a competitor can add citations, but "you never have
to take its word for it" is the reason to choose this over a general assistant.

## Operating Context

- **Supported formats:** PDF (including scanned pages and image-heavy/diagram pages,
  described via vision captioning), Word (`.docx`), PowerPoint, Markdown, HTML, CSV.
- **Upload → ingestion:** the file uploads directly to blob storage, then an
  asynchronous pipeline extracts → chunks → embeds it. The user waits through a
  `Processing…` → `Ready` (or `Failed`) state before they can chat with a document.
- **Chat:** responses stream token by token (SSE). Each answer carries a set of cited
  source chunks/pages for a "Sources" affordance.
- **Multi-document conversations:** a conversation can be scoped to one or more
  selected documents; the answer draws from whichever of them contains the relevant
  passage.
- **Usage limits:** per-plan caps on document count, storage, and messages per
  month. Exceeding a limit is rejected server-side (`403`); the UI is expected to
  show an upgrade prompt at that point.
- **Billing:** Stripe Checkout for upgrade and the Stripe Billing Portal for
  managing/cancelling — both hosted, so there is minimal custom billing UI to design.

## Capabilities and Constraints

- The web frontend is a **pure presentational client of a separate REST API**. It
  never touches the database, queue, storage, or AI providers directly, and does not
  use Next.js server actions or API routes for domain data. This separation is a
  durable architectural constraint on any web work.
- Auth is handled by **Clerk**, including its hosted sign-in / sign-up / user-profile
  components.
- **Plans are Free and Pro** today (`$0` / `$19` display values; real amounts live in
  Stripe). Plan limits are defined server-side and read by the frontend, never
  hardcoded in it. A "Team" tier is discussed in `PLAN.md` but is not built and not
  committed.
- AI is **OpenAI end-to-end** (chat + embeddings) for now; the retrieval/generation
  split is deliberately isolated so the generation model could change later.
- **Undecided / not yet committed:** whether the Team tier ships, final pricing, and
  the overall tier structure. The production domain is `trydocchat.com`; the product
  name is fixed (see Brand Commitments). Treat everything else here as current
  state, not a lock.

## Brand Commitments

- **Name: `TryDocChat` is final** (production domain `trydocchat.com`). Do not
  propose renames. Casing is `TryDocChat` in UI and metadata; the repo and package
  scope keep the pre-existing lowercase `chatwithdoc` / `@chatwithdoc/*` identifiers
  — those are internal-only and out of scope for this rename.
- **Existing voice** (from current landing and pricing copy): plain-spoken, direct,
  lightly reassuring about trust — e.g. "so you never have to take its word for it."
  Keep this voice unless the user changes it.
- No logo, wordmark, color system, typography, or other visual identity has been
  committed. The current UI is unstyled scaffolding, not a design decision to
  preserve.

## Evidence on Hand

- **Pre-launch.** There are no customers, testimonials, case studies, press mentions,
  usage metrics, or performance benchmarks. Future work must not fabricate any of
  these.
- Real product copy exists in `apps/web` (landing page, pricing page, auth screens,
  chat and documents shells).
- Reference docs in the repo: `PLAN.md` (architecture, data model, RAG pipeline,
  billing/entitlement model), `RUNNING.md` (local setup), `DEPLOY.md` (deploy
  runbook). These are engineering docs, not marketing copy.

## Product Principles

1. **Verifiability over fluency.** An answer that can't be traced back to a page is a
   failure, not a feature — surface the citation as prominently as the answer.
2. **Never make the user guess product state.** Ingestion progress, streaming, and
   usage limits must always be legible.
3. **The UI reflects entitlements, it doesn't assert them.** Plan limits and pricing
   come from the backend; the frontend must not become a second source of truth.
4. **Broad format support is table stakes, not the pitch.** The pitch is trust; the
   formats just remove reasons to say no.
5. **Respect the wait.** Ingestion is asynchronous and sometimes slow; the moments of
   waiting (upload, processing, first token) are part of the product and deserve
   design attention.
