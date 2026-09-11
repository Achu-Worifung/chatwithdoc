# Go-to-Market Strategy — TryDocChat

**Status:** Proposal. Pre-launch, zero customers, zero usage data.
**Date:** September 2026
**Companion docs:** [`PRODUCT.md`](./PRODUCT.md) (what we are), [`PLAN.md`](./PLAN.md)
(how it's built), [`DEPLOY.md`](./DEPLOY.md) (how it ships).

Everything here is a recommendation, not a commitment. Nothing in this document
claims a customer, a metric, or a benchmark we do not have — we have none of
those yet, and the plan is written to go get them.

---

## 1. The strategy in one paragraph

Do not launch "chat with your PDF." That category is commoditized, has a free
Google incumbent, and is being absorbed into ChatGPT and Claude as a feature.
Launch instead into a narrow group of professionals whose *deliverable* is an
evidence-backed document, and for whom an uncited or quietly-reconciled answer is
a career-grade mistake — **grant writers and proposal/RFP responders first**,
policy and regulatory analysts second. For them, the thing this product already
does that general assistants do not — page-level citation on every claim,
surfacing source disagreement instead of averaging it away, and explicitly
marking a clause as an inference — is not a nice feature. It is the job. Sell
$19–$49/month to individuals with a professional budget and no procurement
process, reach them through the communities they already live in, and defer
teams, SSO, and enterprise until there is demand pulling for it.

---

## 2. Where we actually stand

Grounded in the repo, not aspiration.

**Built and working:**

| Capability | State |
|---|---|
| Ingestion | PDF (incl. scanned pages via `gpt-4o-mini` vision captioning), `.docx`, `.pptx`, Markdown, HTML, CSV |
| Retrieval | pgvector HNSW + hybrid `tsvector` search, per-chunk highlight rects |
| Chat | SSE token streaming, query rewriting, page-level citations, multi-document conversations |
| Auth | Clerk (hosted components; Organizations primitive available but unused) |
| Billing | Stripe Payment Element + Billing Portal, server-enforced entitlements, `403 LimitExceeded` on every cap |
| Hosting | DigitalOcean App Platform, three components, managed Postgres + Redis + Spaces |
| Legal/trust | Privacy policy and terms live, honest about OpenAI subprocessing, no training on user documents |
| SEO basics | `sitemap.ts`, `robots.ts`, OG images, `SoftwareApplication` JSON-LD with pricing |

**Current plan limits** (`packages/db/prisma/seed.ts`):

| | Documents | Storage | Messages/mo | Max file |
|---|---|---|---|---|
| Free | 5 | 50 MB | 50 | 10 MB |
| Pro | 200 | 10 GB | 2,000 | 25 MB |

**Not built, and each one is a GTM constraint:**

- **No analytics of any kind.** No PostHog, no Plausible, no event pipeline —
  `grep` finds nothing. We cannot see signup→activation, where uploads fail, or
  which limit users hit first. This is the single biggest blocker in this
  document. See §9.
- **No email beyond Stripe receipts.** The `403 LimitExceeded` response is the
  highest-intent upgrade moment this product will ever have and nothing is
  listening to it.
- **No team/org tier**, no SSO, no shared workspaces. Clerk Organizations is
  available but unwired.
- **No public API, no integrations** (Drive, Dropbox, Zotero, SharePoint).
- **No DPA, SOC 2, or data-residency story** — which caps how far up-market we
  can credibly sell (§10).
- **No waitlist or email capture** on the landing page.

**One inconsistency to fix before launch:** the pricing page metadata says
`$18.99/mo` (`apps/web/app/pricing/page.tsx:9`) while the homepage JSON-LD and
`PRODUCT.md` say `$19` (`apps/web/app/page.tsx:25`). Pick one. Structured data
that disagrees with the page is an own-goal in search results.

---

## 3. Why the obvious market is the wrong market

The honest competitive read:

| Competitor | What they do to us |
|---|---|
| **NotebookLM** (Google) | Free, generous, grounded, cited, multi-document, backed by a company that will never charge $19 for it. It is the reason the generic consumer "document Q&A" market is not winnable. |
| **ChatGPT / Claude** | File upload is a built-in feature of a subscription people already pay for. Most casual users will never install a second tool. |
| **ChatPDF, Humata, AskYourPDF** | Direct clones of the generic pitch, competing on price toward zero, with a head start on SEO. |
| **Elicit, Consensus, Scite** | Own the academic literature niche, but work against *published corpora*, not the user's own private document set. |

The strategic conclusion: **broad format support and "ask your PDF a question"
cannot be the pitch** — `PRODUCT.md` Principle 4 already says this, and it is
right. Formats remove reasons to say no; they do not create a reason to say yes.
Against free incumbents, the only defensible entry is a user for whom *the
citation itself is the deliverable* and being confidently wrong has a real cost.

That is also where the money is. A student will not pay $19/month. A grant writer
billing $75/hour who must trace every budget-narrative claim to a page in a
120-page funder solicitation absolutely will — and will consider it cheap.

---

## 4. The wedge

### Beachhead: evidence-accountable solo professionals

Rank-ordered, with the logic:

**1. Grant writers and proposal/RFP responders — start here.**
- The work *is* reading a long, dense, authoritative document (a solicitation,
  an RFP, an NOFO) and producing a response that must map claim-by-claim to its
  requirements.
- They routinely work across a stack of related documents at once: the
  solicitation, its amendments, the Q&A addendum, last year's version, the
  agency's own guidance. Those documents *contradict each other constantly* —
  which is precisely the case the "When your sources disagree, you see both"
  section of the landing page was built for. This is the sharpest
  product-market fit signal in the whole repo.
- Being wrong is disqualifying, literally: a missed or misquoted requirement
  loses the bid.
- They are individuals or 2–5 person shops. They buy with a credit card. No
  procurement, no SSO requirement, no security review.
- They are densely and publicly organized: the Grant Professionals Association,
  APMP (proposal management), r/grantwriting, r/nonprofit, and a large
  freelance population on LinkedIn.

**2. Policy, regulatory, and compliance analysts — second.**
Same shape: long authoritative sources, versioned and amended, where the citation
is the work product. Slightly higher willingness to pay, slightly more likely to
demand a security posture we don't have yet.

**3. Independent consultants and boutique research/advisory — third.**
Broad, real, but heterogeneous — harder to reach as a single audience and harder
to write one message for. Good expansion, bad beachhead.

### Deliberately deferred

- **Students.** Keep them — they are cheap to serve on Free, they seed word of
  mouth, and they may convert years later. But they are not a revenue target and
  should get zero paid-acquisition spend or roadmap priority. Treat student
  traffic as a free-tier byproduct, not a segment.
- **Academic researchers.** Excellent *content and SEO* audience ("how do I check
  whether this paper actually says that"), weak *paid* audience — institutional
  budgets are slow and personal budgets are thin. Serve them with content;
  monetize them opportunistically.
- **Legal.** Highest willingness to pay, highest citation rigor requirement —
  and the highest bar for confidentiality, malpractice exposure, and vendor
  diligence. Do not chase it until §10's trust gaps are closed. Entering legal
  early with no DPA is how a small product acquires a reputation problem.
- **Teams and enterprise.** Nothing is built for it. Revisit only when inbound
  asks for it (§11 kill/pivot criteria).

This narrowing is a real change from `PRODUCT.md`, which names three co-equal
segments. Three segments pre-launch means three landing pages, three messages,
and three sets of channels, executed by one team with no data. Pick one, learn,
then widen.

---

## 5. Positioning and messaging

**Positioning statement (internal):**

> For grant and proposal writers who must defend every claim in a submission,
> TryDocChat is a document research tool that answers only from the documents you
> give it and keys every sentence to the page it came from. Unlike ChatGPT or
> NotebookLM, it shows you when your sources disagree instead of quietly picking
> one — and tells you when a claim is its own inference rather than something it
> read.

**The three message pillars,** in the existing voice (plain-spoken, direct,
lightly reassuring — keep it; the "collation / apparatus / edition" register on
the current site is distinctive and worth protecting):

1. **Every claim has a page number.** "You never have to take its word for it."
2. **Conflicts stay visible.** "When the solicitation and its amendment disagree,
   you see both readings and where each one came from." — This is the pillar
   competitors can least easily copy, because it is a product-philosophy
   decision, not a feature.
3. **It admits what it inferred.** A clause resting on no source is marked as
   such, in the same hand as a citation.

**What to stop saying in launch copy:** the format list. Move it below the fold,
where it belongs as objection-handling.

**Segment-specific landing page** (`/for/grant-writers`, `/for/proposals`) with
the same product but the audience's own nouns — solicitation, amendment,
addendum, compliance matrix, requirement traceability. One page per segment, not
a rebuild. This is the highest-ROI marketing-site work available.

---

## 6. Packaging and pricing

### The free tier has a structural bug

This is the most important finding in this document.

Our differentiator is **multi-document conflict detection**. Our free tier allows
**5 documents, 50 MB total, 10 MB per file.**

A real grant solicitation is frequently a single scanned PDF over 10 MB. It gets
rejected at upload — the prospect's first action fails, before they see anything.
And where it does fit, 5 documents is barely enough to load a solicitation plus
its amendments, so the user experiences the product as "a worse ChatGPT for one
PDF" and never encounters the one thing we are better at.

**We are metering on exactly the dimension that hides our advantage.**

Recommended fix — meter on *messages*, be generous on *documents*:

| | Documents | Storage | Messages/mo | Max file | Price |
|---|---|---|---|---|---|
| **Free** | 15 | 500 MB | 30 | **25 MB** | $0 |
| **Pro** | 200 | 10 GB | 1,500 | 50 MB | $19/mo, $190/yr |
| **Practice** *(new)* | 1,000 | 50 GB | 6,000 | 100 MB | $49/mo, $490/yr |

Rationale:

- **Raise the free file-size cap to match Pro (25 MB).** A file-size rejection at
  step one is an acquisition leak with no upside. Nobody upgrades because their
  first upload failed; they leave.
- **Raise free document count to 15 and storage to 500 MB.** Cheap (storage is
  effectively free at this scale — §7) and it lets a prospect load a real
  document *set* and hit the disagreement feature. Let the product demonstrate
  itself.
- **Cut free messages from 50 to 30.** Messages are the real cost and the real
  value unit. Thirty is comfortably enough to finish one genuine piece of work
  and feel the loss when it runs out. That is the upgrade trigger we want, and
  it is a much better one than "your file was too big."
- **Cut Pro messages from 2,000 to 1,500 and raise the file cap to 50 MB.** 2,000
  is a number nobody will reach; it costs us nothing to offer and buys no
  conviction. Trade it for the file-size headroom that scanned-document users
  actually need. If early data shows real users bumping 1,500, raise it back —
  that is a cheap, happy problem.
- **Add "Practice" at $49.** $19 is priced for a prosumer tool and leaves money
  on the table with a professional whose alternative is three unbillable hours.
  The top tier also anchors Pro. Expect a minority of revenue from it initially;
  it costs one Stripe price object and one column on the pricing page.
- **Add annual billing at ~2 months free.** Annual plans are the cheapest
  retention mechanism available to a pre-PMF product and materially improve cash
  position. Stripe already supports this; it is a price object and a toggle.
- **Settle the $18.99 vs $19 split at $19.** Cleaner, matches the JSON-LD and
  `PRODUCT.md`, and $18.99 charm-pricing signals consumer, not professional.

The `Team` tier discussed in `PLAN.md` stays unbuilt. Do not build it on
speculation; build it when §11's pull signal fires.

### Grandfathering

Anyone who signs up in the first 90 days keeps their launch price for life.
Say so explicitly in launch copy. Early adopters of a pre-PMF product are taking
a risk; price certainty is the cheapest compensation we can offer, and it is a
genuine reason to act today rather than bookmark the page.

---

## 7. Unit economics

Estimates from the models actually in the code (`gpt-4o-mini` for chat, vision
captioning, and summarization; `text-embedding-3-small` for embeddings), at
publicly listed rates. These are modeled, not measured — instrument them (§9)
and replace these numbers with real ones.

**Per chat message** (query-rewrite call + retrieval + generation over top-K
chunks): roughly **$0.002**. Embedding the query is negligible.

**Per document ingested:**
- Native-text PDF, ~100 pages: embeddings plus one summarization call ≈
  **$0.005**.
- **Fully scanned PDF, ~100 pages:** every page goes through `gpt-4o-mini`
  vision captioning (`apps/worker/src/ingestion/extractors/pdf.ts`) ≈
  **$0.10–$0.30**. This is the dominant variable cost in the product and the
  only one that can be abused.

**Pro at $19/mo:**
- Fully-utilized worst case: 1,500 messages ≈ $3, plus ingestion, plus a share
  of the fixed DigitalOcean bill. Gross margin comfortably above **80%**.
- Realistic utilization (assume 15–25% of message cap): AI COGS well under
  **$1.50/user/month**. Margin is not the problem.

**The two real cost risks:**

1. **Free-tier scanned-PDF abuse.** Under the recommended free tier, a signup
   could ingest 15 large scanned documents for a few dollars of our money and
   never convert. Mitigation: cap *pages captioned via vision* per free account
   (a separate, cheaper meter than storage), and require a verified email before
   the first ingestion job is enqueued. Both are small backend changes and
   should land before any paid traffic.
2. **Postgres growth.** Each 1536-dim embedding plus chunk text is ~7 KB. A
   power user near the Pro ceiling can hold tens of megabytes of vectors. At
   scale this makes managed Postgres — not OpenAI — the largest line item.
   Watch it from the first month; it is a pricing input, not just an ops one.

**Implication for pricing:** COGS does not constrain us. We can afford to be
generous on documents and storage, which is exactly what §6 recommends. Meter
messages, meter vision pages, stop metering the things that are cheap and that
gate our own demo.

---

## 8. Channels and the 90-day launch sequence

Ordered by expected return for a pre-launch product with no budget and no data.

### Tier 1 — founder-led, in the communities that already exist

The only channel that reliably works pre-PMF. Not posting links — participating,
answering real questions, and mentioning the product when it is genuinely the
answer.

- **APMP** (proposal management) chapters and forums, **Grant Professionals
  Association**, r/grantwriting, r/nonprofit, r/consulting, r/technicalwriting.
- LinkedIn, where freelance grant and proposal writers actually congregate and
  post. One useful post per week beats ten promotional ones.
- Target: **20 recorded conversations with real grant/proposal writers** before
  spending a dollar on acquisition. Not surveys — calls or long DMs, where you
  ask what they do today and what it costs them when they get a requirement
  wrong.

### Tier 2 — launch surfaces, once the product survives Tier 1 feedback

- **Show HN.** The technical story is genuinely interesting and honest: hybrid
  pgvector + tsvector retrieval, per-chunk highlight rectangles mapped back to
  the page, RLS on `document_chunks`, and a deliberate product stance on
  surfacing source disagreement. Lead with the engineering, not the pitch.
- **Product Hunt**, timed after the segment landing pages exist.
- Both are one-day spikes that mostly attract the wrong audience. Value them for
  the backlinks and the feedback, not the signups. Do not build the plan around
  them.

### Tier 3 — content and answer-engine optimization

Slow, compounding, and well-suited to this product. The homepage JSON-LD comment
already anticipates AI answer engines; lean into it.

- Comparison pages: *TryDocChat vs NotebookLM*, *vs ChatPDF*, *vs uploading a
  PDF to ChatGPT*. Write them honestly — say plainly where NotebookLM is the
  better choice. Honest comparisons outrank and outconvert defensive ones, and
  this audience punishes overclaiming.
- Job-shaped long-tail: "how to build a compliance matrix from an RFP", "how to
  check a grant narrative against the funder's solicitation", "how to find
  contradictions between an RFP and its amendments."
- Structure every page for extraction — clear question headings, direct answers,
  existing JSON-LD — so answer engines can quote us.

### Tier 4 — lifecycle email

Currently impossible (no email infrastructure). Once built, in priority order:
1. **Limit-hit email**, triggered by `403 LimitExceeded` with the `limitType`
   already in the response body. Highest-intent message in the product.
2. **Ingestion-complete email** — ingestion is asynchronous and sometimes slow;
   people leave the tab. `PRODUCT.md` Principle 5 ("respect the wait") points
   straight at this. It is both a UX fix and a re-engagement channel.
3. Day-1 activation nudge for signups who never uploaded.

### Explicitly not doing yet

Paid search (we would bid against better-funded clones with no conversion data),
affiliates, and any outbound sales motion. Revisit paid only once we know
activation rate and rough LTV.

### The 90 days

**Days 1–30 — make it measurable and make it honest.**
Instrument the funnel (§9). Fix the free-tier caps (§6). Resolve the $18.99/$19
split. Add email verification + a vision-page meter before ingestion. Ship a
waitlist/email capture on the landing page. Run the 20 discovery conversations.
No public launch this month.

**Days 31–60 — sharpen and soft-launch.**
Ship `/for/grant-writers`. Rewrite the hero around the disagreement pillar. Ship
the limit-hit and ingestion-complete emails. Invite 30–50 people from the
discovery conversations directly and watch, per user, whether they reach a cited
answer. Fix whatever breaks. This cohort is the entire point of the quarter.

**Days 61–90 — public launch.**
Show HN and Product Hunt. Publish the first three comparison pages and three
job-shaped articles. Turn on annual billing and the Practice tier. Hold the
first read of the §9 metrics against the targets below.

---

## 9. Instrumentation — the blocker

**We currently cannot run any of the above,** because we cannot see anything. No
analytics library appears anywhere in the codebase. Every decision in this
document becomes guesswork without this, so it is task one, not a follow-up.

Recommend **PostHog** (generous free tier, product analytics + session replay +
feature flags in one, self-hostable if document-confidentiality concerns
escalate). Instrument the web client, and emit server-side events from the API
for anything the client cannot see — ingestion outcomes and entitlement
rejections especially.

**The events that matter**, mapped to code paths that already exist:

| Event | Where | Why it matters |
|---|---|---|
| `signup_completed` | Clerk webhook | Top of funnel |
| `document_upload_started` / `_failed` | `POST /documents` | Catches the file-size rejection leak |
| `ingestion_completed` / `_failed` + duration | worker | Ingestion is the biggest drop-off risk in the product |
| `first_message_sent` | chat SSE | Activation precursor |
| `first_cited_answer_received` | chat SSE | **The activation event** |
| `citation_clicked` | web | Proves the differentiator is used, not just shipped |
| `multi_document_conversation_started` | `POST /conversations` | Proves the *wedge* is used |
| `limit_exceeded` (with `limitType`) | `EntitlementsService` | Tells us which cap actually drives upgrades |
| `checkout_started` / `subscription_activated` | Stripe webhook | Conversion |

**Define activation now, before data exists:** a user is activated when they
receive **their first cited answer from an uploaded document within their first
session**. Everything in §8 optimizes that number. Track **time-to-first-cited-
answer (TTFCA)** as the headline product metric — it collapses upload friction,
ingestion latency, and first-answer quality into one number the whole team can
move.

**Targets for day 90.** These are planning hypotheses to be tested, not
forecasts, and they are deliberately modest:

- Activation (signup → first cited answer, session 1): **≥ 40%**
- TTFCA median: **< 5 minutes**
- Free → Pro conversion within 30 days of signup: **≥ 3%**
- 20 discovery conversations completed, ≥ 10 with the grant/proposal segment
- First 10 paying customers

Ten paying customers who fit the wedge is a better day-90 outcome than 1,000
signups who don't. Optimize for the former.

---

## 10. Objections and trust

For the beachhead segment, **document confidentiality is objection number one**
and it will come up in the first conversation. Unreleased solicitations,
client-confidential proposals, and pre-award budget material are not casual
uploads.

What we can say truthfully today, from the live privacy policy: documents are
stored encrypted, they are not used to train anyone's models, OpenAI processes
content only as needed to answer the user's own questions under its own
data-processing terms, and `document_chunks` is protected by row-level security
at the database. That is a genuinely respectable posture and it is already
written in plain language — which is itself a differentiator in this category.

What to add, cheapest first:

1. **A `/security` page** stating the above plainly, plus subprocessors, data
   location, and the retention/deletion story. One page, one day of work, removes
   the most common reason not to sign up.
2. **Self-serve document deletion that provably purges blobs, chunks, and
   embeddings** — and say so on that page.
3. **A short standard DPA** available on request. Required the moment anyone
   uploads client material under their own confidentiality obligations.
4. SOC 2 only if and when up-market demand justifies it. Not now.

Second objection: **"why not just use ChatGPT/NotebookLM?"** Answer it head-on in
a comparison page rather than pretending the question isn't being asked. The
honest answer — they're excellent, and if you're reading one document casually
you should use them; we're built for when you have to defend what you wrote —
converts better in this segment than any claim of superiority.

---

## 11. Risks, and what would change the plan

| Risk | Severity | Response |
|---|---|---|
| NotebookLM or ChatGPT ships per-page citations with conflict surfacing | High | Our defense is depth in one workflow, not the feature. Move toward compliance-matrix / requirement-traceability output that a general assistant will not build. |
| Grant/proposal wedge doesn't respond | High | Detectable cheaply in the 20 discovery calls, *before* the build. Pivot to policy/regulatory analysts (segment 2) before spending on channel. |
| Ingestion latency or failure kills activation | High | Currently invisible. §9 makes it visible; ingestion-complete email de-risks the wait. |
| A public hallucination/miscitation incident | High | Our entire pitch is trust, so this is existential. Keep the inference-marking behavior conservative; if grounding weakens under real load, `PLAN.md` already names the two fixes — add a reranker first, then consider moving generation to Claude while keeping OpenAI embeddings. |
| Free-tier vision-captioning abuse | Medium | Vision-page meter + email verification before first ingestion (§7). |
| Single AI provider dependency | Medium | Retrieval/generation split is already isolated for exactly this. No action now. |
| SEO cold start against established clones | Medium | Don't depend on it for 90 days. Tier 1 and Tier 2 carry the quarter. |

**Kill / pivot criteria, assessed at day 90:**
- Activation below 20% → the product has a funnel problem, not a marketing
  problem. Stop all channel work and fix the first-run experience.
- Fewer than 3 paying customers from the beachhead → the wedge is wrong. Test
  segment 2 before concluding the product is wrong.
- Three or more unprompted inbound requests for shared team workspaces → that is
  the pull signal. Build the Team tier then, and not before.

---

## 12. What to build for GTM, in order

Ranked by GTM value per unit of engineering effort. None of this is large.

1. **PostHog + the event list in §9.** Nothing else can be evaluated without it.
2. **Fix free-tier caps** — file size to 25 MB, documents to 15, storage to
   500 MB, messages to 30 (`packages/db/prisma/seed.ts` + a migration).
3. **Email verification + vision-page meter before first ingestion.** Spend
   protection ahead of any traffic.
4. **Transactional email** (Resend or Postmark): ingestion-complete, limit-hit,
   day-1 nudge.
5. **`/for/grant-writers` landing page** and the hero rewrite around the
   disagreement pillar.
6. **`/security` page** and verifiable document deletion.
7. **Annual billing + the Practice tier** — two Stripe price objects and a
   pricing-page column.
8. **Comparison pages** (`/vs/notebooklm`, `/vs/chatpdf`), structured for
   answer-engine extraction.
9. Waitlist/email capture on the landing page — worth doing in week one even
   though it's small.

Items 1–3 should land before any public launch activity. They are the difference
between a launch we can learn from and a launch we can only feel good about.

---

## 13. Decisions needed from the founder

1. **Do we accept the narrowing to grant/proposal writers as the beachhead?**
   Everything downstream — copy, channels, the first landing page — depends on
   this one answer. If the answer is no, say which segment instead; "all three"
   is the one answer that fails.
2. **Do we accept the free-tier restructure** (generous on documents, tight on
   messages)? It reverses the current meter and requires a migration.
3. **$19 or $18.99, and do we ship the $49 Practice tier at launch?**
4. **Is the founder willing to run 20 discovery conversations personally in the
   next 30 days?** Nothing in Tier 1 works without this, and no amount of
   engineering substitutes for it.
5. **How much runway are we funding this quarter with?** The plan above assumes
   roughly zero paid acquisition and founder time as the primary input. If
   there's a budget, the sequencing changes — but not before we have an
   activation number.

---

*This document contains no customer data, testimonials, usage metrics, or
benchmarks, because none exist yet. Every number in §7 is a modeled estimate from
published API rates, and every number in §9 is a target to test — not a result.
Replace them with measurements as soon as §12 item 1 ships.*
