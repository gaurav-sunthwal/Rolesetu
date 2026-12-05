import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Display } from '@/components/brand/primitives';
import { AddToChrome } from '@/components/landing/add-to-chrome';
import { FaqList } from '@/components/landing/faq';
import { JsonLd } from '@/components/landing/json-ld';
import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';
import { breadcrumbData, faqData, graph } from '@/components/landing/structured-data';
import { ALL_FAQS, FAQ_GROUPS } from '@/content/faq';
import { absoluteUrl, SITE } from '@/lib/site';

const PATH = '/faq';
const TITLE = 'Rolesetu FAQ: resume match checker for Naukri, LinkedIn and Indeed';
const DESCRIPTION =
  'Answers about Rolesetu, the free Chrome extension that scores your resume against jobs on Naukri, LinkedIn and Indeed, tailors your resume honestly, autofills forms and tracks applications.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
};

export default function Page() {
  return (
    <div className="bg-background text-foreground flex min-h-svh flex-col overflow-x-clip">
      <JsonLd
        data={graph(
          {
            '@type': 'WebPage',
            '@id': absoluteUrl(PATH),
            url: absoluteUrl(PATH),
            name: TITLE,
            description: DESCRIPTION,
            dateModified: SITE.updated,
            isPartOf: { '@id': `${SITE.url}/#website` },
            about: { '@id': `${SITE.url}/#application` },
          },
          breadcrumbData([
            { name: 'Home', path: '/' },
            { name: 'FAQ', path: PATH },
          ]),
          faqData(ALL_FAQS),
        )}
      />
      <SiteHeader />

      <main className="flex-1">
        <div className="mx-auto w-full max-w-6xl border-x border-dashed">
          <article className="px-5 pt-12 pb-20 sm:px-10 sm:pt-16 sm:pb-24 lg:px-16">
            <nav aria-label="Breadcrumb" className="text-muted-foreground text-sm">
              <ol className="flex flex-wrap items-center gap-1.5">
                <li>
                  <Link href="/" className="hover:text-foreground transition-colors">
                    Home
                  </Link>
                </li>
                <ChevronRight aria-hidden className="size-3.5" />
                <li aria-current="page" className="text-foreground">
                  FAQ
                </li>
              </ol>
            </nav>
            <Display as="h1" className="mt-8 max-w-3xl sm:text-6xl">
              Frequently asked questions
            </Display>
            <p className="text-muted-foreground mt-6 max-w-2xl text-lg text-pretty">
              Rolesetu is a free Chrome extension and dashboard that scores your resume against any
              job, on Naukri, LinkedIn, Indeed or a company’s own careers page, and shows exactly
              which skills match and which are missing.
            </p>
            <div className="mt-8">
              <AddToChrome />
            </div>

            <div className="mt-16 space-y-16">
              {FAQ_GROUPS.map((group) => (
                <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`}>
                  <h2 id={`${group.id}-title`} className="mb-6 text-2xl font-medium tracking-tight">
                    {group.title}
                  </h2>
                  <FaqList faqs={group.faqs} />
                </section>
              ))}
            </div>
          </article>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
