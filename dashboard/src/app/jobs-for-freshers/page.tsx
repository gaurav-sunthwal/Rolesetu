import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { FaqList } from '@/components/landing/faq';
import { PublicPage } from '@/components/landing/public-page';
import { faqData } from '@/components/landing/structured-data';
import { ATS_CHECKER_PATH, type Faq } from '@/content/marketing';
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
  cityRolePath,
  enough,
  FRESHERS,
  getJobMarket,
  getMarketJobs,
  marketMetadata,
  MIN_JOBS,
  period,
  webPage,
} from '@/features/job-market/data';

const PATH = '/jobs-for-freshers';
const TITLE = 'Jobs for freshers in India: fresh tech jobs from company sites';
const HEADING = 'Jobs for freshers in India';

const FAQS: Faq[] = [
  {
    question: 'Which jobs count as fresher jobs here?',
    answer:
      'A job is listed for freshers when its posting says it is for freshers, or asks for no more than one year of experience. Everything else is left out, even when the title sounds junior.',
  },
  {
    question: 'Where do these jobs come from?',
    answer:
      'From companies’ own careers sites, collected every day. They are not reposts from job boards, and every job links to the company’s page, where you apply.',
  },
  {
    question: 'How do I stand out as a fresher with no experience?',
    answer:
      'Lead with projects that show the job’s skills in use, with a number in each bullet: users, requests a day, time saved. Check your resume with the free ATS score checker before you apply, so the lines a recruiter skims are your strongest.',
  },
];

async function describe() {
  const [market, jobs] = await Promise.all([getJobMarket(), getMarketJobs({ freshers: true })]);
  if (!market) return null;
  const total = jobs?.total ?? 0;
  return {
    market,
    jobs,
    total,
    description: `${total} tech jobs for freshers in India, posted ${period(market)} on companies’ own careers sites. Each asks for at most a year of experience and links to the company’s page to apply.`,
    indexable: enough(market, total),
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const page = await describe();
  if (!page) return { title: TITLE, robots: { index: false, follow: true } };
  return marketMetadata({
    title: TITLE,
    description: page.description,
    path: PATH,
    indexable: page.indexable,
  });
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FresherJobs />
    </Suspense>
  );
}

async function FresherJobs() {
  const trail = [
    { name: 'Home', path: '/' },
    { name: 'Jobs', path: '/jobs' },
    { name: 'Jobs for freshers', path: PATH },
  ];
  const page = await describe();
  if (!page) {
    return (
      <PublicPage trail={trail}>
        <MarketUnavailable />
      </PublicPage>
    );
  }
  const { market, jobs, total } = page;
  const cities = market.cities.filter((city) => city.fresher_jobs >= MIN_JOBS);

  return (
    <PublicPage trail={trail} data={[webPage(PATH, TITLE, page.description), faqData(FAQS)]}>
      <Hero title={HEADING}>
        <p>
          {total} tech jobs posted {period(market)} on companies’ own careers sites say they are for
          freshers, or ask for no more than a year of experience. Open one to read it, then apply on
          the company’s site.
        </p>
      </Hero>

      <Section title="Newest jobs for freshers">
        {jobs?.items.length ? (
          <>
            <JobList jobs={jobs.items} />
            {jobs.total > jobs.items.length ? (
              <p className="text-muted-foreground mt-4 text-sm">
                Showing the newest {jobs.items.length} of {jobs.total}. Pick a city below for more.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-muted-foreground">
            The job list could not be loaded right now. Refresh the page in a minute.
          </p>
        )}
      </Section>

      {cities.length ? (
        <Section title="Fresher jobs by city">
          <LinkGrid
            links={cities.map((city) => ({
              href: cityRolePath(city.slug, FRESHERS),
              label: `Fresher jobs in ${city.name}`,
              meta: `${city.fresher_jobs} jobs`,
            }))}
          />
        </Section>
      ) : null}

      <Section title="Before you apply">
        <p className="text-muted-foreground max-w-2xl text-pretty">
          Recruiters skim a fresher’s resume for projects that prove the job’s skills. Run it
          through the{' '}
          <Link href={ATS_CHECKER_PATH} className="text-foreground underline underline-offset-4">
            free ATS score checker
          </Link>{' '}
          first: it shows the exact lines to fix, without signing in.
        </p>
      </Section>

      <Section title="Questions about fresher jobs">
        <FaqList faqs={FAQS} />
      </Section>

      <Method market={market} />
      <FitCheckCta />
    </PublicPage>
  );
}
