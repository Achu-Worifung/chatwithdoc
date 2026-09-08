import type { Metadata } from 'next';
import { PricingClient } from './pricing-client';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Free plan with 5 documents and 50 messages a month, or Pro at $19/mo for 200 documents, ' +
    '10GB of storage, and 2,000 messages a month.',
  alternates: {
    canonical: '/pricing',
  },
  openGraph: {
    url: '/pricing',
    title: 'ChatWithDoc Pricing',
    description:
      'Free plan with 5 documents and 50 messages a month, or Pro at $19/mo for 200 documents, ' +
      '10GB of storage, and 2,000 messages a month.',
  },
};

export default function PricingPage() {
  return <PricingClient />;
}
