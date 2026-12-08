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
  companyPath,
  companySkillsPath,
  enough,
  getJobMarket,
  getMarketJobs,
  listOf,
  marketMetadata,
  period,
  MIN_JOBS,
  skillsPath,
  webPage,
} from '@/features/job-market/data';
import type { JobMarket } from '@/lib/api/types';

type Props = { params: Promise<{ company: string; roleSkills: string }> };

const FALLBACK = [{ company: 'google', roleSkills: 'software-engineer-skills' }];

export async function generateStaticParams() {
  const market = await getJobMarket();
  const pairs =
    market?.company_roles
      .filter((pair) => pair.jobs >= MIN_JOBS)
      .map((pair) => ({ company: pair.company, roleSkills: `${pair.role}-skills` })) ?? [];
  return pairs.length ? pairs : FALLBACK;
}

function describe(market: JobMarket, company: string, roleSkills: string) {
  const roleSlug = /^(.+)-skills$/.exec(roleSkills)?.[1];
  const pair = market.company_roles.find(
    (item) => item.company === company && item.role === roleSlug,
  );
  const role = market.roles.find((item) => item.slug === roleSlug);
  if (!pair || !role) return null;
  const top = pair.skills.slice(0, 3).map((skill) => skill.name);
  return {
    pair,
    role,
    path: companySkillsPath(company, role.slug),
    title: `Skills ${pair.company_name} asks for in ${role.name} jobs`,
    description: `What ${pair.company_name}’s ${pair.jobs} ${role.name} jobs in India ${period(market)} ask for${top.length ? `: ${listOf(top)}` : ''}. Counted from its careers site.`,
    indexable: enough(market, pair.jobs),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { company, roleSkills } = await params;
  const market = await getJobMarket();
  if (!market) return { title: 'Company skills', robots: { index: false, follow: true } };
  const page = describe(market, company, roleSkills);
  if (!page) notFound();
  return marketMetadata(page);
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ company, roleSkills }) => (
        <CompanyRoleSkills company={company} roleSkills={roleSkills} />
      ))}
    </Suspense>
  );
}

async function CompanyRoleSkills({ company, roleSkills }: { company: string; roleSkills: string }) {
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
  const page = describe(market, company, roleSkills);
  if (!page) notFound();
  const { pair, role } = page;
  const jobs = await getMarketJobs({ company, role: role.slug });
  const otherRoles = market.company_roles.filter(
    (item) => item.company === company && item.role !== role.slug && item.jobs >= MIN_JOBS,
  );
  const roleNames = new Map(market.roles.map((item) => [item.slug, item.name]));
  const hub = market.companies.find((item) => item.slug === company);
  // Skills this company asks for more often than the role does across India.
  const national = new Map(role.skills.map((skill) => [skill.name, skill.jobs / role.jobs]));
  const distinctive = pair.skills
    .filter((skill) => skill.jobs / pair.jobs > (national.get(skill.name) ?? 0) + 0.15)
    .slice(0, 3)
    .map((skill) => skill.name);

  return (
    <PublicPage
      trail={[
        ...trail,
        { name: `${role.name} skills`, path: skillsPath(role.slug) },
        { name: pair.company_name, path: page.path },
      ]}
      data={[webPage(page.path, page.title, page.description)]}
    >
      <Hero title={`${role.name} skills at ${pair.company_name}`}>
        <p>
          {pair.company_name} posted {pair.jobs} {role.name} jobs in India {period(market)} on its
          careers site. These are the skills they name, counted once per job.
        </p>
        {distinctive.length ? (
          <p>
            Compared with {role.name} jobs across India, {pair.company_name} asks more often for{' '}
            {listOf(distinctive)}.
          </p>
        ) : null}
      </Hero>

      {pair.skills.length ? (
        <Section title={`What ${pair.company_name} asks ${role.name}s for`}>
          <SkillTable skills={pair.skills} total={pair.jobs} />
        </Section>
      ) : null}

      {jobs?.items.length ? (
        <Section title={`Open ${role.name} jobs at ${pair.company_name}`}>
          <JobList jobs={jobs.items} />
        </Section>
      ) : null}

      <Section title="Related">
        <LinkGrid
          links={[
            ...(hub && hub.jobs >= MIN_JOBS
              ? [
                  {
                    href: companyPath(company),
                    label: `All ${pair.company_name} jobs in India`,
                    meta: `${hub.jobs} jobs`,
                  },
                ]
              : []),
            {
              href: skillsPath(role.slug),
              label: `${role.name} skills across India`,
              meta: `From ${role.jobs} jobs`,
            },
            ...otherRoles.map((item) => ({
              href: companySkillsPath(company, item.role),
              label: `${roleNames.get(item.role) ?? item.role} skills at ${pair.company_name}`,
              meta: `${item.jobs} jobs`,
            })),
          ]}
        />
      </Section>

      <Method market={market} />
      <FitCheckCta />
    </PublicPage>
  );
}
