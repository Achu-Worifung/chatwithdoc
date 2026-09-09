---
name: ChatWithDoc
description: Chat with your documents and verify every answer against the exact page it came from.
colors:
  paper: "#e7e7e2"
  paper-sunk: "#deded7"
  paper-raised: "#efefea"
  ink: "#1a1a17"
  ink-soft: "#56564d"
  ink-faint: "#63635a"
  rule: "#c3c3b8"
  rubric: "#9e2b25"
  rubric-wash: "rgba(158, 43, 37, 0.1)"
typography:
  display:
    fontFamily: "EB Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "clamp(1.6rem, 2.7vw, 2.3rem)"
    fontWeight: 400
    lineHeight: 1.32
    letterSpacing: "-0.008em"
  headline:
    fontFamily: "EB Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "clamp(1.35rem, 2vw, 1.75rem)"
    fontWeight: 400
    lineHeight: 1.22
    letterSpacing: "-0.01em"
  title:
    fontFamily: "EB Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "normal"
  body:
    fontFamily: "EB Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "normal"
    fontFeature: "'kern' 1, 'liga' 1, 'onum' 1"
  body-prose:
    fontFamily: "EB Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
  body-apparatus:
    fontFamily: "EB Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.4
  body-fine:
    fontFamily: "EB Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.14em"
  action:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.025em"
  siglum:
    fontFamily: "EB Garamond, Iowan Old Style, Palatino Linotype, Palatino, Georgia, serif"
    fontWeight: 400
    letterSpacing: "0.06em"
    fontFeature: "'smcp' 1, 'c2sc' 1"
  numeric:
    fontFamily: "Archivo, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontFeature: "'tnum' 1, 'lnum' 1"
rounded:
  none: "0"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  gutter: "1.25rem"
  gutter-wide: "2rem"
  section: "3rem"
  section-wide: "4rem"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.action}"
    rounded: "{rounded.none}"
    padding: "0.625rem 1.25rem"
  button-primary-hover:
    backgroundColor: "{colors.rubric}"
    textColor: "{colors.paper}"
  link-underlined:
    textColor: "{colors.ink}"
    typography: "{typography.action}"
  link-underlined-hover:
    textColor: "{colors.rubric}"
  card-witness:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.none}"
    padding: "1rem"
  card-plan-lead:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.none}"
    padding: "1.5rem"
  apparatus-rule:
    backgroundColor: "{colors.ink}"
    height: "2px"
    width: "100%"
  region-label:
    textColor: "{colors.ink-faint}"
    typography: "{typography.label}"
---

# Design System: ChatWithDoc

Scope note: this system was carbonized from the marketing landing page, the first
surface of a replacement visual world. Tokens, the two-face type system, the
hairline/tonal depth model, rectilinear shapes, the rubric color law, and the
apparatus citation vocabulary (`lemma ] reading` + locator) are **reusable** and
should carry into pricing, chat, documents, and auth. The hero collation
component, the leader-line mechanism, the line-number rail, and the marginal-heading
section frame are **landing-specific** so far; later passes decide whether those
surfaces adopt the full apparatus register or a compressed variant.

## Overview

**Creative North Star: "The Variorum"**

The page is built as a critical edition of a text: a printed apparatus criticus,
where every phrase of the answer carries the exact document and page it was drawn
from, and where sources disagree both readings are set side by side. The mood is
scholarly, quiet, and exact — a cool stone-grey leaf of paper, near-black ink, and
a single rubric red used the way a real edition uses red: for sigla and locators,
never for emphasis or decoration. Nothing floats. There are no shadows, no
gradients, no glass, no glow. Depth is three tones of paper and hairline rules.

The layout reads like a scholar's page: a running head at the top, a line-number
rail down the far-left margin, section titles set in a narrow marginal column, and
the body held to a book measure. The type does the persuading — an old-style
garalde for the reading and true small-cap sigla, a grotesque for the furniture
(labels, line numbers, buttons, plan facts) with tabular lining figures. The
signature is the hero "collation": a worked answer whose bracketed phrases are
lemmas keyed to a live apparatus and three synthetic source cards, stitched
together on load by thin red leader lines.

Confirmed rejections: the category's dark hero, the gradient headline, the
floating chat bubble, spotlight/beam chrome, and the opposite reflex of a bare
white input box on an empty page. No big-display billboard type. No colored
fills or borders at rest. No card grid of icon + heading + text as page structure.

**Key Characteristics:**
- Cool stone paper (`#e7e7e2`), near-black ink, one rubric red — restrained.
- Two faces: EB Garamond for the reading and sigla; Archivo for all chrome.
- Hairlines and tonal paper only; zero shadows anywhere in the build.
- Every corner is square (0 radius), everywhere.
- Rubric red is provenance and live interaction state — never decoration.
- Absence is drawn: an unsupported claim shows an explicit empty bracket and a dagger.

## Colors

A near-monochrome stone-and-ink palette with one reserved red. Every value is a
CSS custom property on `:root` in `app/globals.css`; Tailwind maps them 1:1.

### Primary
- **Rubric Red** (`#9e2b25`): The apparatus's one color. Used only for (1) *provenance
  marks* — sigla, page locators, the active line-number key, leader-line strokes,
  and the passage-highlight wash (`rgba(158,43,37,0.1)`) — and (2) *live interaction
  state* — CTA background on hover/focus, link and underline color on hover, the
  active lemma's underline, the `:focus-visible` ring, and the `::selection` wash.
  It is never a fill, border, heading color, or icon color at rest.

### Neutral
- **Stone Paper** (`#e7e7e2`): The page ground. The default `body` background.
- **Sunk Paper** (`#deded7`): A recessed band — the Disagreement section ground and
  the scrollbar track. One step darker than the page, no border needed to read as lower.
- **Raised Paper** (`#efefea`): A lifted panel — witness cards and the featured (Pro)
  plan card. One step lighter than the page; the only "elevation" the system has.
- **Ink** (`#1a1a17`): Primary text, the solid CTA fill, the 2px apparatus rule, and
  the 1px emphasis border on active/featured containers. 12:1+ on any paper tone.
- **Ink Soft** (`#56564d`): Running secondary prose that is meant to be read —
  section body copy, apparatus readings, witness body text (5.97:1 on stone).
- **Ink Faint** (`#63635a`): Apparatus *furniture*, not prose — region labels,
  brackets, line numbers, glosses, the "]" separator, fine-print italics.
- **Rule** (`#c3c3b8`): Every hairline — section dividers, card borders at rest,
  table divisions, underline decoration on links, and the scrollbar thumb. Always 1px.

### Named Rules
**The Rubric Rule.** Rubric red marks provenance or live interaction, nothing else.
Audit test: freeze the page with no pointer over it — the only red on screen is
sigla, page locators, the one active line-number, and leader lines. Any red fill,
red border, or red heading at rest is a violation.

**The Two Inks Rule.** `ink-soft` and `ink-faint` look almost identical; their roles
are not. `ink-soft` is for text a reader must actually read. `ink-faint` is for
labels, numbers, and marks that frame the text. Never set a paragraph in `ink-faint`.

**The Floor-Token Rule.** `ink-faint` (`#63635a`) clears 4.5:1 only on `paper`
(4.90:1), `paper-raised`, and `paper-sunk` (exactly 4.50:1). It must not be placed
on any ground darker than `paper-sunk`. New surfaces that introduce a darker panel
tint that token from `ink` or the panel hue instead.

## Typography

**Display / Reading Font:** EB Garamond (fallbacks: Iowan Old Style, Palatino
Linotype, Palatino, Georgia, serif) — loaded via `next/font/google` as
`--font-eb-garamond`.
**Chrome / Label Font:** Archivo (fallbacks: ui-sans-serif, system-ui,
-apple-system, Segoe UI, sans-serif) — loaded as `--font-archivo`.

**Character:** A garalde old-style serif carries the reading, the small-cap sigla
(true `smcp`/`c2sc`), and oldstyle figures (`onum`) in body text — the working
face of the apparatus-criticus tradition. Archivo, a neutral grotesque, handles
everything the reader operates or scans rather than reads: labels, line numbers,
page numbers, buttons, plan facts — always with tabular lining figures (`tnum`,
`lnum`) so digits align in columns.

### Hierarchy
- **Display** (Reading, 400, `clamp(1.6rem, 2.7vw, 2.3rem)`, line-height 1.32,
  tracking -0.008em): The hero collated reading (`h1`) and the closing statement
  (which uses a slightly smaller `clamp(1.4rem, 2.6vw, 2rem)`). This is as large as
  type ever gets.
- **Headline** (Reading, 400, `clamp(1.35rem, 2vw, 1.75rem)`, line-height 1.22,
  tracking -0.01em, balanced): Section titles, set in the narrow left marginal
  column.
- **Title** (Reading, 400, ~1.25rem): Plan names. Witness-card and step titles are a
  smaller medium-weight variant (0.9375rem / 500).
- **Body** (Reading, 400, 1.1875rem, line-height 1.6, `onum`): The base. Section
  prose steps down to 1.0625rem; apparatus rows 0.9375rem; witness body and
  fine-print italics 0.8125rem. Measure is held to 68ch (`max-w-measure`) or 38rem.
- **Label** (Archivo, 600, 0.6875rem, tracking 0.14em, UPPERCASE, `ink-faint`): The
  region rubric — APPARATUS, WITNESSES, LINE. Names a region that contains a list or
  card stack; see the Region Rubric rule.
- **Siglum** (Reading, small-caps, tracking 0.06em, `rubric`): A witness's short mark
  (A, B, C, Pdf, Doc). Always rendered as half of a Locator, never bare.
- **Numeric** (Archivo, `tnum`+`lnum`): Line numbers, locator page numbers, plan
  prices — anything that reads as a figure.

### Named Rules
**The Text-Not-Billboard Rule.** Display type tops out around 2.3rem against a
1.1875rem body. The answer is a *text* to be read, not a headline to be shown. Do
not introduce hero type above ~2.3rem or a display weight above 400.

**The Region Rubric Rule.** The uppercase Archivo label names a *region* — a list,
a card stack, a rail. It never sits above a single heading. The world originally
had a fourth rubric, READING, above the `h1`; it was removed as an
eyebrow-above-heading and must not come back. No kickers, no eyebrows.

**The One Locator Rule.** A siglum and its page number are one inseparable mark
(`A 14`), rendered only through the shared `Locator` primitive, so it reads
identically in the apparatus, the witness cards, and the disagreement panel. There
is no API for a bare siglum or a bare page.

## Layout

A single centered column, `max-w-6xl` (72rem), with `1.25rem` gutters that widen to
`2rem` at the `sm` breakpoint. Vertical rhythm is `3rem` section padding, `4rem`
from the `md` breakpoint up; the hero runs a little taller.

**The scholar's page.** Three recurring structural devices:
- **Line-number rail** (hero only): a `2.25rem` far-left margin column of Archivo
  figures counting by fives (5, 10, 15 …), against which every element registers.
  The number nearest the active lemma turns rubric. Desktop only.
- **Marginal heading** (content sections): a `13rem` left column holds the section
  `h2`, which sticks at `top: 3.5rem` while its content scrolls past on the right
  (`md:grid-cols-[13rem_minmax(0,1fr)]`, `gap-x: 3.5rem`). Collapses to stacked on
  mobile.
- **Hero two-column split**: `md:grid-cols-[2.25rem_minmax(0,34rem)_minmax(0,20rem)]`
  — rail, reading+apparatus (~58%), witnesses (~42%) — collapsing to one column
  below `md` (768px), where the witness stack drops below the apparatus.

Density is tight within a group (apparatus entries `0.75–1rem` apart) and generous
between regions. More space sits above a heading than below it. Body measure stays
in the 65–75ch book range.

## Elevation & Depth

**No shadows. Anywhere.** `box-shadow` does not appear in the build. Depth is
communicated two ways only:

1. **Tonal paper layering.** Three ground tones one step apart: `paper-sunk`
   (`#deded7`, recessed band) < `paper` (`#e7e7e2`, page) < `paper-raised`
   (`#efefea`, lifted panel). A raised or sunk region is legible from its tone
   alone; the border is confirmation, not the signal.
2. **Hairline rules.** 1px `rule` (`#c3c3b8`) for dividers and resting borders; 1px
   `ink` to promote a container (active witness card, featured plan); a single 2px
   `ink` horizontal bar — the apparatus rule — as the page's heaviest stroke.

The one motion that reads as lift is the active witness card's `translateY(-2px)` —
a positional nudge, not a shadow.

### Named Rules
**The Hairlines-Only Rule.** Separation and depth come from a 1px rule or a one-step
paper tone change. No shadow, no gradient (the passage-highlight "gradient" is a
flat wash animated by `background-size`, not a visible ramp), no glass, no glow, no
colored `border-left` accent.

## Shapes

Uniformly rectilinear. Every corner is square — `border-radius: 0` is explicit even
on the scrollbar thumb. Borders are 1px hairlines (`rule`) or 1px emphasis (`ink`);
the apparatus rule is 2px `ink` and full-width. No clipping, no masks, no rounded
rectangles standing in for content. The only non-rectangular marks are the SVG
leader-line béziers, drawn at 1.25px in rubric at low opacity.

## Components

### Buttons
- **Shape:** Square (`border-radius: 0`), no border.
- **Primary:** Solid `ink` background, `paper` text, Archivo 0.875rem / 500 with
  `0.025em` tracking, padding `0.625rem 1.25rem` (`px-5 py-2.5`). Inline-flex, not
  full-width. Labels: "Get started free".
- **Hover / Focus:** Background transitions `ink` → `rubric` (`transition-colors`);
  `focus-visible` uses the same rubric fill plus the global 2px rubric outline at
  2px offset. No lift, no shadow.
- **Secondary (underlined link):** No button box. `ink` text, Archivo, with a 1px
  `rule` underline at `0.25em` offset. Hover shifts text and underline to `rubric`.
  Labels: "See pricing".

### Cards / Containers
- **Corner Style:** Square. **Shadow:** none (see Elevation).
- **Witness card:** `paper-raised` background, 1px `rule` border at rest → 1px `ink`
  border + `translateY(-2px)` when its cited lemma is active
  (`transition-[border-color,transform] 300ms`). Padding `1rem`. Header row: small-cap
  `siglum` (~1.05rem) left, an Archivo kind-label (`Journal article`) right at
  `siglum` tracking. Serif title, serif body in `ink-soft`, a `Locator` footer.
- **Plan card:** 1px `rule` border, plain `paper`. The featured plan swaps to 1px
  `ink` border + `paper-raised` background — no other emphasis. Padding `1.5rem`.
  Internal `rule` divider above the feature list.
- **Disagreement panel:** 1px `ink` border on `paper`, sitting inside the
  `paper-sunk` section band. Padding `1.5rem`.

### Navigation
- **Header:** `RunningHead` wordmark left — deliberately the *reading* face (serif,
  uppercase, `0.18em` tracking), as the imprint on an edition's masthead; this is the
  one sanctioned exception to "chrome = Archivo". Nav links right: Archivo 0.875rem,
  `ink-soft`, 1px `rule` underline at `0.25em` offset, hover to `rubric`. Divider is a
  1px `rule` bottom border. No mobile menu — the link set is short and wraps.
- **Footer:** Mirror of the header rule. Copyright in Archivo (0.75rem, uppercase,
  `0.14em` tracking, `ink-faint`); wordmark not repeated. Same underlined link style.

### Line-number Rail (signature, landing)
An `aria-hidden` far-left column of Archivo tabular figures counting by fives, with
a vertical `LINE` rubric at its head. The figure nearest the active lemma turns
`rubric`; all others sit at `ink-faint/60`. Desktop only.

### Hero Collation (signature, landing)
The page's one authored interaction. A collated `h1` reading whose phrases are
**lemmas** — inline `<button>`s (accessible name from the phrase itself,
`aria-pressed` for the pinned state, `aria-controls` to its apparatus entry), each
carrying a rubric small-cap superscript locator (or a `†` when unsupported). Below a
2px apparatus rule sits the **APPARATUS** register: numbered entries reading
`lemma ] reading` + `Locator`, with `:` between competing readings. To the right,
three **WITNESSES** cards. Hovering or focusing a lemma previews it — lights the
matching apparatus entry, raises the matching witness card, sweeps a `rubric-wash`
highlight across the cited passage (`background-size` 0→100%), and draws a thin
rubric leader-line bézier from lemma to passage. Click pins the resting lemma
(default `'share'`); the reading returns there after every hover rather than going
inert. On load, all leaders draw for 2.2s then release. Below `md` the leader lines
are suppressed and the mechanism degrades to the pin/preview highlight.

### Drawn Absence (signature)
An unsupported clause is never hidden. In the reading it takes a `†` superscript
instead of a siglum; in the apparatus it shows `⟨ no witness — <reason> ⟩` in
italic `ink-faint`; in the worked example, `⟨ no witness ⟩` stands where a Locator
would be. Citation state (live / pending / superseded) is expressed
typographically — weight, dagger, strike — and is **never** colored.

## Do's and Don'ts

### Do:
- **Do** keep rubric red to provenance marks (sigla, locators, active line-key,
  leader lines, passage wash) and live interaction state (hover, focus, selection).
- **Do** render every siglum + page through the shared `Locator` primitive as one
  inseparable small-cap mark.
- **Do** convey depth with a one-step paper tone (`#deded7` / `#e7e7e2` / `#efefea`)
  and 1px hairlines; promote a container with a 1px `ink` border, nothing more.
- **Do** set the reading, sigla, and section headings in EB Garamond; set labels,
  line numbers, page numbers, buttons, and plan facts in Archivo with tabular lining
  figures.
- **Do** keep every corner square (`border-radius: 0`).
- **Do** draw absence explicitly — an empty bracket and a dagger — and mark citation
  state with weight or a glyph, never color.
- **Do** animate from an already-legible state: hold text at full opacity and move
  position only; keep the apparatus rule full-width at every frame.
- **Do** theme browser surfaces from the palette (selection = `rubric-wash`, caret
  and focus ring = `rubric`, scrollbar = `rule` on `paper-sunk`).

### Don't:
- **Don't** use rubric red as a fill, a border, a heading color, or an icon color at
  rest, or "for emphasis" anywhere.
- **Don't** place a kicker or eyebrow above a heading; the region rubric labels a
  list or card stack, never a single heading. READING above the `h1` was removed and
  does not return.
- **Don't** add a shadow, gradient, glass blur, glow, or a colored `border-left`.
- **Don't** grow display type past ~2.3rem or use a display weight above 400 — the
  answer is a text, not a billboard.
- **Don't** set body or paragraph copy in `ink-faint`, and don't put `ink-faint` on
  any ground darker than `paper-sunk`.
- **Don't** substitute a Unicode glyph or emoji for an icon. This build ships no icon
  system — its `]`, `⟨ ⟩`, `†`, `:` are typographic content in the reading face. A
  future surface that needs an icon draws it as SVG in one consistent stroke.
- **Don't** give every section its own entrance animation; the hero collation is the
  authored moment. Section reveals are a position-only settle, not a fade-in.
- **Don't** build the page as a grid of same-size icon + heading + text cards.
