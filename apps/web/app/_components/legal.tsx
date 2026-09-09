import type { ReactNode } from 'react';
import { Reveal } from './landing/primitives';

/** The masthead shared by every legal page: title, dek, and an effective date set as a witness note. */
export function LegalHeader({
  title,
  dek,
  effective,
}: {
  title: string;
  dek: string;
  effective: string;
}) {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 pb-10 pt-14 sm:px-8 md:pt-20">
      <Reveal>
        <h1 className="max-w-reading font-reading text-[clamp(1.6rem,2.7vw,2.3rem)] leading-[1.32] tracking-[-0.008em] text-ink">
          {title}
        </h1>
        <p className="mt-4 max-w-reading font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
          {dek}
        </p>
        <p className="mt-3 font-reading text-[0.9375rem] text-ink-faint">
          <span className="text-rubric">&dagger;</span>{' '}
          <span className="italic">
            Effective <span className="tnum not-italic">{effective}</span>
          </span>
        </p>
      </Reveal>
    </section>
  );
}

/** One numbered clause — a rubric locator beside the heading, reading-width prose beneath it. */
export function LegalSection({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <Reveal
      as="div"
      className="border-t border-rule py-8 first:border-t-0 first:pt-0 md:grid md:grid-cols-[6rem_minmax(0,1fr)] md:gap-x-10"
    >
      <p className="mb-2 tnum text-[0.9375rem] text-rubric md:mb-0">&sect; {number}</p>
      <div>
        <h2 className="font-reading text-[1.25rem] leading-snug text-ink">{title}</h2>
        <div className="mt-3 max-w-measure space-y-4 font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
          {children}
        </div>
      </div>
    </Reveal>
  );
}
