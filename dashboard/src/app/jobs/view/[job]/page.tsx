import { ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { Suspense } from 'react';

import { PublicPage } from '@/components/landing/public-page';
import { MatchJobButton } from '@/features/job-market/match-job-button';
import { buttonVariants } from '@/components/ui/button';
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
} from '@/features/job-market/data';
import type { JobMarket, MarketJobDetail } from '@/lib/api/types';
import { SITE } from '@/lib/site';

type Props = { params: Promise<{ job: string }> };

const REMOTE = 'Remote';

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
  if (lookup.state === 'unavailable') {
    return { title: 'Job', robots: { index: false, follow: true } };
  }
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
    ...(job.employment_type ? { employmentType: job.employment_type } : {}),
    ...(cities.length || !remote
      ? {
          jobLocation: (cities.length ? cities : [null]).map((city) => ({
            '@type': 'Place',
            address: {
              '@type': 'PostalAddress',
              ...(city ? { addressLocality: city } : {}),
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
      <Hero title={job.title}>
        <p>
          {job.company} · {job.location}
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <a
            href={job.url}
            target="_blank"
            rel="noopener nofollow"
            className={buttonVariants({ size: 'lg' })}
          >
            Apply on company site
            <ExternalLink aria-hidden className="size-4" />
            <span className="sr-only">(opens {job.company}’s careers site)</span>
          </a>
          <MatchJobButton url={job.url} variant="outline">
            Check your fit
          </MatchJobButton>
        </div>
      </Hero>

      {job.skills.length ? (
        <Section title="Skills this job asks for">
          <ul className="flex max-w-3xl flex-wrap gap-2">
            {job.skills.map((skill) => (
              <li key={skill} className="bg-card rounded-full border px-3 py-1 text-sm font-medium">
                {skill}
              </li>
            ))}
          </ul>
          <div className="bg-muted/40 mt-8 max-w-3xl rounded-2xl border p-5 sm:p-6">
            <p className="font-medium">Which of these do you already have?</p>
            <p className="text-muted-foreground mt-2 text-pretty">
              Sign in free and add your resume. Each skill is marked strong, partial or missing,
              with the line from your resume that proves it, and you get a match score for this job.
            </p>
            <div className="mt-5">
              <MatchJobButton url={job.url}>See your match for this job</MatchJobButton>
            </div>
          </div>
        </Section>
      ) : null}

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
      </Section>

      {links.length ? (
        <Section title="Similar jobs and skills">
          <LinkGrid links={links} />
        </Section>
      ) : null}

      <FitCheckCta />
    </PublicPage>
  );
}
