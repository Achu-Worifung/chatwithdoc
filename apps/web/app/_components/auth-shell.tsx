import Link from 'next/link';
import { SiteFooter, SiteHeader } from './landing/site-chrome';

/**
 * The frame around a Clerk auth widget: the running head, a serif heading and
 * one line of reading-face lead, the form, and a hairline-ruled link to the
 * other route. A task surface, so it holds still — no entrance motion.
 */
export function AuthShell({
  heading,
  lead,
  altPrompt,
  altHref,
  altLabel,
  children,
}: {
  heading: string;
  lead: string;
  altPrompt: string;
  altHref: string;
  altLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <SiteHeader />

      <main className="flex flex-1 items-start justify-center px-5 py-16 sm:px-8 md:py-24">
        <div className="w-full max-w-[26rem]">
          <h1 className="font-reading text-[clamp(1.6rem,2.7vw,2.3rem)] leading-[1.32] tracking-[-0.008em] text-ink">
            {heading}
          </h1>
          <p className="mt-3 font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
            {lead}
          </p>

          <div className="mt-8">{children}</div>

          <p className="mt-8 border-t border-rule pt-6 font-reading text-[0.9375rem] text-ink-soft">
            {altPrompt}{' '}
            <Link
              href={altHref}
              className="font-chrome text-sm text-ink underline decoration-rule decoration-1 underline-offset-4 transition-colors hover:text-rubric hover:decoration-rubric"
            >
              {altLabel}
            </Link>
          </p>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
