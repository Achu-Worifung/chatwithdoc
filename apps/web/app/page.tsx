import Link from 'next/link';
import { HomeNav } from './home-nav';
import { ApiStatus } from './api-status';

// Static display values only, matching apps/web/app/pricing/page.tsx's
// PRICE_LABEL — actual billing amounts live in Stripe's price objects, not
// enforced or read from here. Kept in sync manually since structured data
// has to be static/server-rendered; this schema is what search engines
// (and eventually AI answer engines) read to describe pricing in results.
const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ChatWithDoc',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  description:
    'Upload a document and ask it questions. ChatWithDoc retrieves the relevant passages ' +
    'and answers with citations back to the exact page.',
  offers: [
    { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD' },
    { '@type': 'Offer', name: 'Pro', price: '19', priceCurrency: 'USD' },
  ],
};

const FEATURES = [
  {
    title: 'Cited answers, not guesses',
    body: 'Every answer links back to the exact document and page it came from, so you can verify it in one click instead of taking the model’s word for it.',
  },
  {
    title: 'Ask across multiple documents',
    body: 'Select a handful of related files and ask one question across all of them — the answer draws from whichever documents actually contain the relevant passage.',
  },
  {
    title: 'PDF, Word, PowerPoint, and more',
    body: 'PDF (including scanned pages and diagrams, described via vision AI), Word, PowerPoint, Markdown, HTML, and CSV are all supported out of the box.',
  },
];

const STEPS = [
  { title: 'Upload', body: 'Drop in a PDF, Word doc, slide deck, or a handful of files at once.' },
  { title: 'Ask', body: 'Ask a question in plain English, the same way you’d ask a colleague.' },
  { title: 'Get a cited answer', body: 'The answer streams in with links back to the exact source page.' },
];

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col gap-16 px-6 py-8">
        <header className="flex items-center justify-between">
          <span className="text-sm font-semibold">ChatWithDoc</span>
          <HomeNav />
        </header>

        <main className="flex flex-col gap-16">
          <section className="flex flex-col items-start gap-4">
            <h1 className="text-4xl font-semibold tracking-tight">Chat with your documents</h1>
            <p className="max-w-xl text-lg text-neutral-600">
              Upload a PDF, Word doc, or presentation and ask it questions in plain English.
              ChatWithDoc finds the relevant passages and answers with citations back to the
              exact page — so you never have to take its word for it.
            </p>
            <div className="flex items-center gap-4">
              <Link
                href="/sign-up"
                className="rounded-md border border-neutral-900 bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
              >
                Get started free
              </Link>
              <Link href="/pricing" className="text-sm underline">
                See pricing
              </Link>
            </div>
          </section>

          <section aria-labelledby="how-it-works" className="flex flex-col gap-6">
            <h2 id="how-it-works" className="text-xl font-semibold">
              How it works
            </h2>
            <ol className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex flex-col gap-1 rounded-md border p-4">
                  <span className="text-xs font-medium text-neutral-400">Step {i + 1}</span>
                  <span className="font-medium">{step.title}</span>
                  <span className="text-sm text-neutral-600">{step.body}</span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="features" className="flex flex-col gap-6">
            <h2 id="features" className="text-xl font-semibold">
              What you get
            </h2>
            <ul className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              {FEATURES.map((feature) => (
                <li key={feature.title} className="flex flex-col gap-1">
                  <span className="font-medium">{feature.title}</span>
                  <span className="text-sm text-neutral-600">{feature.body}</span>
                </li>
              ))}
            </ul>
          </section>

          <ApiStatus />
        </main>

        <footer className="flex items-center justify-between border-t pt-6 text-sm text-neutral-500">
          <span>&copy; {new Date().getFullYear()} ChatWithDoc</span>
          <Link href="/pricing" className="underline">
            Pricing
          </Link>
        </footer>
      </div>
    </>
  );
}
