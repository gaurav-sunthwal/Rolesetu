import type { NextConfig } from 'next';
import { z } from 'zod';

// Where the API really runs (Render today). The extension, dashboard and admin
// panel only know this site's /api address, so moving the API to another host
// means changing BACKEND_ORIGIN in Vercel and redeploying: no extension release.
const backendOrigin = z
  .url()
  .optional()
  .parse(process.env.BACKEND_ORIGIN || undefined)
  ?.replace(/\/$/, '');

if (!backendOrigin && process.env.VERCEL_ENV === 'production') {
  throw new Error('BACKEND_ORIGIN must be set for production builds');
}

const apiOrigin = process.env.NEXT_PUBLIC_API_BASE_URL
  ? new URL(process.env.NEXT_PUBLIC_API_BASE_URL).origin
  : '';

// Enforced: rules that cannot break a page (no plugins, no <base> hijack, never
// framed by another site, forms only post here).
const enforcedPolicy =
  "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";

// Report-only for now: where scripts may come from and what the page may talk to.
// The browser logs what it would block (DevTools console) without blocking it.
// Once sign-in, checkout and Clarity show no reports, move this into the enforced one.
const reportedPolicy = [
  "default-src 'self'",
  // Next.js inlines its own boot scripts; nonces would need every page rendered per request.
  // jsdelivr and wasm: the practice interview's face tracker (MediaPipe), run on the device.
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net https://apis.google.com https://checkout.razorpay.com https://www.clarity.ms https://*.clarity.ms https://va.vercel-scripts.com",
  `connect-src 'self' ${apiOrigin} https://*.googleapis.com https://cdn.jsdelivr.net https://*.firebaseapp.com https://*.razorpay.com https://*.clarity.ms https://c.bing.com`,
  'frame-src https://*.firebaseapp.com https://accounts.google.com https://api.razorpay.com https://checkout.razorpay.com https://www.youtube-nocookie.com',
  "img-src 'self' data: blob: https:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  enforcedPolicy,
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: enforcedPolicy },
  { key: 'Content-Security-Policy-Report-Only', value: reportedPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Never inside another site's frame, so nobody can trick a click on "Delete account".
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // The Google sign-in and Razorpay popups need to report back to this window.
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
  // Camera and microphone only for this site's own pages: the practice interview.
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  // The move from rolesetu.vercel.app to rolesetu.tech. Off until REDIRECT_OLD_DOMAIN=true
  // is set in Vercel (then redeploy): turn it on only after sign-in and payments work on
  // the new domain. /api is left alone so released extensions, Gmail's callback and
  // Razorpay's webhook keep reaching the API on the old address. /login and /app stay
  // too: extension 1.5.1 and older only connect on pages of the old address (it opens
  // /login?next=/app/settings there). Remove them once 1.5.2+ has replaced 1.5.1.
  async redirects() {
    if (process.env.REDIRECT_OLD_DOMAIN !== 'true') return [];
    return [
      {
        source: '/:path((?!(?:api|app|login)(?:/|$)).*)',
        has: [{ type: 'host', value: 'rolesetu.vercel.app' }],
        destination: 'https://rolesetu.tech/:path',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    // PostHog through this site's own address: ad blockers drop requests to posthog.com.
    const posthog = [
      {
        source: '/ingest/static/:path*',
        destination: 'https://us-assets.i.posthog.com/static/:path*',
      },
      { source: '/ingest/:path*', destination: 'https://us.i.posthog.com/:path*' },
    ];
    return {
      beforeFiles: [
        ...(backendOrigin
          ? [{ source: '/api/:path*', destination: `${backendOrigin}/api/:path*` }]
          : []),
        ...posthog,
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  // PostHog's API paths end in a slash; Next would otherwise redirect them away.
  skipTrailingSlashRedirect: true,
  cacheComponents: true,
  partialPrefetching: true,
  // The still picture shown before a YouTube video is played.
  images: { remotePatterns: [{ protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/**' }] },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
