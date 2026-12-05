import { ArrowRight, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Display } from '@/components/brand/primitives';
import { LandingCta } from '@/components/landing/landing-cta';
import { GUTTER } from '@/components/landing/public-page';
import { featurePath } from '@/content/marketing';
import { formatDay, period } from '@/features/job-market/data';
import type { JobMarket, MarketJob } from '@/lib/api/types';
import { cn } from '@/lib/utils';

type SkillCount = JobMarket['skills'][number];

export function Section({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn(GUTTER, 'border-t border-dashed py-16 sm:py-20', className)}>
      <h2 className="text-2xl font-medium tracking-tight">{title}</h2>
      <div className="mt-8">{children}</div>
    </section>
  );
}

/** How many of `total` jobs name each skill, most asked for first. */
export function SkillTable({ skills, total }: { skills: SkillCount[]; total: number }) {
  return (
    <div className="overflow-x-auto rounded-2xl border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50">
          <tr>
            <th scope="col" className="p-3 pl-4 font-medium">
              Skill
            </th>
            <th scope="col" className="p-3 text-right font-medium">
              Jobs asking for it
            </th>
            <th scope="col" className="p-3 pr-4 text-right font-medium">
              Share of jobs
            </th>
          </tr>
        </thead>
        <tbody>
          {skills.map((skill) => (
            <tr key={skill.name} className="border-t">
              <th scope="row" className="p-3 pl-4 font-medium">
                {skill.name}
              </th>
              <td className="text-muted-foreground p-3 text-right tabular-nums">{skill.jobs}</td>
              <td className="text-muted-foreground p-3 pr-4 text-right tabular-nums">
                {Math.round((skill.jobs / total) * 100)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function experience(job: MarketJob): string | null {
  if (job.min_years === null) return null;
  if (job.max_years !== null && job.max_years !== job.min_years) {
    return `${job.min_years}–${job.max_years} years`;
  }
  return job.min_years === 0 ? 'Freshers' : `${job.min_years}+ years`;
}

/** Jobs that open on the company's own careers site. */
export function JobList({ jobs }: { jobs: MarketJob[] }) {
  return (
    <ul className="divide-y rounded-2xl border">
      {jobs.map((job) => {
        const years = experience(job);
        return (
          <li key={job.url}>
            <a
              href={job.url}
              target="_blank"
              rel="noopener nofollow"
              className="hover:bg-muted/40 focus-visible:ring-ring/60 flex items-start justify-between gap-4 p-4 outline-none focus-visible:ring-2"
            >
              <span className="min-w-0">
                <span className="block font-medium">{job.title}</span>{' '}
                <span className="text-muted-foreground mt-1 block text-sm">
                  {job.company} · {job.location}
                  {years ? ` · ${years}` : ''} · Posted {formatDay(job.posted_on ?? job.first_seen)}
                </span>
              </span>
              <ExternalLink aria-hidden className="text-muted-foreground mt-1 size-4 shrink-0" />
              <span className="sr-only">(opens the company’s careers site)</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export type GridLink = { href: string; label: string; meta: string };

export function LinkGrid({ links }: { links: GridLink[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {links.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className="group bg-card hover:border-foreground/30 focus-visible:ring-ring/60 flex h-full items-center justify-between gap-3 rounded-xl border p-4 transition-colors outline-none focus-visible:ring-2"
          >
            <span>
              <span className="block font-medium">{link.label}</span>{' '}
              <span className="text-muted-foreground block text-sm">{link.meta}</span>
            </span>
            <ArrowRight className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Sends the visitor to the free job check, the one thing these pages lead to. */
export function FitCheckCta() {
  return (
    <section className={cn(GUTTER, 'border-t border-dashed py-20 sm:py-24')}>
      <Display>Check your fit for any of these jobs</Display>
      <p className="text-muted-foreground mt-6 max-w-xl text-lg text-pretty">
        Paste a job link to see every skill it asks for, free and without signing in. Add your
        resume and each skill is marked strong, partial or missing, with the line that proves it.
      </p>
      <div className="mt-9 flex flex-wrap items-center gap-3">
        <LandingCta />
        <Link
          href="/"
          className="text-primary inline-flex items-center gap-2 py-3 text-sm font-medium hover:underline"
        >
          Check a job link free
          <ArrowRight className="size-4" />
        </Link>
        <Link
          href={featurePath('job-match-score')}
          className="text-primary inline-flex items-center gap-2 py-3 text-sm font-medium hover:underline"
        >
          How the match score works
        </Link>
      </div>
    </section>
  );
}

export function MarketUnavailable() {
  return (
    <section className={cn(GUTTER, 'py-16')}>
      <h2 className="text-xl font-medium tracking-tight">This week’s jobs could not be loaded</h2>
      <p className="text-muted-foreground mt-3 max-w-xl">
        Our server did not answer. Refresh the page in a minute, or check a job link on the{' '}
        <Link href="/" className="text-primary underline-offset-4 hover:underline">
          home page
        </Link>{' '}
        in the meantime.
      </p>
    </section>
  );
}

export function Hero({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cn(GUTTER, 'pt-8 pb-16 sm:pb-20')}>
      <Display as="h1" className="max-w-3xl sm:text-6xl">
        {title}
      </Display>
      <div className="text-muted-foreground mt-6 max-w-2xl space-y-4 text-lg text-pretty">
        {children}
      </div>
    </section>
  );
}

export function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-5 py-16" aria-busy="true">
      <div className="bg-muted h-12 max-w-xl animate-pulse rounded-lg motion-reduce:animate-none" />
      <div className="bg-muted mt-6 h-24 max-w-2xl animate-pulse rounded-lg motion-reduce:animate-none" />
    </div>
  );
}

/** Where the numbers come from, said the same way on every page. */
export function Method({ market }: { market: JobMarket }) {
  return (
    <Section title="How these numbers are counted">
      <p className="text-muted-foreground max-w-2xl text-pretty">
        Every morning Rolesetu reads the careers sites of more than 50 companies and keeps the jobs
        in India posted {period(market)}. Each job is filed under a role from its title, and its
        skills are read from the description with the same skill dictionary the match score uses; no
        AI model guesses them. A skill counts once per job, however often the job mentions it.
        {market.collected_at ? ` Last updated ${formatDay(market.collected_at)}.` : ''}
      </p>
    </Section>
  );
}
