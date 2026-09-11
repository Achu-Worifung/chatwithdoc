import Link from 'next/link';
import { ApparatusRule, Locator, Reveal } from './primitives';
import { FORMATS, PLAN_READINGS, STEPS } from './data';

/**
 * Section frame with a marginal heading — the title sits in a narrow left
 * column like the running head of a critical edition, content to the right.
 */
function Shell({
  heading,
  children,
  className,
}: {
  heading: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`mx-auto w-full max-w-6xl px-5 sm:px-8 ${className ?? ''}`}>
      <div className="md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:gap-x-14">
        <Reveal className="mb-8 md:mb-0 md:sticky md:top-14 md:h-fit">
          <h2 className="text-balance font-reading text-[clamp(1.35rem,2vw,1.75rem)] leading-[1.22] tracking-[-0.01em]">
            {heading}
          </h2>
        </Reveal>
        <div>{children}</div>
      </div>
    </section>
  );
}

export function HowItWorks() {
  return (
    <Shell heading="How a collation is made" className="py-12 md:py-16">
      <ol className="max-w-measure">
        {STEPS.map((step, i) => (
          <Reveal
            as="li"
            key={step.lemma}
            delay={i * 0.06}
            className="grid grid-cols-[2ch_1fr] gap-x-4 border-t border-rule py-5 first:border-t-0 first:pt-0"
          >
            <span className="tnum pt-1 text-[0.6875rem] text-ink-faint">
              {String(i + 1).padStart(2, '0')}
            </span>
            <p className="font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
              <span className="font-medium text-ink">{step.lemma}</span>
              <span className="mx-2 text-ink-faint">]</span>
              {step.gloss}
            </p>
          </Reveal>
        ))}
      </ol>
    </Shell>
  );
}

export function Formats() {
  return (
    <Shell
      heading="Every format is admitted as a witness"
      className="py-12 md:py-16"
    >
      <Reveal className="grid grid-cols-2 border-y border-rule sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-rule">
        {FORMATS.map((f) => (
          <div key={f.label} className="border-b border-rule px-4 py-5 lg:border-b-0">
            <span className="siglum text-[1.15rem]">{f.siglum}</span>
            <p className="mt-2 font-chrome text-sm font-medium text-ink">{f.label}</p>
            <p className="mt-1 font-reading text-[0.8125rem] leading-snug text-ink-soft">
              {f.note}
            </p>
          </div>
        ))}
      </Reveal>
    </Shell>
  );
}

export function Disagreement() {
  return (
    <Shell
      heading="When your sources disagree, you see both"
      className="border-y border-rule bg-paper-sunk py-12 md:py-16"
    >
      <div className="grid gap-x-12 gap-y-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Reveal className="max-w-measure font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
          <p>
            TryDocChat’s AI does not quietly reconcile a conflict or pick the
            newer number. It sets the disputed reading as a lemma and lists
            every witness beneath it, each with the page it came from.
          </p>
          <p className="mt-4">
            And when a clause rests on none of them — an inference, an
            arithmetic step — it says so, in the same hand it uses for a
            citation.
          </p>
        </Reveal>

        <Reveal
          delay={0.08}
          className="border border-ink bg-paper p-6 font-reading"
        >
          <p className="mb-3 text-[0.8125rem] italic text-ink-faint">
            A worked example, from synthetic sources.
          </p>
          <p className="text-[1.125rem] leading-snug text-ink">
            roughly a third of the basin’s replenishment
          </p>
          <div className="my-4">
            <ApparatusRule />
          </div>
          <ul className="space-y-3 text-[0.9375rem] text-ink-soft">
            <li className="flex items-baseline justify-between gap-4">
              <span>31% of total recharge, 2019–2023 mean</span>
              <Locator siglum="A" page={14} />
            </li>
            <li className="flex items-baseline justify-between gap-4">
              <span>39%, counting in-lieu deliveries</span>
              <Locator siglum="C" page={31} />
            </li>
            <li className="flex items-baseline justify-between gap-4 italic text-ink-faint">
              <span>the eight-point gap</span>
              <span className="whitespace-nowrap text-[0.8125rem]">⟨ no witness ⟩</span>
            </li>
          </ul>
        </Reveal>
      </div>
    </Shell>
  );
}

export function PlanReadings() {
  return (
    <Shell heading="Two readings, priced plainly" className="py-12 md:py-16">
      <div className="grid gap-6 sm:grid-cols-2">
        {PLAN_READINGS.map((plan) => (
          <Reveal
            key={plan.name}
            delay={plan.lead ? 0.08 : 0}
            className={`flex flex-col border p-6 ${
              plan.lead ? 'border-ink bg-paper-raised' : 'border-rule'
            }`}
          >
            <div className="flex items-baseline justify-between">
              <h3 className="font-reading text-xl text-ink">{plan.name}</h3>
              <p className="font-reading">
                <span className="text-2xl text-ink">{plan.price}</span>{' '}
                <span className="font-chrome text-xs text-ink-faint">{plan.cadence}</span>
              </p>
            </div>
            <ul className="mt-4 space-y-2 border-t border-rule pt-4 font-reading text-[0.9375rem] text-ink-soft">
              {plan.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <Link
              href={plan.cta.href}
              className={`mt-6 inline-flex items-center self-start font-chrome text-sm transition-colors ${
                plan.lead
                  ? 'bg-ink px-5 py-2.5 font-medium text-paper hover:bg-rubric'
                  : 'text-ink underline decoration-rule decoration-1 underline-offset-4 hover:text-rubric hover:decoration-rubric'
              }`}
            >
              {plan.cta.label}
            </Link>
          </Reveal>
        ))}
      </div>
    </Shell>
  );
}

export function ClosingColophon() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 pb-24 pt-8 sm:px-8">
      <Reveal>
        <ApparatusRule />
        <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <p className="max-w-reading font-reading text-[clamp(1.4rem,2.6vw,2rem)] leading-snug tracking-[-0.01em]">
            Read your documents the way a scholar reads a text — with the
            evidence in the margin.
          </p>
          <Link
            href="/sign-up"
            className="inline-flex shrink-0 items-center bg-ink px-5 py-2.5 font-chrome text-sm font-medium tracking-wide text-paper transition-colors hover:bg-rubric"
          >
            Get started free
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
