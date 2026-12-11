import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { Suspense } from 'react';

import { GUTTER, PublicPage } from '@/components/landing/public-page';
import { atsRolePath } from '@/content/marketing';
import {
  ApplyButton,
  JobFitBreakdown,
  JobFitPanel,
  ShareButton,
  type PageJob,
} from '@/features/job-market/job-fit';
import {
  experience,
  FitCheckCta,
  Hero,
  LinkGrid,
  MarketUnavailable,
  PageSkeleton,
  Section,
  type GridLink,
} from '@/features/job-market/components';
import {
  cityPath,
  cityRolePath,
  companyPath,
  companySkillsPath,
  formatDay,
  getJobMarket,
  getMarketJob,
  jobPath,
  marketMetadata,
  MIN_JOBS,
  skillsPath,
  unavailableMetadata,
} from '@/features/job-market/data';
import type { JobMarket, MarketJobDetail } from '@/lib/api/types';
import { SITE } from '@/lib/site';
import { cn } from '@/lib/utils';

type Props = { params: Promise<{ job: string }> };

const REMOTE = 'Remote';

// Google asks for the region in a job's address; one per city in the backend's places.py.
const STATE_OF: Record<string, string> = {
  Bengaluru: 'Karnataka',
  Mysuru: 'Karnataka',
  Mangaluru: 'Karnataka',
  Hyderabad: 'Telangana',
  Pune: 'Maharashtra',
  Mumbai: 'Maharashtra',
  'Navi Mumbai': 'Maharashtra',
  Nagpur: 'Maharashtra',
  Chennai: 'Tamil Nadu',
  Coimbatore: 'Tamil Nadu',
  Gurugram: 'Haryana',
  Noida: 'Uttar Pradesh',
  Lucknow: 'Uttar Pradesh',
  Delhi: 'Delhi',
  Kolkata: 'West Bengal',
  Ahmedabad: 'Gujarat',
  Gandhinagar: 'Gujarat',
  Vadodara: 'Gujarat',
  Surat: 'Gujarat',
  Jaipur: 'Rajasthan',
  Kochi: 'Kerala',
  Thiruvananthapuram: 'Kerala',
  Chandigarh: 'Chandigarh',
  Mohali: 'Punjab',
  Indore: 'Madhya Pradesh',
  Bhopal: 'Madhya Pradesh',
  Bhubaneswar: 'Odisha',
  Visakhapatnam: 'Andhra Pradesh',
};

const keyOf = (param: string) => param.slice(0, 12);

/** Indexed, with JobPosting markup, only while the jobs are fresh and the posting says enough. */
function indexable(market: JobMarket | null, job: MarketJobDetail): boolean {
  return Boolean(market && !market.stale) && job.indexable;
}

function describe(job: MarketJobDetail) {
  const where = job.places.length ? job.places.join(', ') : job.location;
  return {
    title: `${job.title} at ${job.company}, ${where}`,
    description: `${job.title} at ${job.company} in ${where}, posted ${formatDay(job.posted_on ?? job.first_seen)} on ${job.company}’s careers site. Read the job and check your fit before you apply.`,
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { job: param } = await params;
  const lookup = await getMarketJob(keyOf(param));
  if (lookup.state === 'missing') notFound();
  if (lookup.state === 'unavailable') return unavailableMetadata('Job');
  const { job } = lookup;
  // One address per job: an old or mistyped slug moves to the right one.
  if (param !== jobPath(job).split('/').pop()) permanentRedirect(jobPath(job));
  const market = await getJobMarket();
  return marketMetadata({
    ...describe(job),
    path: jobPath(job),
    indexable: indexable(market, job),
  });
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ job }) => (
        <JobPage jobKey={keyOf(job)} />
      ))}
    </Suspense>
  );
}

/** schema.org JobPosting, following Google's job posting guidelines. */
function jobPosting(job: MarketJobDetail) {
  const cities = job.places.filter((place) => place !== REMOTE);
  const remote = job.work_mode === 'remote' || job.places.includes(REMOTE);
  // Google reads the description as HTML; the stored text is plain, so escape it and keep its lines.
  const html = job.description
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
  return {
    '@type': 'JobPosting',
    '@id': `${SITE.url}${jobPath(job)}#job`,
    title: job.title,
    description: html,
    datePosted: job.posted_on ?? job.first_seen,
    validThrough: `${job.valid_through}T23:59:59+05:30`,
    hiringOrganization: { '@type': 'Organization', name: job.company },
    directApply: false,
    ...(job.skills.length ? { skills: job.skills.join(', ') } : {}),
    ...(job.employment_type ? { employmentType: job.employment_type } : {}),
    ...(cities.length || !remote
      ? {
          jobLocation: (cities.length ? cities : [null]).map((city) => ({
            '@type': 'Place',
            address: {
              '@type': 'PostalAddress',
              ...(city ? { addressLocality: city } : {}),
              ...(city && STATE_OF[city] ? { addressRegion: STATE_OF[city] } : {}),
              addressCountry: 'IN',
            },
          })),
        }
      : {}),
    ...(remote
      ? {
          jobLocationType: 'TELECOMMUTE',
          applicantLocationRequirements: { '@type': 'Country', name: 'India' },
        }
      : {}),
    ...(job.min_years
      ? {
          experienceRequirements: {
            '@type': 'OccupationalExperienceRequirements',
            monthsOfExperience: Math.round(job.min_years * 12),
          },
        }
      : {}),
  };
}

/** Links to list pages that really exist for this job's role, cities and company. */
function related(market: JobMarket, job: MarketJobDetail): GridLink[] {
  const role = job.role_slug ? market.roles.find((item) => item.slug === job.role_slug) : null;
  const cityNames = new Map(market.cities.map((item) => [item.slug, item.name]));
  const links: GridLink[] = [];
  const hub = market.companies.find((item) => item.slug === job.company_slug);
  if (hub && hub.jobs >= MIN_JOBS) {
    links.push({
      href: companyPath(hub.slug),
      label: `All ${hub.name} jobs`,
      meta: `${hub.jobs} jobs in India`,
    });
  }
  for (const city of job.city_slugs) {
    const pair = market.city_roles.find((item) => item.city === city && item.role === role?.slug);
    if (role && pair) {
      links.push({
        href: cityRolePath(city, role.slug),
        label: `${role.name} jobs in ${cityNames.get(city) ?? city}`,
        meta: `${pair.jobs} jobs`,
      });
    }
  }
  if (role) {
    const skills = market.company_roles.find(
      (item) => item.company === job.company_slug && item.role === role.slug,
    );
    if (skills) {
      links.push({
        href: companySkillsPath(job.company_slug, role.slug),
        label: `${job.company} ${role.name} skills`,
        meta: `Counted from ${skills.jobs} jobs`,
      });
    }
    links.push({
      href: skillsPath(role.slug),
      label: `${role.name} skills`,
      meta: `Counted from ${role.jobs} jobs`,
    });
    links.push({
      href: atsRolePath(role.slug),
      label: `${role.name} resume ATS checker`,
      meta: 'Free, no sign-in',
    });
  }
  return links;
}

async function JobPage({ jobKey }: { jobKey: string }) {
  const [lookup, market] = await Promise.all([getMarketJob(jobKey), getJobMarket()]);
  if (lookup.state === 'missing') notFound();
  const trail = [
    { name: 'Home', path: '/' },
    { name: 'Jobs', path: '/jobs' },
  ];
  if (lookup.state === 'unavailable') {
    return (
      <PublicPage trail={trail}>
        <MarketUnavailable />
      </PublicPage>
    );
  }
  const { job } = lookup;
  const path = jobPath(job);
  const firstCity = job.city_slugs[0];
  const cityName = job.places.find((place) => place !== REMOTE);
  const years = experience(job);
  const links = market ? related(market, job) : [];
  const pageJob: PageJob = {
    key: job.key,
    path,
    url: job.url,
    title: job.title,
    company: job.company,
    location: job.location,
    skills: job.skills,
  };
  const facts = [
    ['Company', job.company],
    ['Location', job.location],
    ['Posted', formatDay(job.posted_on ?? job.first_seen)],
    ['Experience', years ?? 'Not stated'],
    ...(job.work_mode !== 'not_stated'
      ? [['Work mode', { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' }[job.work_mode]]]
      : []),
  ];

  return (
    <PublicPage
      trail={[
        ...trail,
        ...(firstCity && cityName ? [{ name: cityName, path: cityPath(firstCity) }] : []),
        { name: job.title, path },
      ]}
      data={indexable(market, job) ? [jobPosting(job)] : []}
    >
      {/* The job on the left; the visitor's match beside it, in view while they read.
          On phones the match comes right after the title. Sections keep the grid's gutter. */}
      <div
        className={cn(
          GUTTER,
          'grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-x-12 xl:grid-cols-[minmax(0,1fr)_24rem]',
          '[&_section]:px-0 sm:[&_section]:px-0 lg:[&_section]:px-0',
        )}
      >
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <Hero title={job.title}>
            <p>
              {job.company} · {job.location}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <ApplyButton job={pageJob} />
              <ShareButton job={pageJob} />
            </div>
          </Hero>
        </div>
        <aside className="pb-12 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:pt-8 lg:pb-16">
          <div className="lg:sticky lg:top-24">
            <JobFitPanel job={pageJob} />
          </div>
        </aside>
        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          {job.skills.length ? (
            <Section title="Skills this job asks for">
              <ul className="flex max-w-3xl flex-wrap gap-2">
                {job.skills.map((skill) => (
                  <li
                    key={skill}
                    className="bg-card rounded-full border px-3 py-1 text-sm font-medium"
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}

          <JobFitBreakdown job={pageJob} />

          <Section title="About this job">
            <dl className="grid max-w-3xl gap-x-8 gap-y-4 sm:grid-cols-2">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground text-sm">{label}</dt>
                  <dd className="mt-1 font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-10 max-w-3xl text-pretty whitespace-pre-line">{job.description}</div>
            <p className="text-muted-foreground mt-8 max-w-3xl text-sm">
              Copied from {job.company}’s careers site, where you apply. Listed here until{' '}
              {formatDay(job.valid_through)} unless the company takes it down sooner.
            </p>
            <div className="mt-6">
              <ApplyButton job={pageJob} />
            </div>
          </Section>
        </div>
      </div>

      {links.length ? (
        <Section title="Similar jobs and skills">
          <LinkGrid links={links} />
        </Section>
      ) : null}

      <FitCheckCta />
    </PublicPage>
  );
}
