import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { PublicPage } from '@/components/landing/public-page';
import {
  FitCheckCta,
  Hero,
  JobList,
  LinkGrid,
  MarketUnavailable,
  Method,
  PageSkeleton,
  Section,
} from '@/features/job-market/components';
import {
  enough,
  isAre,
  cityPath,
  cityRolePath,
  FRESHERS,
  getJobMarket,
  getMarketJobs,
  marketMetadata,
  period,
  MIN_JOBS,
  webPage,
} from '@/features/job-market/data';
import type { JobMarket } from '@/lib/api/types';

type Props = { params: Promise<{ city: string }> };

const FALLBACK = [{ city: 'bengaluru' }];

export async function generateStaticParams() {
  const market = await getJobMarket();
  const cities = market?.cities.filter((city) => city.jobs >= MIN_JOBS) ?? [];
  return cities.length ? cities.map((city) => ({ city: city.slug })) : FALLBACK;
}

function describe(market: JobMarket, slug: string) {
  const city = market.cities.find((item) => item.slug === slug);
  if (!city || city.jobs === 0) return null;
  return {
    city,
    path: cityPath(slug),
    title: `Fresh tech jobs in ${city.name}`,
    description: `${city.jobs} tech jobs in ${city.name} posted ${period(market)} on company careers sites${city.fresher_jobs ? `, ${city.fresher_jobs} of them open to freshers` : ''}. Each links to the company’s own page.`,
    indexable: enough(market, city.jobs),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city } = await params;
  const market = await getJobMarket();
  if (!market) return { title: 'Fresh jobs', robots: { index: false, follow: true } };
  const page = describe(market, city);
  if (!page) notFound();
  return marketMetadata(page);
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ city }) => (
        <CityJobs slug={city} />
      ))}
    </Suspense>
  );
}

async function CityJobs({ slug }: { slug: string }) {
  const [market, jobs] = await Promise.all([getJobMarket(), getMarketJobs({ city: slug })]);
  const trail = [
    { name: 'Home', path: '/' },
    { name: 'Jobs', path: '/jobs' },
  ];
  if (!market) {
    return (
      <PublicPage trail={trail}>
        <MarketUnavailable />
      </PublicPage>
    );
  }
  const page = describe(market, slug);
  if (!page) notFound();
  const { city } = page;
  const roleNames = new Map(market.roles.map((role) => [role.slug, role.name]));
  const roles = market.city_roles.filter((pair) => pair.city === slug && pair.jobs >= MIN_JOBS);
  const otherCities = market.cities.filter((item) => item.slug !== slug && item.jobs >= MIN_JOBS);

  return (
    <PublicPage
      trail={[...trail, { name: city.name, path: page.path }]}
      data={[webPage(page.path, page.title, page.description)]}
    >
      <Hero title={`Fresh tech jobs in ${city.name}`}>
        <p>
          {city.jobs} jobs in {city.name} were posted {period(market)} on the careers sites of the
          companies Rolesetu reads every morning.
          {city.fresher_jobs
            ? ` ${city.fresher_jobs} of them ${isAre(city.fresher_jobs)} open to freshers or people with up to a year of experience.`
            : ''}{' '}
          Every job opens on the company’s own site, where you apply.
        </p>
      </Hero>

      {roles.length || city.fresher_jobs >= MIN_JOBS ? (
        <Section title={`Jobs in ${city.name} by role`}>
          <LinkGrid
            links={[
              ...(city.fresher_jobs >= MIN_JOBS
                ? [
                    {
                      href: cityRolePath(slug, FRESHERS),
                      label: `Fresher jobs in ${city.name}`,
                      meta: `${city.fresher_jobs} jobs`,
                    },
                  ]
                : []),
              ...roles.map((pair) => ({
                href: cityRolePath(slug, pair.role),
                label: `${roleNames.get(pair.role) ?? pair.role} jobs in ${city.name}`,
                meta: `${pair.jobs} jobs`,
              })),
            ]}
          />
        </Section>
      ) : null}

      <Section title={`Newest jobs in ${city.name}`}>
        {jobs?.items.length ? (
          <>
            <JobList jobs={jobs.items} />
            {jobs.total > jobs.items.length ? (
              <p className="text-muted-foreground mt-4 text-sm">
                Showing the newest {jobs.items.length} of {jobs.total}. Pick a role above to see
                more.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-muted-foreground">
            The job list could not be loaded right now. Refresh the page in a minute.
          </p>
        )}
      </Section>

      {otherCities.length ? (
        <Section title="Jobs in other cities">
          <LinkGrid
            links={otherCities.map((item) => ({
              href: cityPath(item.slug),
              label: `Jobs in ${item.name}`,
              meta: `${item.jobs} jobs`,
            }))}
          />
        </Section>
      ) : null}

      <Method market={market} />
      <FitCheckCta />
    </PublicPage>
  );
}
