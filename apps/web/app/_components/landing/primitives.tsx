'use client';

import { type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/cn';

const EASE = [0.16, 1, 0.3, 1] as const;

const MOTION_TAGS = { div: motion.div, li: motion.li, span: motion.span } as const;
type RevealTag = keyof typeof MOTION_TAGS;

/**
 * Section reveal. Settles from an already-legible state (text stays at full
 * opacity; only position and focus move), once, and does nothing under
 * prefers-reduced-motion.
 */
export function Reveal({
  children,
  as = 'div',
  className,
  delay = 0,
  y = 10,
}: {
  children: ReactNode;
  as?: RevealTag;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const reduced = useReducedMotion();
  const MotionTag = MOTION_TAGS[as];

  if (reduced) {
    const Tag = as;
    return <Tag className={className}>{children}</Tag>;
  }

  return (
    <MotionTag
      className={className}
      initial={{ y }}
      whileInView={{ y: 0 }}
      viewport={{ once: true, margin: '-10% 0px -10% 0px' }}
      transition={{ duration: 0.55, ease: EASE, delay }}
    >
      {children}
    </MotionTag>
  );
}

/** A region rubric — READING / APPARATUS / WITNESSES / LINE. */
export function RubricLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={cn('rubric-label', className)}>{children}</span>;
}

/**
 * A witness citation: siglum and page as one inseparable mark. There is no
 * API to render a bare siglum or a bare page — a locator is always the pair,
 * and every locator on the page routes through here so it reads identically
 * in the apparatus, the witness cards, and the disagreement panel.
 */
export function Locator({ siglum, page }: { siglum: string; page: number }) {
  return (
    <span className="whitespace-nowrap">
      <span className="siglum">{siglum}</span>
      <span className="tnum text-rubric"> {page}</span>
    </span>
  );
}

/**
 * The bold apparatus rule. Fades up on entry — full width at every frame, so a
 * stalled animation never reads as a truncated rule.
 */
export function ApparatusRule({ className }: { className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={cn('w-full bg-ink', className)}
      style={{ height: '2px' }}
      initial={reduced ? false : { opacity: 0.35 }}
      whileInView={reduced ? undefined : { opacity: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, ease: EASE }}
      aria-hidden
    />
  );
}
