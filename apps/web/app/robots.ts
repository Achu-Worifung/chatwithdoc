import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Authenticated app routes have no content a crawler could reach
      // anyway (middleware.ts redirects to /sign-in), and carry a user's
      // own documents/conversations/billing — no SEO value, keep them out
      // of the crawl entirely rather than relying on the auth redirect.
      disallow: ['/documents', '/chat', '/billing'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
