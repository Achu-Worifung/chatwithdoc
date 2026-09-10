---
version: 1
slug: "app-page-tsx"
primary_target: "app/page.tsx"
related_targets: []
---

# Landing page (`app/page.tsx`)

## Scope & mode

The public marketing landing page — the flagship surface for a full frontend
overhaul. Visitor mode: **Persuade**. A first-time visitor decides whether
ChatWithDoc is trustworthy enough to sign up. This surface establishes the
replacement visual world; pricing, chat, documents, billing, and auth inherit
it in later passes.

## Audience, job, action

- **Audience:** researchers/academics, knowledge workers/consultants, and
  students who work with their own documents and need answers they can trace.
- **Job on this page:** understand what ChatWithDoc does, believe that its
  answers are verifiable (not confident guesses), and start.
- **Primary action:** "Get started free" → `/sign-up`. Secondary: "See
  pricing".
- **Proof available:** the citation/streaming mechanism itself, real plan
  facts (Free 5 docs / 50 msgs; Pro $19 / 200 docs / 10 GB / 2,000 msgs),
  supported formats, the async ingestion flow. Labeled-synthetic source
  documents may be authored at full fidelity. **No** customers, testimonials,
  logos, benchmarks, or usage counts — pre-launch; do not fabricate them.

## Constraints

- Name "ChatWithDoc" is fixed. Existing plain-spoken voice is kept.
- Motion via Framer Motion (`motion`). Aceternity-class components as a
  toolkit, not the literal dark-neon template look.
- Stack: Next 15 / React 19 / Tailwind v3. `prefers-reduced-motion` honored;
  content visible without JS/motion.
- Copy and structure are open ("nothing is sacred").

## Direction contract

<!-- Development-only. Never copied into source, DOM, metadata, or any served artifact. -->

**THESIS.** The answer is a *collated text*: every phrase carries the exact
document and page it was drawn from, and where sources disagree the page
shows both readings. It refuses the category default — a dark hero, a
gradient headline, a floating chat bubble, spotlight/beam chrome — and the
minimal-white-input-box opposite.

**OWN-WORLD.** The critical-edition apparatus. Cool stone-grey ground
(`#E7E7E2`), near-black ink (`#1A1A17`), one accent: rubric red (`#9E2B25`)
used *only* for sigla, locators, and line-keys — never decoration. EB
Garamond for the reading and small-cap sigla (the working face of the
apparatus-criticus tradition, and it carries true small caps the system
needs); Archivo for chrome, labels, line numbers, buttons, with tabular
lining figures. Components: the bracketed *lemma*, the *witness citation*
(`siglum` + page as one inseparable small-cap mark), the *apparatus entry*
(`lemma ] reading` sig `: reading` sig), a bold horizontal apparatus rule,
a margin line-number rail every element registers against, the *conspectus
siglorum* legend. Hairlines only — no shadow, gradient, glass, or glow.
Regions wear plain names: READING, APPARATUS, WITNESSES, LINE. Absence is
drawn: an unsupported claim shows an explicit empty bracket. Citation state
(live / pending / superseded) is typographic — weight, dagger, strike —
never colored. Color strategy: Restrained.

**STORY.** The visitor sees one question resolve into a collated answer whose
every clause is pinned to a real page; understands that the machine will not
assert what it cannot cite; believes verification is one glance, not an act
of faith; and clicks "Get started free".

**FIRST VIEWPORT.** Two columns over the stone ground, line-number rail down
the far left margin. Left column (~58%): a small-caps kicker (READING); the
headline set as a collated reading, ~2 phrases wrapped as bracketed lemmas
with red superscript locators; one line of subhead; the primary action
"Get started free" (solid ink) + "See pricing" (underlined), left-aligned;
then a bold apparatus rule that draws left-to-right on load; beneath it the
APPARATUS register — 3 entries, each `lemma ]` then a red `siglum p.__`,
staggering up with the rule. Right column (~42%, WITNESSES): three stacked
labeled-synthetic source documents, each headed by its siglum; as each
apparatus entry lands, the matching passage in the matching document
highlights and a thin red leader line connects entry → source, then fades.
Header row above both: wordmark left, nav right (Pricing / Sign in).

**FORM.** The textual variorum / apparatus criticus — candidate #5 of the
ranked grounded list. Seed key `75d17238` (direction scope, persuade mode,
assigned). Code-led build: no image generation in this environment, so no
comp; ambition rides in this block and the signature interaction. Signature
interaction: hovering/focusing any bracketed lemma expands its apparatus
entry, lifts its witness, highlights the exact passage, and draws the red
leader line — scrubbing the reading walks the apparatus.

**FINISH.** unreviewed and undocumented is unfinished; this build ends with
the finish review, the verdict, DESIGN.md, and every shipping raster
carrying its provenance

## Memorable moment

The synchronized reveal: the apparatus rule drawing across while cited
passages light up in the source documents and red leader lines stitch each
claim to its page — the mechanism dramatized in the first viewport, not
described.

## Unresolved

- Whether later surfaces (chat, documents) adopt the full apparatus register
  or a compressed variant — decided when those passes run.
- Exact labeled-synthetic source documents to author for the hero (subject
  matter, ~3 of them).
