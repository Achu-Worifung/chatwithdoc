'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/cn';
import { ApparatusRule, Locator, RubricLabel } from './primitives';
import {
  APPARATUS,
  HERO_QUESTION,
  HERO_READING,
  WITNESSES,
  type LemmaId,
} from './data';

const EASE = [0.16, 1, 0.3, 1] as const;

// useLayoutEffect on the server logs a warning; there is no layout to read there.
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

type AnchorKind = 'lemma' | 'passage';

interface CollationCtx {
  /** Effective lemma: the hovered/focused one, else the pinned one. Never null. */
  active: LemmaId;
  /** The lemma fixed by a click; the reading rests here between hovers. */
  pinned: LemmaId;
  intro: boolean;
  /** Hover / focus scrub — pass null on leave / blur. */
  setHover: (id: LemmaId | null) => void;
  /** Click toggle — fixes the resting lemma. */
  pin: (id: LemmaId) => void;
  register: (kind: AnchorKind, id: string, el: HTMLElement | null) => void;
  requestMeasure: () => void;
}

const Ctx = createContext<CollationCtx | null>(null);
const useCollation = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCollation outside provider');
  return c;
};

interface Leader {
  key: string;
  d: string;
}

export function HeroCollation() {
  const reduced = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const anchors = useRef<Map<string, HTMLElement>>(new Map());
  const frame = useRef<number | null>(null);

  // The first lemma rests open so the mechanism reads without a hover, and the
  // reading returns to it after every hover / blur rather than going inert.
  const [pinned, setPinned] = useState<LemmaId>('share');
  const [hovered, setHovered] = useState<LemmaId | null>(null);
  const active: LemmaId = hovered ?? pinned;
  const [intro, setIntro] = useState(false);
  const [leaders, setLeaders] = useState<Leader[]>([]);

  const target = useRef<{ active: LemmaId; intro: boolean }>({
    active: 'share',
    intro: false,
  });

  const measure = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    // Leaders only make sense in the side-by-side desktop layout; stacked on
    // mobile they draw as long diagonals slashing across the column.
    if (!window.matchMedia('(min-width: 768px)').matches) {
      setLeaders([]);
      return;
    }
    const box = svg.getBoundingClientRect();
    const { active: activeNow, intro: introNow } = target.current;
    const ids: LemmaId[] = introNow ? APPARATUS.map((e) => e.id) : [activeNow];

    const next: Leader[] = [];
    for (const id of ids) {
      const from = anchors.current.get(`lemma:${id}`);
      if (!from) continue;
      const a = from.getBoundingClientRect();
      const x1 = a.right - box.left;
      const y1 = a.top + a.height / 2 - box.top;
      for (const [key, el] of anchors.current) {
        if (!key.startsWith(`passage:${id}:`)) continue;
        const b = el.getBoundingClientRect();
        const x2 = b.left - box.left;
        const y2 = b.top + b.height / 2 - box.top;
        const cx = x1 + Math.max(40, (x2 - x1) * 0.55);
        next.push({
          key,
          d: `M ${x1} ${y1} C ${cx} ${y1}, ${x2 - (x2 - x1) * 0.45} ${y2}, ${x2} ${y2}`,
        });
      }
    }
    setLeaders(next);
  }, []);

  const requestMeasure = useCallback(() => {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      measure();
    });
  }, [measure]);

  // Recompute leader geometry synchronously whenever the target changes, so it
  // does not depend on requestAnimationFrame (throttled in background tabs).
  useIsoLayoutEffect(() => {
    target.current = { active, intro };
    measure();
  }, [active, intro, measure]);

  // Intro choreography: after mount, draw every leader briefly, then release.
  useEffect(() => {
    if (reduced) return;
    setIntro(true);
    const t = setTimeout(() => setIntro(false), 2200);
    return () => clearTimeout(t);
  }, [reduced]);

  useEffect(() => {
    const onResize = () => requestMeasure();
    window.addEventListener('resize', onResize);
    const mq = window.matchMedia('(min-width: 768px)');
    mq.addEventListener('change', onResize);
    const ro = new ResizeObserver(onResize);
    if (sectionRef.current) ro.observe(sectionRef.current);
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void (document as Document & { fonts: FontFaceSet }).fonts.ready.then(requestMeasure);
    }
    requestMeasure();
    return () => {
      window.removeEventListener('resize', onResize);
      mq.removeEventListener('change', onResize);
      ro.disconnect();
    };
  }, [requestMeasure]);

  const register = useCallback(
    (kind: AnchorKind, id: string, el: HTMLElement | null) => {
      const key = `${kind}:${id}`;
      if (el) anchors.current.set(key, el);
      else anchors.current.delete(key);
    },
    [],
  );

  const pin = useCallback((id: LemmaId) => setPinned(id), []);

  const ctx = useMemo<CollationCtx>(
    () => ({ active, pinned, intro, setHover: setHovered, pin, register, requestMeasure }),
    [active, pinned, intro, pin, register, requestMeasure],
  );

  const introVariant = (delay: number) =>
    reduced
      ? {}
      : {
          initial: { y: 10 },
          animate: { y: 0 },
          transition: { duration: 0.5, ease: EASE, delay },
        };

  return (
    <Ctx.Provider value={ctx}>
      <section
        ref={sectionRef}
        aria-labelledby="hero-reading"
        className="relative mx-auto grid w-full max-w-6xl grid-cols-1 gap-x-4 px-5 pb-20 pt-9 sm:px-8 md:grid-cols-[2.25rem_minmax(0,34rem)_minmax(0,20rem)] md:justify-center md:gap-x-12 md:pb-24 md:pt-14"
      >
        <LineRail count={16} />

        {/* Reading + apparatus */}
        <div className="min-w-0">
          <motion.p
            {...introVariant(0)}
            className="font-chrome text-[0.875rem] leading-relaxed text-ink-soft"
          >
            <span className="text-ink-faint">Asked&thinsp;·&thinsp;</span>
            {HERO_QUESTION}
          </motion.p>

          <motion.h1
            id="hero-reading"
            {...introVariant(0.12)}
            className="mt-4 font-reading text-[clamp(1.6rem,2.7vw,2.3rem)] leading-[1.32] tracking-[-0.008em] text-ink"
          >
            {HERO_READING.map((seg, i) =>
              seg.lemma ? (
                <Lemma key={i} id={seg.lemma}>
                  {seg.text}
                </Lemma>
              ) : (
                <span key={i}>{seg.text}</span>
              ),
            )}
          </motion.h1>

          <motion.div
            {...introVariant(0.24)}
            className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3"
          >
            <Link
              href="/sign-up"
              className="inline-flex items-center bg-ink px-5 py-2.5 font-chrome text-sm font-medium tracking-wide text-paper transition-colors hover:bg-rubric focus-visible:bg-rubric"
            >
              Get started free
            </Link>
            <Link
              href="/pricing"
              className="font-chrome text-sm text-ink underline decoration-rule decoration-1 underline-offset-4 transition-colors hover:text-rubric hover:decoration-rubric"
            >
              See pricing
            </Link>
          </motion.div>

          <motion.div {...introVariant(0.36)} className="mt-10">
            <ApparatusRule />
          </motion.div>

          <RubricLabel className="mt-3 block">Apparatus</RubricLabel>
          <ol className="mt-3.5 space-y-4">
            {APPARATUS.map((entry, i) => (
              <ApparatusEntryRow key={entry.id} entry={entry} order={i} />
            ))}
          </ol>
        </div>

        {/* Witnesses */}
        <div className="mt-14 min-w-0 md:col-start-3 md:mt-0">
          <RubricLabel className="block">Witnesses</RubricLabel>
          <p className="mt-1.5 font-reading text-[0.8125rem] italic leading-snug text-ink-faint">
            An illustrative collation — the sources below are synthetic.
          </p>
          <div className="mt-3 space-y-3">
            {WITNESSES.map((w, i) => (
              <WitnessCard key={w.siglum} witness={w} order={i} />
            ))}
          </div>
        </div>

        {/* Leader lines */}
        <svg
          ref={svgRef}
          className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible md:block"
          aria-hidden
        >
          {leaders.map((l) => (
            <motion.path
              key={l.key}
              d={l.d}
              fill="none"
              stroke="var(--rubric)"
              strokeWidth={1.25}
              initial={{ opacity: 0 }}
              animate={{ opacity: intro ? 0.38 : 0.7 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.35, ease: EASE }}
            />
          ))}
        </svg>
      </section>
    </Ctx.Provider>
  );
}

function LineRail({ count }: { count: number }) {
  const { active, intro } = useCollation();
  const idx = intro ? -1 : APPARATUS.findIndex((e) => e.id === active);
  return (
    <div
      aria-hidden
      className="hidden h-fit select-none flex-col items-end gap-[0.62rem] pt-[3.1rem] md:flex"
    >
      <span className="rubric-label mb-1 [writing-mode:vertical-rl] [text-orientation:mixed]">
        Line
      </span>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn(
            'tnum text-[0.625rem] leading-none tabular-nums transition-colors',
            idx >= 0 && i === idx + 4 ? 'text-rubric' : 'text-ink-faint/60',
          )}
        >
          {(i + 1) * 5}
        </span>
      ))}
    </div>
  );
}

function Lemma({ id, children }: { id: LemmaId; children: React.ReactNode }) {
  const { active, pinned, intro, setHover, pin, register, requestMeasure } = useCollation();
  const ref = useRef<HTMLButtonElement>(null);
  const entry = APPARATUS.find((e) => e.id === id);
  const on = active === id || intro;

  useIsoLayoutEffect(() => {
    register('lemma', id, ref.current);
    requestMeasure();
    return () => register('lemma', id, null);
  }, [id, register, requestMeasure]);

  return (
    <button
      ref={ref}
      type="button"
      // No aria-label: the accessible name comes from the phrase itself, so the
      // h1 still reads as one clean sentence. aria-pressed tracks the real
      // (click-driven) pin; hover / focus only preview.
      aria-pressed={pinned === id}
      aria-controls={`app-entry-${id}`}
      onMouseEnter={() => setHover(id)}
      onMouseLeave={() => setHover(null)}
      onFocus={() => setHover(id)}
      onBlur={() => setHover(null)}
      onClick={() => pin(id)}
      className={cn(
        // inline (not the button default inline-block) so the phrase flows and
        // wraps as running text; text-align:inherit stops it self-centring.
        'relative inline cursor-pointer border-0 bg-transparent p-0 font-reading text-inherit [text-align:inherit] transition-colors',
        'underline decoration-1 underline-offset-[0.2em]',
        on ? 'text-ink decoration-rubric' : 'decoration-ink-faint/70',
      )}
    >
      {children}
      <sup
        aria-hidden
        className="siglum ml-[1.5px] text-[0.52em]"
        style={{ verticalAlign: '0.5em' }}
      >
        {entry?.unsupported ? '†' : (entry?.readings[0]?.siglum ?? '·')}
      </sup>
    </button>
  );
}

function ApparatusEntryRow({
  entry,
  order,
}: {
  entry: (typeof APPARATUS)[number];
  order: number;
}) {
  const { active, intro, setHover } = useCollation();
  const reduced = useReducedMotion();
  const on = active === entry.id || intro;

  return (
    <motion.li
      id={`app-entry-${entry.id}`}
      initial={reduced ? false : { y: 8 }}
      animate={reduced ? undefined : { y: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay: 0.3 + order * 0.08 }}
      onMouseEnter={() => setHover(entry.id)}
      onMouseLeave={() => setHover(null)}
      className="grid grid-cols-[2ch_1fr] gap-x-3 font-reading text-[0.9375rem] leading-snug"
    >
      <span
        className={cn(
          'tnum pt-[0.15rem] text-[0.6875rem] transition-colors',
          on ? 'text-rubric' : 'text-ink-faint',
        )}
      >
        {String(order + 1).padStart(2, '0')}
      </span>
      <span className="text-ink-soft">
        <span className="text-ink">{entry.lemma}</span>
        <span className="mx-1.5 text-ink-faint">]</span>
        {entry.unsupported ? (
          <span className="italic text-ink-faint">
            ⟨ no witness — {entry.unsupported.note} ⟩
          </span>
        ) : (
          entry.readings.map((r, i) => (
            <span key={i}>
              {i > 0 && <span className="mx-1 text-ink-faint">:</span>}
              {r.text}{' '}
              {r.siglum && r.page != null && <Locator siglum={r.siglum} page={r.page} />}
            </span>
          ))
        )}
      </span>
    </motion.li>
  );
}

function WitnessCard({
  witness,
  order,
}: {
  witness: (typeof WITNESSES)[number];
  order: number;
}) {
  const { active, intro, setHover, register, requestMeasure } = useCollation();
  const reduced = useReducedMotion();
  const passageRef = useRef<HTMLSpanElement>(null);
  const citedId = witness.lines.find((l) => l.cite)?.cite ?? null;
  const on = (citedId && active === citedId) || intro;
  const lit = citedId ? active === citedId || intro : false;

  useIsoLayoutEffect(() => {
    if (!citedId) return;
    const key = `${citedId}:${witness.siglum}`;
    register('passage', key, passageRef.current);
    requestMeasure();
    return () => register('passage', key, null);
  }, [citedId, witness.siglum, register, requestMeasure]);

  return (
    <motion.article
      initial={reduced ? false : { y: 10 }}
      animate={reduced ? undefined : { y: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay: 0.34 + order * 0.08 }}
      onMouseEnter={() => citedId && setHover(citedId)}
      onMouseLeave={() => setHover(null)}
      className={cn(
        'border bg-paper-raised p-4 transition-[border-color,transform] duration-300',
        on ? 'border-ink' : 'border-rule',
      )}
      style={reduced ? undefined : { transform: on ? 'translateY(-2px)' : 'translateY(0)' }}
    >
      <header className="mb-2 flex items-baseline justify-between gap-3">
        <span className="siglum text-[1.05rem]">{witness.siglum}</span>
        <span className="rubric-label !tracking-siglum">{witness.kind}</span>
      </header>
      <h3 className="font-reading text-[0.9375rem] font-medium leading-snug text-ink">
        {witness.title}
      </h3>
      <p className="mt-2 font-reading text-[0.8125rem] leading-relaxed text-ink-soft">
        {witness.lines.map((line, i) =>
          line.cite ? (
            <span
              key={i}
              ref={passageRef}
              className="box-decoration-clone bg-gradient-to-r from-rubric-wash to-rubric-wash bg-no-repeat transition-[background-size] duration-500 ease-apparatus"
              style={{ backgroundSize: lit ? '100% 100%' : '0% 100%' }}
            >
              {line.text}{' '}
            </span>
          ) : (
            <span key={i}>{line.text} </span>
          ),
        )}
      </p>
      <footer className="mt-2.5 text-[0.6875rem]">
        <Locator siglum={witness.siglum} page={witness.page} />
      </footer>
    </motion.article>
  );
}
