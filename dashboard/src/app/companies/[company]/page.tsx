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
  SkillTable,
} from '@/features/job-market/components';
import {
  cityPath,
  cityRolePath,
  companyPath,
  companySkillsPath,
  enough,
  getJobMarket,
  getMarketJobs,
  isAre,
  listOf,
  marketMetadata,
  MIN_JOBS,
  period,
  webPage,
} from '@/features/job-market/data';
import type { JobMarket } from '@/lib/api/types';

type Props = { params: Promise<{ company: string }> };

const FALLBACK = [{ company: 'google' }];

export async function generateStaticParams() {
  const market = await getJobMarket();
  const companies =
    market?.companies
      .filter((company) => company.jobs >= MIN_JOBS)
      .map((company) => ({ company: company.slug })) ?? [];
  return companies.length ? companies : FALLBACK;
}

function describe(market: JobMarket, slug: string) {
  const company = market.companies.find((item) => item.slug === slug);
  if (!company) return null;
  const cityNames = new Map(market.cities.map((item) => [item.slug, item.name]));
  const topCities = company.cities.slice(0, 3).map((city) => cityNames.get(city.slug) ?? city.slug);
  return {
    company,
    cityNames,
    path: companyPath(slug),
    title: `${company.name} jobs in India`,
    description: `${company.jobs} ${company.name} jobs in India posted ${period(market)}${topCities.length ? `, in ${listOf(topCities)}` : ''}${company.fresher_jobs ? `; ${company.fresher_jobs} open to freshers` : ''}. Straight from ${company.name}’s careers site.`,
    indexable: enough(market, company.jobs),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company } = await params;
  const market = await getJobMarket();
  if (!market) return { title: 'Company jobs', robots: { index: false, follow: true } };
  const page = describe(market, company);
  if (!page) notFound();
  return marketMetadata(page);
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ company }) => (
        <CompanyHub slug={company} />
      ))}
    </Suspense>
  );
}

async function CompanyHub({ slug }: { slug: string }) {
  const [market, jobs, fresherJobs] = await Promise.all([
    getJobMarket(),
    getMarketJobs({ company: slug }),
    getMarketJobs({ company: slug, freshers: true }),
  ]);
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
  const { company, cityNames } = page;
  const roleNames = new Map(market.roles.map((item) => [item.slug, item.name]));
  const roles = market.company_roles.filter(
    (pair) => pair.company === slug && pair.jobs >= MIN_JOBS,
  );
  // A city with its own jobs page gets a link to it; the rest are named only.
  const cityPages = new Set(
    market.cities.filter((city) => city.jobs >= MIN_JOBS).map((city) => city.slug),
  );
  const cities = company.cities.filter((city) => cityPages.has(city.slug));
  const cityRolePages = new Set(
    market.city_roles
      .filter((pair) => pair.jobs >= MIN_JOBS)
      .map((pair) => `${pair.city}/${pair.role}`),
  );

  return (
    <PublicPage
      trail={[...trail, { name: company.name, path: page.path }]}
      data={[webPage(page.path, page.title, page.description)]}
    >
      <Hero title={page.title}>
        <p>
          {company.name} posted {company.jobs} jobs in India {period(market)} on its own careers
          site
          {company.cities.length
            ? `, in ${company.cities.length} ${company.cities.length === 1 ? 'city' : 'cities'}`
            : ''}
          .{' '}
          {company.fresher_jobs
            ? `${company.fresher_jobs} of them ${isAre(company.fresher_jobs)} open to freshers or up to a year of experience.`
            : 'None of them say they are open to freshers.'}
        </p>
        <p>Open a job to read it, then apply on {company.name}’s site.</p>
      </Hero>

      <Section title={`Newest ${company.name} jobs`}>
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

      {fresherJobs?.items.length ? (
        <Section title={`${company.name} jobs for freshers`}>
          <JobList jobs={fresherJobs.items} />
        </Section>
      ) : null}

      {cities.length ? (
        <Section title={`Where ${company.name} is hiring`}>
          <LinkGrid
            links={cities.map((city) => ({
              href: cityPath(city.slug),
              label: `Jobs in ${cityNames.get(city.slug) ?? city.slug}`,
              meta: `${city.jobs} at ${company.name}`,
            }))}
          />
        </Section>
      ) : null}

      {company.skills.length ? (
        <Section title={`Skills ${company.name} asks for`}>
          <SkillTable skills={company.skills} total={company.jobs} />
        </Section>
      ) : null}

      {roles.length ? (
        <Section title={`Roles at ${company.name}`}>
          <LinkGrid
            links={roles.flatMap((pair) => {
              const name = roleNames.get(pair.role) ?? pair.role;
              const inTopCity = company.cities.find((city) =>
                cityRolePages.has(`${city.slug}/${pair.role}`),
              );
              return [
                {
                  href: companySkillsPath(slug, pair.role),
                  label: `${name} skills at ${company.name}`,
                  meta: `${pair.jobs} jobs`,
                },
                ...(inTopCity
                  ? [
                      {
                        href: cityRolePath(inTopCity.slug, pair.role),
                        label: `${name} jobs in ${cityNames.get(inTopCity.slug) ?? inTopCity.slug}`,
                        meta: 'All companies',
                      },
                    ]
                  : []),
              ];
            })}
          />
        </Section>
      ) : null}

      <Method market={market} />
      <FitCheckCta />
    </PublicPage>
  );
}
