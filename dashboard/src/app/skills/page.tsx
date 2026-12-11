import type { Metadata } from 'next';

import { PublicPage } from '@/components/landing/public-page';
import {
  FitCheckCta,
  Hero,
  LinkGrid,
  MarketUnavailable,
  Method,
  Section,
  SkillTable,
} from '@/features/job-market/components';
import {
  cityPath,
  getJobMarket,
  listOf,
  marketMetadata,
  period,
  MIN_JOBS,
  skillsPath,
  webPage,
  unavailableMetadata,
} from '@/features/job-market/data';

const PATH = '/skills';
const TITLE = 'Skills in demand in Indian tech jobs, by role';
const DESCRIPTION =
  'The skills most asked for in recent tech jobs in India, by role, counted from company careers sites.';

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
  const roles = market?.roles.filter((role) => role.jobs >= MIN_JOBS) ?? [];

  return (
    <PublicPage
      trail={[
        { name: 'Home', path: '/' },
        { name: 'Skills', path: PATH },
      ]}
      data={[webPage(PATH, TITLE, DESCRIPTION)]}
    >
      <Hero title="Skills in demand in Indian tech jobs">
        <p>
          Which skills do employers in India ask for right now? These counts come from recent jobs
          on companies’ own careers sites.
        </p>
        {market && market.skills.length >= 3 ? (
          <p>
            Across {market.total_jobs} jobs posted {period(market)}, the most requested skills are{' '}
            {listOf(market.skills.slice(0, 3).map((skill) => skill.name))}.
          </p>
        ) : null}
      </Hero>

      {market ? (
        <>
          {roles.length ? (
            <Section title="Skills by role">
              <LinkGrid
                links={roles.map((role) => ({
                  href: skillsPath(role.slug),
                  label: `${role.name} skills`,
                  meta: `${role.jobs} jobs`,
                }))}
              />
            </Section>
          ) : null}
          {market.skills.length ? (
            <Section title="Most requested skills across all tech jobs">
              <SkillTable skills={market.skills} total={market.total_jobs} />
            </Section>
          ) : null}
          <Section title="Browse jobs by city">
            <LinkGrid
              links={market.cities
                .filter((city) => city.jobs >= MIN_JOBS)
                .map((city) => ({
                  href: cityPath(city.slug),
                  label: `Jobs in ${city.name}`,
                  meta: `${city.jobs} jobs`,
                }))}
            />
          </Section>
          <Method market={market} />
        </>
      ) : (
        <MarketUnavailable />
      )}
      <FitCheckCta />
    </PublicPage>
  );
}
