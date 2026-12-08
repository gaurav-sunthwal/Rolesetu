import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { Display } from '@/components/brand/primitives';
import { GUTTER, PublicPage } from '@/components/landing/public-page';
import { BLOG_PATH } from '@/content/blog';
import {
  FitCheckCta,
  MarketUnavailable,
  PageSkeleton,
  Section,
} from '@/features/job-market/components';
import {
  cityPath,
  cityRolePath,
  formatDay,
  FRESHERS,
  getJobMarket,
  MIN_JOBS,
  skillsPath,
} from '@/features/job-market/data';
import {
  getTrendMonths,
  getTrendReport,
  monthLabel,
  percent,
  points,
  publishedOn,
  signedPercent,
  trendDescription,
  trendPath,
  trendTitle,
} from '@/features/trends/data';
import type { JobMarket, TrendReport } from '@/lib/api/types';
import { absoluteUrl, SITE } from '@/lib/site';

type Props = { params: Promise<{ month: string }> };

// A build needs at least one page; this one is a 404 until the first month has its post.
export async function generateStaticParams() {
  const months = await getTrendMonths();
  return months.length ? months.map(({ month }) => ({ month })) : [{ month: '2026-01' }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { month } = await params;
  const lookup = await getTrendReport(month);
  if (lookup.state === 'missing') notFound();
  if (lookup.state === 'unavailable') {
    return { title: 'Tech hiring trends', robots: { index: false, follow: true } };
  }
  const path = trendPath(month);
  const title = trendTitle(month);
  const description = trendDescription(month, lookup.report.jobs);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'article',
      siteName: SITE.name,
      url: path,
      title,
      description,
      publishedTime: publishedOn(month),
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ month }) => (
        <TrendPost month={month} />
      ))}
    </Suspense>
  );
}

const TH = 'p-3 font-medium';
const TD = 'text-muted-foreground p-3 text-right tabular-nums';

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50">
          <tr>
            {head.map((label, index) => (
              <th key={label} scope="col" className={index ? `${TH} text-right` : `${TH} pl-4`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest], index) => (
            <tr key={index} className="border-t">
              <th scope="row" className="p-3 pl-4 font-medium">
                {first}
              </th>
              {rest.map((cell, column) => (
                <td key={column} className={TD}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A link to today's page for a role or city, when it has enough jobs to exist. */
function linked(label: string, href: string | null) {
  return href ? (
    <Link href={href} className="text-primary underline-offset-4 hover:underline">
      {label}
    </Link>
  ) : (
    label
  );
}

async function TrendPost({ month }: { month: string }) {
  const [lookup, market] = await Promise.all([getTrendReport(month), getJobMarket()]);
  if (lookup.state === 'missing') notFound();
  const path = trendPath(month);
  const trail = [
    { name: 'Home', path: '/' },
    { name: 'Blog', path: BLOG_PATH },
  ];
  if (lookup.state === 'unavailable') {
    return (
      <PublicPage trail={trail}>
        <MarketUnavailable />
      </PublicPage>
    );
  }
  const { report } = lookup;
  const label = monthLabel(month);
  const before = report.previous_month ? monthLabel(report.previous_month) : null;
  const title = trendTitle(month);
  const published = publishedOn(month);

  return (
    <PublicPage
      trail={[...trail, { name: label, path }]}
      data={[
        {
          '@type': 'Article',
          '@id': absoluteUrl(path),
          mainEntityOfPage: absoluteUrl(path),
          headline: title,
          description: trendDescription(month, report.jobs),
          datePublished: published,
          dateModified: published,
          author: { '@id': `${SITE.url}/#organization` },
          publisher: { '@id': `${SITE.url}/#organization` },
          inLanguage: 'en',
        },
      ]}
    >
      <article>
        <section className={`${GUTTER} pt-8 pb-16 sm:pb-20`}>
          <Display as="h1" className="max-w-3xl">
            {title}
          </Display>
          <p className="text-muted-foreground mt-4 text-sm">
            <time dateTime={published}>{formatDay(published)}</time> · Counted on {report.days} days
            of {label}
          </p>
          <p className="text-muted-foreground mt-6 max-w-2xl text-lg text-pretty">
            On an average day in {label}, {report.jobs.toLocaleString('en-IN')} tech jobs in India
            were open on the company careers sites Rolesetu reads every morning
            {before && report.previous_jobs
              ? `, ${signedPercent((report.jobs - report.previous_jobs) / report.previous_jobs)} compared with ${before}`
              : ''}
            . These are the skills they asked for, where the fresher jobs were and which roles grew.
          </p>
        </section>

        <SkillsSection report={report} label={label} before={before} />
        <CitiesSection report={report} market={market} label={label} />
        <RolesSection report={report} market={market} before={before} />

        <Section title="How these numbers are counted">
          <p className="text-muted-foreground max-w-2xl text-pretty">
            Every morning Rolesetu reads the jobs posted in India in the last week on the careers
            sites of the companies it follows, and counts them by role, city and the skills each
            posting names. A month’s figures are the average of those daily counts, so a job open
            for a week counts once a day, as it would for someone looking that day. Skills are read
            from the postings by code, not guessed by AI.
          </p>
        </Section>
      </article>
      <FitCheckCta />
    </PublicPage>
  );
}

function SkillsSection({
  report,
  label,
  before,
}: {
  report: TrendReport;
  label: string;
  before: string | null;
}) {
  const [first, second] = report.skills;
  const risers = report.skills
    .filter((skill) => (skill.change ?? 0) >= 0.01)
    .sort((a, b) => (b.change ?? 0) - (a.change ?? 0));
  return (
    <Section title={`Top skills companies are hiring for, ${label}`}>
      {first && second ? (
        <p className="text-muted-foreground mb-8 max-w-2xl text-pretty">
          {first.name} was named in {percent(first.share)} of open jobs and {second.name} in{' '}
          {percent(second.share)}.
          {before && risers[0]
            ? ` ${risers[0].name} rose the most since ${before}, by ${points(risers[0].change ?? 0).replace('+', '')}.`
            : ''}
        </p>
      ) : null}
      <Table
        head={['Skill', 'Share of jobs', ...(before ? [`Since ${before}`] : [])]}
        rows={report.skills.map((skill) => [
          skill.name,
          percent(skill.share),
          ...(before && skill.change !== null ? [points(skill.change)] : []),
        ])}
      />
    </Section>
  );
}

function CitiesSection({
  report,
  market,
  label,
}: {
  report: TrendReport;
  market: JobMarket | null;
  label: string;
}) {
  const cities = report.cities
    .filter((city) => city.jobs >= MIN_JOBS)
    .sort((a, b) => b.fresher_jobs - a.fresher_jobs)
    .slice(0, 10);
  if (!cities.length) return null;
  const today = new Map(market?.cities.map((city) => [city.slug, city]) ?? []);
  const [top] = cities;
  return (
    <Section title={`Fresher jobs by city, ${label}`}>
      <p className="text-muted-foreground mb-8 max-w-2xl text-pretty">
        {top.name} had the most jobs open to freshers or up to a year of experience:{' '}
        {top.fresher_jobs} on an average day, {percent(top.fresher_jobs / top.jobs)} of its tech
        jobs.
      </p>
      <Table
        head={['City', 'Jobs open', 'Open to freshers', 'Share for freshers']}
        rows={cities.map((city) => {
          const now = today.get(city.slug);
          return [
            linked(
              city.name,
              now && now.fresher_jobs >= MIN_JOBS
                ? cityRolePath(city.slug, FRESHERS)
                : now && now.jobs >= MIN_JOBS
                  ? cityPath(city.slug)
                  : null,
            ),
            city.jobs.toLocaleString('en-IN'),
            city.fresher_jobs.toLocaleString('en-IN'),
            percent(city.fresher_jobs / city.jobs),
          ];
        })}
      />
    </Section>
  );
}

function RolesSection({
  report,
  market,
  before,
}: {
  report: TrendReport;
  market: JobMarket | null;
  before: string | null;
}) {
  const live = new Set(market?.roles.filter((role) => role.jobs >= MIN_JOBS).map((r) => r.slug));
  const link = (slug: string, name: string) =>
    linked(name, live.has(slug) ? skillsPath(slug) : null);
  const growing = report.roles
    .filter((role) => role.growth !== null)
    .sort((a, b) => (b.growth ?? 0) - (a.growth ?? 0))
    .slice(0, 8);
  if (before && growing.length) {
    const [top] = growing;
    return (
      <Section title="Fastest-growing roles">
        <p className="text-muted-foreground mb-8 max-w-2xl text-pretty">
          {top.name} jobs grew the most since {before}: {top.jobs} open on an average day, up from{' '}
          {top.previous_jobs}. Only roles with at least 20 open jobs in both months are compared.
        </p>
        <Table
          head={['Role', 'Jobs open', `In ${before}`, 'Change']}
          rows={growing.map((role) => [
            link(role.slug, role.name),
            role.jobs.toLocaleString('en-IN'),
            (role.previous_jobs ?? 0).toLocaleString('en-IN'),
            signedPercent(role.growth ?? 0),
          ])}
        />
      </Section>
    );
  }
  const largest = report.roles.slice(0, 8);
  if (!largest.length) return null;
  return (
    <Section title="Roles with the most openings">
      <p className="text-muted-foreground mb-8 max-w-2xl text-pretty">
        Growth is shown from next month, once there is a month to compare with.
      </p>
      <Table
        head={['Role', 'Jobs open', 'Open to freshers']}
        rows={largest.map((role) => [
          link(role.slug, role.name),
          role.jobs.toLocaleString('en-IN'),
          role.fresher_jobs.toLocaleString('en-IN'),
        ])}
      />
    </Section>
  );
}
