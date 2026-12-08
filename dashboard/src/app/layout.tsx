import { Analytics } from '@vercel/analytics/next';
import type { Metadata, Viewport } from 'next';
import { Anek_Latin, JetBrains_Mono } from 'next/font/google';

import { Clarity } from '@/components/clarity';
import { Providers } from '@/components/providers';
import { VisitCounter } from '@/components/visit-counter';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/site';

import './globals.css';

// Ek Type's Anek, drawn for Indian scripts; the width axis does the hierarchy.
const anek = Anek_Latin({
  variable: '--font-anek',
  subsets: ['latin'],
  axes: ['wdth'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
  display: 'swap',
});

// Env token keeps the older Search Console property verified; the fixed one is for rolesetu.tech.
const VERIFICATION = [
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
  'mU8jUmLzmymD4wfK_JT-YtBE7gzpCjByFyLVYHOVfYQ',
].filter((token): token is string => Boolean(token));

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  category: 'Careers',
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: '/',
    locale: 'en_US',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: SITE_TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/og.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
  },
  // No site-wide canonical: a page without its own (a 404, the sign-in page) must not claim to be the home page.
  alternates: {
    types: {
      'text/plain': [{ url: '/llms.txt', title: 'Product summary for AI assistants' }],
    },
  },
  // Proves ownership to Google Search Console.
  verification: { google: VERIFICATION },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#17181d' },
  ],
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${anek.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
        <Clarity />
        <Analytics />
        <VisitCounter />
      </body>
    </html>
  );
}
