import type { Metadata } from 'next';
import { EB_Garamond, Archivo } from 'next/font/google';
import { ClerkProvider } from '@clerk/nextjs';
import { baseAppearance } from './_components/clerk-appearance';
import './globals.css';

// The Variorum world: a garalde for the reading and sigla (the working face
// of the apparatus-criticus tradition, and it carries true small caps),
// a grotesque for chrome, labels, line numbers, and locators.
const ebGaramond = EB_Garamond({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-eb-garamond',
});

const archivo = Archivo({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-archivo',
});

const SITE_NAME = 'TryDocChat';
const SITE_DESCRIPTION =
  'Upload a PDF, Word doc, or presentation and ask it questions. TryDocChat’s AI finds the ' +
  'relevant passages and answers with citations back to the exact page, so you never have ' +
  'to take its word for it.';

// Falls back to localhost in dev/CI, matching every other NEXT_PUBLIC_* var
// in this repo — set to the real production domain once deployed (see
// DEPLOY.md). Used for metadataBase (so relative OG/Twitter image URLs and
// canonical links resolve to absolute ones) and by app/sitemap.ts.
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — Chat with your documents`,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: [
    'chat with pdf',
    'chat with documents',
    'AI document Q&A',
    'document chatbot',
    'RAG document search',
    'ask questions about a PDF',
  ],
  authors: [{ name: SITE_NAME }],
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: SITE_NAME,
    title: `${SITE_NAME} — Chat with your documents`,
    description: SITE_DESCRIPTION,
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} — Chat with your documents`,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider appearance={baseAppearance}>
      <html lang="en" className={`${ebGaramond.variable} ${archivo.variable}`}>
        <body suppressHydrationWarning>{children}</body>
      </html>
    </ClerkProvider>
  );
}
