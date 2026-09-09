import type { Metadata } from 'next';
import { SignIn } from '@clerk/nextjs';
import { AuthShell } from '../../_components/auth-shell';
import { authAppearance } from '../../_components/clerk-appearance';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to ChatWithDoc.',
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return (
    <AuthShell
      heading="Sign in"
      lead="Pick up where you left off — your documents and every collation are as you left them."
      altPrompt="No account yet?"
      altHref="/sign-up"
      altLabel="Create one"
    >
      <SignIn appearance={authAppearance} />
    </AuthShell>
  );
}
