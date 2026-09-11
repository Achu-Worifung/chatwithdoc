import type { Metadata } from 'next';
import { ApparatusRule, Reveal } from '../_components/landing/primitives';
import { SiteFooter, SiteHeader } from '../_components/landing/site-chrome';
import { PlanEditions } from './pricing-client';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Free plan with 5 documents and 50 messages a month, or Pro at $18.99/mo for 200 documents, ' +
    '10GB of storage, and 2,000 messages a month.',
  alternates: {
    canonical: '/pricing',
  },
  openGraph: {
    url: '/pricing',
    title: 'TryDocChat Pricing',
    description:
      'Free plan with 5 documents and 50 messages a month, or Pro at $18.99/mo for 200 documents, ' +
      '10GB of storage, and 2,000 messages a month.',
  },
};

/** What is identical on every plan — the shared base text under the apparatus of limits. */
const IN_EVERY_EDITION: { label: string; reading: string }[] = [
  {
    label: 'Formats',
    reading:
      'PDF, Word, PowerPoint, Markdown, HTML, and CSV — read the same way whichever plan you are on.',
  },
  {
    label: 'Citations',
    reading: 'Every claim in an answer keyed to the document and the page it was drawn from.',
  },
  {
    label: 'Ingestion',
    reading: 'Documents are processed in the background; ask as soon as they are ready.',
  },
  {
    label: 'Billing',
    reading: 'Monthly through Stripe. Change or cancel at any time from your account.',
  },
];

export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <SiteHeader />

      <main className="flex-1">
        <section className="mx-auto w-full max-w-6xl px-5 pb-12 pt-14 sm:px-8 md:pb-16 md:pt-20">
          <Reveal>
            <h1 className="max-w-reading font-reading text-[clamp(1.6rem,2.7vw,2.3rem)] leading-[1.32] tracking-[-0.008em] text-ink">
              The text is the same in every edition.
            </h1>
            <p className="mt-4 max-w-measure font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
              What changes is how much you can hold at once — how many documents, how
              much room, how many questions a month. Page-level citations and every
              supported format work the same on the free plan and the paid one.
            </p>
          </Reveal>
        </section>

        <PlanEditions />

        <section className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 md:py-16">
          <div className="md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:gap-x-14">
            <Reveal className="mb-8 md:mb-0 md:sticky md:top-14 md:h-fit">
              <h2 className="text-balance font-reading text-[clamp(1.35rem,2vw,1.75rem)] leading-[1.22] tracking-[-0.01em]">
                In every edition
              </h2>
            </Reveal>
            <Reveal>
              <ul className="max-w-measure space-y-4 font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
                {IN_EVERY_EDITION.map((e) => (
                  <li key={e.label}>
                    <span className="text-ink">{e.label}</span>
                    <span className="mx-2 text-ink-faint">]</span>
                    {e.reading}
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-5 pb-24 pt-4 sm:px-8">
          <Reveal>
            <ApparatusRule />
            <p className="mt-6 max-w-reading font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
              The figures on each edition mirror the limits your account is actually
              held to. Prices are billed by Stripe.
            </p>
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
