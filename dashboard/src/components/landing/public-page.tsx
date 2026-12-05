import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { JsonLd } from '@/components/landing/json-ld';
import { SiteFooter } from '@/components/landing/site-footer';
import { SiteHeader } from '@/components/landing/site-header';
import { breadcrumbData, graph } from '@/components/landing/structured-data';

export type Crumb = { name: string; path: string };

export const RAILS = 'mx-auto w-full max-w-6xl border-x border-dashed';
export const GUTTER = 'px-5 sm:px-10 lg:px-16';

/** The visible breadcrumb. The last crumb is the current page. */
export function Breadcrumbs({ trail }: { trail: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-muted-foreground text-sm">
      <ol className="flex flex-wrap items-center gap-1.5">
        {trail.map((crumb, index) =>
          index === trail.length - 1 ? (
            <li key={crumb.path} aria-current="page" className="text-foreground">
              {crumb.name}
            </li>
          ) : (
            <li key={crumb.path} className="flex items-center gap-1.5">
              <Link href={crumb.path} className="hover:text-foreground transition-colors">
                {crumb.name}
              </Link>
              <ChevronRight aria-hidden className="size-3.5" />
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}

/**
 * The frame of a public content page: header, breadcrumb, footer, and its
 * structured data with the breadcrumb added, so the two never disagree.
 */
export function PublicPage({
  trail,
  data = [],
  children,
}: {
  trail: Crumb[];
  data?: Record<string, unknown>[];
  children: ReactNode;
}) {
  return (
    <div className="bg-background text-foreground flex min-h-svh flex-col overflow-x-clip">
      <JsonLd data={graph(...data, breadcrumbData(trail))} />
      <SiteHeader />
      <main className="flex-1">
        <div className={RAILS}>
          <div className={`${GUTTER} pt-12 sm:pt-16`}>
            <Breadcrumbs trail={trail} />
          </div>
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
