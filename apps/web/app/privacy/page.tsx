import type { Metadata } from 'next';
import Link from 'next/link';
import { ApparatusRule } from '../_components/landing/primitives';
import { SiteFooter, SiteHeader } from '../_components/landing/site-chrome';
import { LegalHeader, LegalSection } from '../_components/legal';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'What ChatWithDoc collects, how your documents are processed, who we share data with, ' +
    'and the choices you have over your account.',
  alternates: {
    canonical: '/privacy',
  },
  openGraph: {
    url: '/privacy',
    title: 'ChatWithDoc Privacy Policy',
    description:
      'What ChatWithDoc collects, how your documents are processed, who we share data with, ' +
      'and the choices you have over your account.',
  },
};

const EFFECTIVE_DATE = 'September 9, 2026';

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <SiteHeader />

      <main className="flex-1">
        <LegalHeader
          title="Privacy Policy"
          dek="This is a plain account of what we collect, why we collect it, and who ever sees it. If a term here is unclear, write to us and we will fix the wording."
          effective={EFFECTIVE_DATE}
        />

        <section className="mx-auto w-full max-w-6xl px-5 pb-24 sm:px-8">
          <LegalSection number="01" title="Information we collect">
            <p>
              <span className="text-ink">Account information.</span> When you sign up, our
              authentication provider (Clerk) collects your name, email address, and
              authentication credentials. We receive your Clerk user ID and the profile
              details you choose to share.
            </p>
            <p>
              <span className="text-ink">Documents you upload.</span> The files you add —
              PDFs, Word documents, presentations, and the other formats we support — along
              with the text extracted from them.
            </p>
            <p>
              <span className="text-ink">Conversations.</span> The questions you ask and the
              answers returned, including the citations attached to each answer.
            </p>
            <p>
              <span className="text-ink">Usage and billing data.</span> Document counts,
              storage used, and messages sent, measured against your plan&rsquo;s limits.
              If you subscribe to a paid plan, our payment processor (Stripe) handles your
              card details directly — we never see or store full payment card numbers.
            </p>
          </LegalSection>

          <LegalSection number="02" title="How we use it">
            <p>
              To operate the service: authenticate you, store and index your documents,
              answer your questions with citations, and enforce the limits of your plan.
            </p>
            <p>
              To maintain the service: diagnose errors, monitor performance, and prevent
              abuse of the platform.
            </p>
            <p>
              To communicate with you: service notices, billing receipts, and — only if you
              opt in — product updates. We do not sell your information, and we do not use
              your documents to train models for anyone other than answering your own
              questions.
            </p>
          </LegalSection>

          <LegalSection number="03" title="How your documents are processed">
            <p>
              Uploaded files are stored in encrypted cloud storage and processed to extract
              text, generate the embeddings used for search, and produce answers. This
              processing is performed by our infrastructure and by third-party AI providers
              (including OpenAI) acting under their own data-processing terms; document
              content is sent to them only as needed to answer your questions, never to
              train their general-purpose models.
            </p>
            <p>
              Deleting a document removes its extracted text and embeddings from our active
              systems; deleting your account removes your documents and conversation
              history, subject to the retention described below.
            </p>
          </LegalSection>

          <LegalSection number="04" title="Retention">
            <p>
              We keep your documents and conversations for as long as your account is
              active. If you delete a document or your account, we remove it from active
              storage promptly and from backups on our normal backup rotation, typically
              within 30 days.
            </p>
            <p>
              Billing records are retained for as long as required by tax and accounting
              law, independent of account deletion.
            </p>
          </LegalSection>

          <LegalSection number="05" title="Who we share data with">
            <p>
              We share data only with the processors that make the service work, each under
              its own agreement with us:
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <span className="text-ink">Clerk</span> — authentication and account
                management.
              </li>
              <li>
                <span className="text-ink">Stripe</span> — subscription billing and payment
                processing.
              </li>
              <li>
                <span className="text-ink">OpenAI</span> and comparable AI providers —
                document understanding and answer generation.
              </li>
              <li>
                <span className="text-ink">Cloud infrastructure providers</span> — storage,
                databases, and hosting.
              </li>
            </ul>
            <p>
              We disclose information beyond these processors only if required by law, or
              to protect the rights and safety of ChatWithDoc and its users.
            </p>
          </LegalSection>

          <LegalSection number="06" title="Security">
            <p>
              Data is encrypted in transit and at rest. Access to production systems is
              limited to the personnel who need it to operate the service. No method of
              storage or transmission is perfectly secure, and we cannot guarantee absolute
              security.
            </p>
          </LegalSection>

          <LegalSection number="07" title="Your choices">
            <p>
              You can review, export, or delete your documents at any time from the
              documents page. You can delete your account from your account settings, which
              removes your profile, documents, and conversation history as described above.
              You can unsubscribe from product email at any time using the link in that
              email.
            </p>
          </LegalSection>

          <LegalSection number="08" title="Cookies">
            <p>
              We use essential cookies to keep you signed in and to remember basic
              preferences. We do not use third-party advertising cookies.
            </p>
          </LegalSection>

          <LegalSection number="09" title="Children">
            <p>
              ChatWithDoc is not directed at children under 13, and we do not knowingly
              collect information from them. If you believe a child has created an account,
              contact us and we will remove it.
            </p>
          </LegalSection>

          <LegalSection number="10" title="Changes to this policy">
            <p>
              If we make a material change, we will update the effective date above and,
              where appropriate, notify you directly. Continued use of ChatWithDoc after a
              change constitutes acceptance of the revised policy.
            </p>
          </LegalSection>

          <LegalSection number="11" title="Contact">
            <p>
              Questions about this policy, or requests to access or delete your data,
              can be sent to{' '}
              <a
                href="mailto:privacy@chatwithdoc.com"
                className="text-ink underline decoration-rule underline-offset-4 hover:text-rubric hover:decoration-rubric"
              >
                privacy@chatwithdoc.com
              </a>
              .
            </p>
          </LegalSection>

          <div className="mt-4">
            <ApparatusRule />
            <p className="mt-6 max-w-reading font-reading text-[1.0625rem] leading-relaxed text-ink-soft">
              See also the{' '}
              <Link
                href="/terms"
                className="text-ink underline decoration-rule underline-offset-4 hover:text-rubric hover:decoration-rubric"
              >
                Terms &amp; Conditions
              </Link>{' '}
              that govern use of the service.
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
