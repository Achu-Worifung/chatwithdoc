import Link from 'next/link';
import { SiteFooter, SiteHeader } from './_components/landing/site-chrome';

export const metadata = {
  title: 'Page not found',
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-measure flex-1 flex-col justify-center px-5 py-24 sm:px-8">
        <h1 className="font-reading text-[clamp(1.6rem,2.7vw,2.3rem)] leading-[1.32] tracking-[-0.008em] text-ink">
          This page has no witness.
        </h1>
        <p className="mt-4 max-w-reading font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
          The address you followed isn&rsquo;t attested anywhere in this edition — it may have been
          moved, or it never existed.
        </p>
        <p className="mt-3 font-reading text-[0.9375rem] text-ink-faint">
          <span className="text-rubric">&dagger;</span>{' '}
          <span className="italic">&#10216; no witness — 404 &#10217;</span>
        </p>
        <p className="mt-8">
          <Link
            href="/"
            className="font-chrome text-sm text-ink underline decoration-rule decoration-1 underline-offset-4 transition-colors hover:text-rubric hover:decoration-rubric"
          >
            Return to the front matter
          </Link>
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
