import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Display } from '@/components/brand/primitives';
import { GUTTER, PublicPage } from '@/components/landing/public-page';
import { FEATURE_PAGES, FEATURES_PATH, featurePath } from '@/content/marketing';
import { absoluteUrl, SITE } from '@/lib/site';

const TITLE = 'Rolesetu features: job match score, resume tools and tracker';
const DESCRIPTION =
  'Every Rolesetu feature in one place: the job match score, resume keyword match, resume editor, fresh jobs, autofill, the application tracker and the browser extension.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: FEATURES_PATH },
  openGraph: { type: 'website', url: FEATURES_PATH, title: TITLE, description: DESCRIPTION },
};

export default function Page() {
  return (
    <PublicPage
      trail={[
        { name: 'Home', path: '/' },
        { name: 'Features', path: FEATURES_PATH },
      ]}
      data={[
        {
          '@type': 'CollectionPage',
          '@id': absoluteUrl(FEATURES_PATH),
          url: absoluteUrl(FEATURES_PATH),
          name: TITLE,
          description: DESCRIPTION,
          isPartOf: { '@id': `${SITE.url}/#website` },
        },
      ]}
    >
      <section className={`${GUTTER} pt-8 pb-20 sm:pb-24`}>
        <Display as="h1" className="max-w-3xl sm:text-6xl">
          Rolesetu features
        </Display>
        <p className="text-muted-foreground mt-6 max-w-2xl text-lg text-pretty">
          One profile, built from your resume, powers every tool: finding fresh jobs, checking your
          fit, tailoring and editing your resume, filling application forms and tracking what comes
          back.
        </p>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURE_PAGES.map((page) => (
            <li key={page.slug}>
              <Link
                href={featurePath(page.slug)}
                className="group bg-card hover:border-foreground/30 focus-visible:ring-ring/60 flex h-full flex-col rounded-2xl border p-5 transition-colors outline-none focus-visible:ring-2"
              >
                <h2 className="flex items-center justify-between gap-3 font-medium">
                  {page.name}
                  <ArrowRight className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
                </h2>{' '}
                <p className="text-muted-foreground mt-2 text-sm">{page.summary}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </PublicPage>
  );
}
