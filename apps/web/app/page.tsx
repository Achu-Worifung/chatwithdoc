import { HeroCollation } from './_components/landing/hero-collation';
import {
  ClosingColophon,
  Disagreement,
  Formats,
  HowItWorks,
  PlanReadings,
} from './_components/landing/sections';
import { SiteFooter, SiteHeader } from './_components/landing/site-chrome';

// Static display values only, matching apps/web/app/pricing/page.tsx's
// PRICE_LABEL — actual billing amounts live in Stripe's price objects, not
// enforced or read from here. Kept in sync manually since structured data
// has to be static/server-rendered; this schema is what search engines
// (and eventually AI answer engines) read to describe pricing in results.
const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'TryDocChat',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  description:
    'Upload a document and ask it questions. TryDocChat’s AI retrieves the relevant passages ' +
    'and answers with citations back to the exact page.',
  offers: [
    { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD' },
    { '@type': 'Offer', name: 'Pro', price: '19', priceCurrency: 'USD' },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="flex-1">
          <HeroCollation />
          <HowItWorks />
          <Disagreement />
          <Formats />
          <PlanReadings />
          <ClosingColophon />
        </main>
        <SiteFooter />
      </div>
    </>
  );
}
