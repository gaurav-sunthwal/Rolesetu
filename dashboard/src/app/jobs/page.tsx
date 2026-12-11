import type { Metadata } from 'next';

import { PublicPage } from '@/components/landing/public-page';
import {
  FitCheckCta,
  Hero,
  LinkGrid,
  MarketUnavailable,
  Method,
  Section,
} from '@/features/job-market/components';
import {
  cityPath,
  cityRolePath,
  companyPath,
  FRESHERS,
  getJobMarket,
  marketMetadata,
  period,
  MIN_JOBS,
  skillsPath,
  webPage,
  unavailableMetadata,
} from '@/features/job-market/data';

const PATH = '/jobs';
const TITLE = 'Fresh tech jobs in India by city and role';
const DESCRIPTION =
  'Tech jobs in India from company careers sites, by city and role, with fresher jobs listed separately. Every job links to the company’s own page.';

export async function generateMetadata(): Promise<Metadata> {
  const market = await getJobMarket();
  if (!market) return unavailableMetadata(TITLE);
  return marketMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: PATH,
    indexable: !market.stale,
  });
}

export default async function Page() {
  const market = await getJobMarket();
  const cities = market?.cities.filter((city) => city.jobs >= MIN_JOBS) ?? [];
  const fresherCities = cities.filter((city) => city.fresher_jobs >= MIN_JOBS);
  const roles = market?.roles.filter((role) => role.jobs >= MIN_JOBS) ?? [];
  const companies = market?.companies.filter((company) => company.jobs >= MIN_JOBS) ?? [];

  return (
    <PublicPage
      trail={[
        { name: 'Home', path: '/' },
        { name: 'Jobs', path: PATH },
      ]}
      data={[webPage(PATH, TITLE, DESCRIPTION)]}
    >
      <Hero title="Fresh tech jobs in India, by city">
        <p>
          Jobs from companies’ own careers sites, not reposts from job boards. Every job links to
          the company’s page, where you apply.
        </p>
        {market ? (
          <p>
            {market.total_jobs} jobs across {market.cities.length} cities, posted {period(market)}.
          </p>
        ) : null}
      </Hero>

      {market ? (
        <>
          {cities.length ? (
            <Section title="Jobs by city">
              <LinkGrid
                links={cities.map((city) => ({
                  href: cityPath(city.slug),
                  label: `Jobs in ${city.name}`,
                  meta: `${city.jobs} jobs`,
                }))}
              />
            </Section>
          ) : null}
          {fresherCities.length ? (
            <Section title="Fresher jobs by city">
              <LinkGrid
                links={fresherCities.map((city) => ({
                  href: cityRolePath(city.slug, FRESHERS),
                  label: `Fresher jobs in ${city.name}`,
                  meta: `${city.fresher_jobs} open to 0–1 years`,
                }))}
              />
            </Section>
          ) : null}
          {roles.length ? (
            <Section title="Skills each role asks for">
              <LinkGrid
                links={roles.map((role) => ({
                  href: skillsPath(role.slug),
                  label: `${role.name} skills`,
                  meta: `From ${role.jobs} jobs`,
                }))}
              />
            </Section>
          ) : null}
          {companies.length ? (
            <Section title="Companies hiring">
              <LinkGrid
                links={companies.map((company) => ({
                  href: companyPath(company.slug),
                  label: `${company.name} jobs`,
                  meta: `${company.jobs} jobs`,
                }))}
              />
            </Section>
          ) : null}
          <Method market={market} />
        </>
      ) : (
        <MarketUnavailable />
      )}
      <FitCheckCta />
    </PublicPage>
  );
}
