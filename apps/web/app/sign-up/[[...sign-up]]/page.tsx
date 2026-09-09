import type { Metadata } from 'next';
import { SignUp } from '@clerk/nextjs';
import { AuthShell } from '../../_components/auth-shell';
import { authAppearance } from '../../_components/clerk-appearance';

export const metadata: Metadata = {
  title: 'Create your account',
  description: 'Create a ChatWithDoc account and start asking your documents questions.',
  robots: { index: false, follow: false },
};

export default function SignUpPage() {
  return (
    <AuthShell
      heading="Create your account"
      lead="Upload a document, ask it a question, and read the answer with its sources in the margin. The free plan needs no card."
      altPrompt="Already have an account?"
      altHref="/sign-in"
      altLabel="Sign in"
    >
      <SignUp appearance={authAppearance} />
    </AuthShell>
  );
}
