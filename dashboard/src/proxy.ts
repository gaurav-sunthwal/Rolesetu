import { type NextRequest, NextResponse } from 'next/server';

// Shared with the API (PROXY_SECRET there too). It is how the API knows a request
// came through this site, so the visitor's address Vercel adds can be believed for
// rate limits; anyone calling the API host directly cannot fake it.
const secret = process.env.PROXY_SECRET;

/** Adds the secret to every /api request before the rewrite in next.config passes it on. */
export function proxy(request: NextRequest) {
  if (!secret) return NextResponse.next();
  const headers = new Headers(request.headers);
  headers.set('x-rolesetu-proxy', secret);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: '/api/:path*' };
