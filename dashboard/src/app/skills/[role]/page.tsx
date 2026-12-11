import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { PublicPage } from '@/components/landing/public-page';
import { atsRolePath } from '@/content/marketing';
import {
  FitCheckCta,
  Hero,
  LinkGrid,
  MarketUnavailable,
  Method,
  PageSkeleton,
  Section,
  SkillTable,
} from '@/features/job-market/components';
import {
  cityRolePath,
  enough,
  isAre,
  companySkillsPath,
  getJobMarket,
  listOf,
  marketMetadata,
  period,
  MIN_JOBS,
  skillsPath,
  webPage,
  unavailableMetadata,
} from '@/features/job-market/data';
import type { JobMarket } from '@/lib/api/types';

type Props = { params: Promise<{ role: string }> };

// Used when the API cannot be reached at build time: a build needs at least one page.
const FALLBACK = [{ role: 'software-engineer' }];

export async function generateStaticParams() {
  const market = await getJobMarket();
  const roles = market?.roles.filter((role) => role.jobs >= MIN_JOBS) ?? [];
  return roles.length ? roles.map((role) => ({ role: role.slug })) : FALLBACK;
}

function describe(market: JobMarket, slug: string) {
  const role = market.roles.find((item) => item.slug === slug);
  if (!role || role.jobs === 0) return null;
  const path = skillsPath(slug);
  const top = role.skills.slice(0, 3).map((skill) => skill.name);
  return {
    role,
    path,
    title: `${role.name} skills in demand in India`,
    description: `The skills asked for most in ${role.jobs} ${role.name} jobs posted in India ${period(market)}${top.length ? `: ${listOf(top)}` : ''}. Counted from company careers sites.`,
    indexable: enough(market, role.jobs),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { role } = await params;
  const market = await getJobMarket();
  if (!market) return unavailableMetadata('Skills in demand');
  const page = describe(market, role);
  if (!page) notFound();
  return marketMetadata(page);
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ role }) => (
        <RoleSkills slug={role} />
      ))}
    </Suspense>
  );
}

async function RoleSkills({ slug }: { slug: string }) {
  const market = await getJobMarket();
  const trail = [
    { name: 'Home', path: '/' },
    { name: 'Skills', path: '/skills' },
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
  const { role } = page;
  const [first, second, third] = role.skills;
  const cities = market.city_roles.filter((pair) => pair.role === slug && pair.jobs >= MIN_JOBS);
  const cityNames = new Map(market.cities.map((city) => [city.slug, city.name]));
  const companies = market.company_roles.filter(
    (pair) => pair.role === slug && pair.jobs >= MIN_JOBS,
  );
  const otherRoles = market.roles.filter((item) => item.slug !== slug && item.jobs >= MIN_JOBS);

  return (
    <PublicPage
      trail={[...trail, { name: `${role.name} skills`, path: page.path }]}
      data={[webPage(page.path, page.title, page.description)]}
    >
      <Hero title={`${role.name} skills in demand in India`}>
        <p>
          We counted the skills named in {role.jobs} {role.name} jobs posted in India{' '}
          {period(market)} on companies’ own careers sites.
          {first
            ? ` ${first.name} appears in ${Math.round((first.jobs / role.jobs) * 100)}% of them${second && third ? `, followed by ${second.name} and ${third.name}` : ''}.`
            : ''}
        </p>
        <p>
          {role.fresher_jobs
            ? `${role.fresher_jobs} of these jobs ${isAre(role.fresher_jobs)} open to freshers or people with up to a year of experience.`
            : 'None of these jobs were open to freshers.'}
        </p>
        <p>
          <Link href={atsRolePath(slug)} className="text-foreground underline underline-offset-4">
            Check your {role.name} resume for these keywords
          </Link>{' '}
          with the free ATS checker.
        </p>
      </Hero>

      {role.skills.length ? (
        <Section title={`Most requested ${role.name} skills`}>
          <SkillTable skills={role.skills} total={role.jobs} />
        </Section>
      ) : null}

      {cities.length ? (
        <Section title={`${role.name} jobs by city`}>
          <LinkGrid
            links={cities.map((pair) => ({
              href: cityRolePath(pair.city, slug),
              label: `${role.name} jobs in ${cityNames.get(pair.city) ?? pair.city}`,
              meta: `${pair.jobs} jobs`,
            }))}
          />
        </Section>
      ) : null}

      {companies.length ? (
        <Section title={`What each company asks ${role.name}s for`}>
          <LinkGrid
            links={companies.map((pair) => ({
              href: companySkillsPath(pair.company, slug),
              label: pair.company_name,
              meta: `${pair.jobs} ${role.name} jobs`,
            }))}
          />
        </Section>
      ) : null}

      {otherRoles.length ? (
        <Section title="Skills for other roles">
          <LinkGrid
            links={otherRoles.map((item) => ({
              href: skillsPath(item.slug),
              label: `${item.name} skills`,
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
