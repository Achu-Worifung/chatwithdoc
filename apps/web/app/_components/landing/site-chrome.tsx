import Link from 'next/link';
import { HomeNav } from '../../home-nav';

function RunningHead({ className }: { className?: string }) {
  // Deliberately the reading face, not chrome: the wordmark is the imprint on
  // the edition's masthead, set in the same type as the text it presents.
  return (
    <Link
      href="/"
      className={`font-reading text-[0.9375rem] uppercase tracking-[0.18em] text-ink transition-colors hover:text-rubric ${className ?? ''}`}
    >
      ChatWithDoc
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-rule">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
        <RunningHead />
        <HomeNav />
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="font-chrome text-xs uppercase tracking-[0.14em] text-ink-faint">
          © {new Date().getFullYear()} ChatWithDoc
        </p>
        <div className="flex items-center gap-6 font-chrome text-sm text-ink-soft">
          <Link href="/pricing" className="underline decoration-rule underline-offset-4 hover:text-rubric hover:decoration-rubric">
            Pricing
          </Link>
          <Link href="/privacy" className="underline decoration-rule underline-offset-4 hover:text-rubric hover:decoration-rubric">
            Privacy
          </Link>
          <Link href="/terms" className="underline decoration-rule underline-offset-4 hover:text-rubric hover:decoration-rubric">
            Terms
          </Link>
          <Link href="/sign-in" className="underline decoration-rule underline-offset-4 hover:text-rubric hover:decoration-rubric">
            Sign in
          </Link>
        </div>
      </div>
    </footer>
  );
}
