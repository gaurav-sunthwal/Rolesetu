'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BriefcaseBusiness } from 'lucide-react';
import Link from 'next/link';

import { EmptyState, ErrorState } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getJobDetail } from '@/features/career-jobs/api';
import {
  ApplyButton,
  JobFitBreakdown,
  JobFitPanel,
  ShareButton,
  type PageJob,
} from '@/features/job-market/job-fit';
import { experience, formatDay, jobPath } from '@/features/job-market/paths';
import { ApiError } from '@/lib/api/client';

const WORK_MODE = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' } as const;

function BackLink() {
  return (
    <Link
      href="/app/jobs"
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Fresh jobs
    </Link>
  );
}

/** One Fresh job in the dashboard, laid out like its public page: the job, and your match beside it. */
export function JobView({ jobKey }: { jobKey: string }) {
  const detail = useQuery({
    queryKey: ['job-detail', jobKey],
    queryFn: () => getJobDetail(jobKey),
    // A job that left the site stays gone.
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });

  if (detail.isPending) {
    return (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          <Skeleton className="h-10 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }
  if (detail.isError) {
    const gone = detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <div className="space-y-6">
        <BackLink />
        {gone ? (
          <EmptyState
            icon={BriefcaseBusiness}
            title="This job is no longer listed"
            body="The company took it down or it is more than a week old. Fresh jobs has today's jobs."
          />
        ) : (
          <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
        )}
      </div>
    );
  }

  const job = detail.data;
  const pageJob: PageJob = {
    key: job.key,
    path: jobPath(job),
    url: job.url,
    title: job.title,
    company: job.company,
    location: job.location,
    skills: job.skills,
  };
  const years = experience(job);
  const facts = [
    ['Company', job.company],
    ['Location', job.location],
    ['Posted', formatDay(job.posted_on ?? job.first_seen)],
    ['Experience', years ?? 'Not stated'],
    ...(job.work_mode !== 'not_stated' ? [['Work mode', WORK_MODE[job.work_mode]]] : []),
  ];

  return (
    <div className="grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 lg:col-start-1 lg:row-start-1">
        <BackLink />
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          {job.title}
        </h1>
        <p className="text-muted-foreground mt-2 text-lg">
          {job.company} · {job.location}
        </p>
        <div className="flex flex-wrap gap-3 pt-6 pb-10">
          <ApplyButton job={pageJob} />
          <ShareButton job={pageJob} />
        </div>
      </div>

      <aside className="pb-10 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="lg:sticky lg:top-6">
          <JobFitPanel job={pageJob} />
        </div>
      </aside>

      <div className="min-w-0 lg:col-start-1 lg:row-start-2">
        {job.skills.length ? (
          <section className="border-t border-dashed py-10">
            <h2 className="text-xl font-medium tracking-tight">Skills this job asks for</h2>
            <ul className="mt-6 flex flex-wrap gap-2">
              {job.skills.map((skill) => (
                <li
                  key={skill}
                  className="bg-card rounded-full border px-3 py-1 text-sm font-medium"
                >
                  {skill}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <JobFitBreakdown job={pageJob} />

        <section className="border-t border-dashed py-10">
          <h2 className="text-xl font-medium tracking-tight">About this job</h2>
          <dl className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground text-sm">{label}</dt>
                <dd className="mt-1 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 text-pretty whitespace-pre-line">{job.description}</div>
          <p className="text-muted-foreground mt-8 text-sm">
            Copied from {job.company}’s careers site, where you apply. Listed until{' '}
            {formatDay(job.valid_through)} unless the company takes it down sooner.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ApplyButton job={pageJob} />
            <Button
              variant="ghost"
              size="lg"
              nativeButton={false}
              render={<Link href="/app/jobs" />}
            >
              Back to Fresh jobs
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
