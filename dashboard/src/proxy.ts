import { type NextFetchEvent, type NextRequest, NextResponse } from 'next/server';

// Shared with the API (PROXY_SECRET there too). It is how the API knows a request
// came through this site, so the visitor's address Vercel adds can be believed for
// rate limits; anyone calling the API host directly cannot fake it.
const secret = process.env.PROXY_SECRET;
const backend = process.env.BACKEND_ORIGIN?.replace(/\/$/, '');

// A cheap first look so ordinary visitors never cost a request. The API decides
// which crawler it really is and ignores anything it does not know.
const MAYBE_CRAWLER = /bot|crawl|spider|-user\/|anthropic-ai|cohere-ai|meta-external/i;

/**
 * Crawlers run no JavaScript, so the visitor count never sees them. When one
 * fetches a public page (llms.txt above all), this tells the API after the
 * response has gone out; the page is never held up. This runs before Vercel's
 * cache, so cached pages are counted too.
 */
function reportCrawler(request: NextRequest, event: NextFetchEvent) {
  const agent = request.headers.get('user-agent') ?? '';
  if (!backend || !secret || !MAYBE_CRAWLER.test(agent)) return;
  event.waitUntil(
    fetch(`${backend}/api/v1/public/crawler-hits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-rolesetu-proxy': secret },
      body: JSON.stringify({ user_agent: agent.slice(0, 400), path: request.nextUrl.pathname }),
      // shortcut: a hit that arrives while the API is waking from sleep is lost; queue them if that matters.
      signal: AbortSignal.timeout(3000),
    }).catch(() => undefined),
  );
}

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  // next.config skips Next's own trailing-slash redirect (PostHog's /ingest needs the
  // slash), so the public pages keep one address each here.
  if (pathname !== '/' && pathname.endsWith('/') && !pathname.startsWith('/api/')) {
    // A plain URL: NextURL would put the slash back when it is printed.
    const url = new URL(request.url);
    url.pathname = pathname.replace(/\/+$/, '');
    return NextResponse.redirect(url, 308);
  }
  if (!pathname.startsWith('/api/')) {
    reportCrawler(request, event);
    return NextResponse.next();
  }
  // Only this proxy reports crawler hits, straight to the backend. From outside it
  // would pick up the secret below and let anyone add hits.
  if (request.nextUrl.pathname.startsWith('/api/v1/public/crawler-hits')) {
    return new NextResponse(null, { status: 404 });
  }
  // Adds the secret to every /api request before the rewrite in next.config passes it on.
  if (!secret) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.set('x-rolesetu-proxy', secret);
  // The visitor's country for the admin Traffic page, from Vercel only: a value the
  // browser sent itself is dropped, since the API believes this header from here.
  const country = request.headers.get('x-vercel-ip-country');
  if (country) headers.set('x-visitor-country', country);
  else headers.delete('x-visitor-country');
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: [
    '/api/:path*',
    // The public pages AI assistants and search engines read.
    '/',
    '/llms.txt',
    '/llms-full.txt',
    '/llms/:path*',
    '/faq',
    '/features/:path*',
    '/privacy',
    '/robots.txt',
    '/sitemap.xml',
    // The pages meant for search, so the Traffic page shows Googlebot reaching them.
    '/jobs/:path*',
    '/companies/:path*',
    '/skills/:path*',
    '/blog/:path*',
    '/tools/:path*',
  ],
};
