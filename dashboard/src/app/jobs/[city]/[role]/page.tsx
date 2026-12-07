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
  skillsPath,
  webPage,
} from '@/features/job-market/data';
import type { JobMarket } from '@/lib/api/types';

type Props = { params: Promise<{ city: string; role: string }> };

const FALLBACK = [{ city: 'bengaluru', role: 'software-engineer' }];

export async function generateStaticParams() {
  const market = await getJobMarket();
  if (!market) return FALLBACK;
  const pairs = [
    ...market.city_roles
      .filter((pair) => pair.jobs >= MIN_JOBS)
      .map((pair) => ({ city: pair.city, role: pair.role })),
    ...market.cities
      .filter((city) => city.fresher_jobs >= MIN_JOBS)
      .map((city) => ({ city: city.slug, role: FRESHERS })),
  ];
  return pairs.length ? pairs : FALLBACK;
}

/** One role in one city, or, for the "freshers" segment, every fresher job in the city. */
function describe(market: JobMarket, citySlug: string, roleSlug: string) {
  const city = market.cities.find((item) => item.slug === citySlug);
  if (!city) return null;
  const path = cityRolePath(citySlug, roleSlug);
  if (roleSlug === FRESHERS) {
    if (city.fresher_jobs === 0) return null;
    return {
      city,
      role: null,
      jobs: city.fresher_jobs,
      path,
      name: 'Fresher jobs',
      heading: `Fresher jobs in ${city.name}`,
      title: `Fresher tech jobs in ${city.name}`,
      description: `${city.fresher_jobs} tech jobs in ${city.name} open to freshers or up to a year of experience, posted ${period(market)} on company careers sites.`,
      indexable: enough(market, city.fresher_jobs),
    };
  }
  const role = market.roles.find((item) => item.slug === roleSlug);
  const pair = market.city_roles.find((item) => item.city === citySlug && item.role === roleSlug);
  if (!role || !pair || pair.jobs === 0) return null;
  return {
    city,
    role,
    jobs: pair.jobs,
    fresherJobs: pair.fresher_jobs,
    path,
    name: role.name,
    heading: `${role.name} jobs in ${city.name}`,
    title: `${role.name} jobs in ${city.name}`,
    description: `${pair.jobs} ${role.name} jobs in ${city.name} posted ${period(market)} on company careers sites. See the newest and check your fit before you apply.`,
    indexable: enough(market, pair.jobs),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, role } = await params;
  const market = await getJobMarket();
  if (!market) return { title: 'Fresh jobs', robots: { index: false, follow: true } };
  const page = describe(market, city, role);
  if (!page) notFound();
  return marketMetadata(page);
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ city, role }) => (
        <CityRoleJobs citySlug={city} roleSlug={role} />
      ))}
    </Suspense>
  );
}

async function CityRoleJobs({ citySlug, roleSlug }: { citySlug: string; roleSlug: string }) {
  const freshers = roleSlug === FRESHERS;
  const [market, jobs] = await Promise.all([
    getJobMarket(),
    getMarketJobs({ city: citySlug, role: freshers ? undefined : roleSlug, freshers }),
  ]);
  if (!market) {
    return (
      <PublicPage
        trail={[
          { name: 'Home', path: '/' },
          { name: 'Jobs', path: '/jobs' },
        ]}
      >
        <MarketUnavailable />
      </PublicPage>
    );
  }
  const page = describe(market, citySlug, roleSlug);
  if (!page) notFound();
  const { city, role } = page;
  const jobsLabel = role ? `${role.name} jobs` : 'Fresher jobs';
  const roleNames = new Map(market.roles.map((item) => [item.slug, item.name]));
  const cityNames = new Map(market.cities.map((item) => [item.slug, item.name]));
  const sameCity = market.city_roles.filter(
    (pair) => pair.city === citySlug && pair.role !== roleSlug && pair.jobs >= MIN_JOBS,
  );
  const sameRole = role
    ? market.city_roles.filter(
        (pair) => pair.role === roleSlug && pair.city !== citySlug && pair.jobs >= MIN_JOBS,
      )
    : market.cities
        .filter((item) => item.slug !== citySlug && item.fresher_jobs >= MIN_JOBS)
        .map((item) => ({ city: item.slug, role: FRESHERS, jobs: item.fresher_jobs }));

  return (
    <PublicPage
      trail={[
        { name: 'Home', path: '/' },
        { name: 'Jobs', path: '/jobs' },
        { name: city.name, path: cityPath(citySlug) },
        { name: page.name, path: page.path },
      ]}
      data={[webPage(page.path, page.title, page.description)]}
    >
      <Hero title={page.heading}>
        <p>
          {role
            ? `${page.jobs} ${role.name} jobs in ${city.name} were posted ${period(market)} on companies’ own careers sites.`
            : `${page.jobs} jobs in ${city.name} posted ${period(market)} ask for no more than a year of experience, or say they are for freshers.`}{' '}
          Open one to read it, then apply on the company’s own site.
          {role && 'fresherJobs' in page && page.fresherJobs
            ? ` ${page.fresherJobs} of them ${isAre(page.fresherJobs)} open to freshers.`
            : ''}
        </p>
      </Hero>

      <Section title={`Newest ${role ? jobsLabel : 'fresher jobs'} in ${city.name}`}>
        {jobs?.items.length ? (
          <>
            <JobList jobs={jobs.items} />
            {jobs.total > jobs.items.length ? (
              <p className="text-muted-foreground mt-4 text-sm">
                Showing the newest {jobs.items.length} of {jobs.total}.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-muted-foreground">
            The job list could not be loaded right now. Refresh the page in a minute.
          </p>
        )}
      </Section>

      {role ? (
        <Section title={`What ${role.name} jobs ask for`}>
          <p className="text-muted-foreground max-w-2xl text-pretty">
            Across India, {role.name} jobs ask most often for{' '}
            {role.skills
              .slice(0, 5)
              .map((skill) => skill.name)
              .join(', ')}
            .
          </p>
          <div className="mt-6">
            <LinkGrid
              links={[
                {
                  href: skillsPath(role.slug),
                  label: `All ${role.name} skills`,
                  meta: `Counted from ${role.jobs} jobs`,
                },
              ]}
            />
          </div>
        </Section>
      ) : null}

      {sameRole.length ? (
        <Section title={`${jobsLabel} in other cities`}>
          <LinkGrid
            links={sameRole.map((pair) => ({
              href: cityRolePath(pair.city, roleSlug),
              label: `${jobsLabel} in ${cityNames.get(pair.city) ?? pair.city}`,
              meta: `${pair.jobs} jobs`,
            }))}
          />
        </Section>
      ) : null}

      {sameCity.length ? (
        <Section title={`Other jobs in ${city.name}`}>
          <LinkGrid
            links={sameCity.map((pair) => ({
              href: cityRolePath(citySlug, pair.role),
              label: `${roleNames.get(pair.role) ?? pair.role} jobs`,
              meta: `${pair.jobs} jobs`,
            }))}
          />
        </Section>
      ) : null}

      <Method market={market} />
      <FitCheckCta />
    </PublicPage>
  );
}
