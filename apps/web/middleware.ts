import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

// Includes Next.js's file-based metadata routes (icon, opengraph-image,
// robots.txt, sitemap.xml) — these are asset-like sub-requests, not full
// page navigations, so an unauthenticated auth.protect() 404s them instead
// of redirecting to sign-in. They're not sensitive (favicon/OG image are
// the same for every viewer, robots/sitemap are meant for crawlers) and
// must resolve regardless of auth state, including for pages behind auth
// that still need a favicon.
const isPublicRoute = createRouteMatcher([
  '/',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/pricing',
  '/privacy',
  '/terms',
  '/icon',
  '/opengraph-image',
  '/robots.txt',
  '/sitemap.xml',
]);

export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: ['/((?!_next|.*\\..*).*)', '/(api|trpc)(.*)'],
};
