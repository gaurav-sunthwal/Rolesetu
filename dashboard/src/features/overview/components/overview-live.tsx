'use client';

import { useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays } from 'date-fns';
import { ArrowUpRight, ChevronRight, Clock, X } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { StatusDot } from '@/features/applications/components/status-badge';
import {
  useApplications,
  useApplicationStats,
  useRecentApplications,
} from '@/features/applications/hooks';
import { STATUS_META } from '@/features/applications/status';
import { useCareerJobs } from '@/features/career-jobs/hooks';
import { bandOf } from '@/features/matches/score';
import { useRecentMatches } from '@/features/matches/hooks';
import { activityQueryKey, getActivity } from '@/features/overview/components/activity-heatmap';
import { useProfile } from '@/features/profile/hooks';
import { getExtensionStatus } from '@/features/settings/api';
import { useAuth } from '@/lib/auth-context';
import { errorMessage } from '@/lib/api/client';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';

export const PANEL = 'bg-card ring-border min-w-0 rounded-lg p-5 ring-1';
const LABEL = 'text-muted-foreground text-xs font-medium tracking-wider uppercase';
const ROW =
  'hover:bg-muted/60 -mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2.5 transition-colors duration-150';
const SKELETON = 'bg-muted animate-pulse rounded motion-reduce:animate-none';
const FRESH_JOBS = { companies: [], places: [], workModes: [], includeStretch: false };
const SETUP_DISMISSED = 'rolesetu.setup-dismissed';

/** Scraped company names sometimes arrive as page junk; never show that. */
export function displayCompany(name: string): string {
  const trimmed = name.trim();
  return !trimmed || trimmed.startsWith('<') || /back to search/i.test(trimmed)
    ? 'Unknown company'
    : trimmed;
}

/** Counts up to `target` over 300ms the first time it is shown; instant for reduced motion. */
function useCountUp(target: number): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = duration ? Math.min(1, (now - start) / duration) : 1;
      setValue(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

function CountUp({ value, suffix = '' }: { value: number; suffix?: string }) {
  return (
    <>
      {useCountUp(value)}
      {suffix}
    </>
  );
}

function SectionHead({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h3 className={LABEL}>{title}</h3>
      {action}
    </div>
  );
}

function SeeAll({ href, children = 'See all' }: { href: string; children?: ReactNode }) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:text-foreground text-sm transition-colors duration-150"
    >
      {children}
    </Link>
  );
}

function Empty({ text, action }: { text: string; action: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 py-4">
      <p className="text-muted-foreground text-sm">{text}</p>
      {action}
    </div>
  );
}

function Retry({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <p role="alert" className="text-destructive py-2 text-sm">
      {errorMessage(error)}{' '}
      <button type="button" className="font-medium underline" onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}

function greetingFor(hour: number): string {
  if (hour < 5) return 'Good evening';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Time-based greeting plus one line on where the hunt stands. */
export function OverviewGreeting() {
  const { user } = useAuth();
  const stats = useApplicationStats();
  const activity = useQuery({ queryKey: activityQueryKey, queryFn: getActivity });
  const firstName = user?.displayName?.trim().split(/\s+/)[0];
  const streak = activity.data?.streaks.current ?? 0;
  const due = stats.data?.follow_ups_due ?? 0;
  const summary = [
    streak > 0 ? `${streak}-day streak` : null,
    due > 0 ? `${due} ${due === 1 ? 'follow-up' : 'follow-ups'} due` : null,
  ].filter(Boolean);

  return (
    <div className="min-w-0">
      <h2 className="text-[1.75rem] leading-tight font-semibold">
        {greetingFor(new Date().getHours())}
        {firstName ? `, ${firstName}` : ''}
      </h2>
      <p className="text-muted-foreground mt-1 text-sm">
        {summary.length > 0 ? summary.join(' · ') : 'Here is where your job hunt stands'}
      </p>
    </div>
  );
}

/** Four headline figures in one row, split by hairlines instead of boxes. */
export function StatStrip() {
  const stats = useApplicationStats();
  const data = stats.data;

  if (stats.isError) return <Retry error={stats.error} onRetry={() => stats.refetch()} />;

  const cells: {
    label: string;
    value: number | null;
    suffix?: string;
    note: string;
    href?: string;
  }[] = [
    { label: 'Applied', value: data?.sent ?? null, note: data ? `${data.total} tracked` : '' },
    {
      label: 'Reply rate',
      value: data?.reply_rate === null ? null : Math.round((data?.reply_rate ?? 0) * 100),
      suffix: '%',
      note: data ? `${data.responded} of ${data.sent} heard back` : '',
    },
    {
      label: 'Interviews',
      value: data?.interviews ?? null,
      note: data ? `${data.offers} ${data.offers === 1 ? 'offer' : 'offers'}` : '',
    },
    {
      label: 'Need follow-up',
      value: data?.follow_ups_due ?? null,
      note: 'Waiting over a week',
      href: '/app/applications',
    },
  ];

  return (
    <div className="grid grid-cols-2 border-y md:grid-cols-4">
      {cells.map((cell, index) => {
        const body = (
          <>
            <p className={cn(LABEL, 'flex items-center gap-1.5')}>
              {cell.href ? <span className="bg-primary size-1.5 rounded-full" aria-hidden /> : null}
              {cell.label}
            </p>
            <p className="mt-2 font-mono text-4xl leading-none font-medium tabular-nums">
              {!data ? (
                <span className={cn(SKELETON, 'inline-block h-9 w-16 align-middle')} />
              ) : cell.value === null ? (
                '—'
              ) : (
                <CountUp value={cell.value} suffix={cell.suffix} />
              )}
            </p>
            <p className="text-muted-foreground mt-2 truncate text-xs">{cell.note || ' '}</p>
          </>
        );
        const cellClass = cn(
          'min-w-0 px-4 py-5 sm:px-5',
          index % 2 === 1 && 'border-l',
          index === 2 && 'md:border-l',
          index >= 2 && 'max-md:border-t',
        );
        return cell.href ? (
          <Link
            key={cell.label}
            href={cell.href}
            className={cn(
              cellClass,
              'hover:bg-muted/60 focus-visible:ring-ring rounded-none transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-inset',
            )}
          >
            {body}
          </Link>
        ) : (
          <div key={cell.label} className={cellClass}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

function RowSkeleton({ rows }: { rows: number }) {
  return (
    <ul aria-hidden className="flex flex-col">
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} className="flex items-center gap-3 py-3">
          <span className={cn(SKELETON, 'size-8 rounded-lg')} />
          <span className="flex flex-1 flex-col gap-1.5">
            <span className={cn(SKELETON, 'h-3.5 w-2/5')} />
            <span className={cn(SKELETON, 'h-3 w-1/4')} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Follow-ups that are due, then strong new matches from Fresh jobs: five rows at most. */
export function DoTodayList({ className }: { className?: string }) {
  const profile = useProfile();
  const applied = useApplications({ status: 'applied', search: '' });
  const hasEvidence = profile.data
    ? profile.data.skills.length + profile.data.experience.length + profile.data.projects.length > 0
    : false;
  const fresh = useCareerJobs(FRESH_JOBS, hasEvidence);

  const followUps = (applied.data?.pages[0]?.items ?? [])
    .filter((application) => application.needs_follow_up)
    .slice(0, 3);
  const jobs = (fresh.data?.pages[0]?.items ?? [])
    .filter((job) => (job.score ?? 0) >= 75)
    .slice(0, 5 - followUps.length);
  const loading = applied.isPending || (hasEvidence && fresh.isPending);

  return (
    <section className={cn(PANEL, className)}>
      <SectionHead title="Do today" action={<SeeAll href="/app/jobs" />} />
      {applied.isError ? (
        <Retry error={applied.error} onRetry={() => applied.refetch()} />
      ) : loading ? (
        <RowSkeleton rows={4} />
      ) : followUps.length + jobs.length === 0 ? (
        <Empty
          text="You're all caught up: nothing waiting over a week and no new strong matches."
          action={
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/app/jobs" />}
            >
              Browse fresh jobs
            </Button>
          }
        />
      ) : (
        <ul className="flex flex-col">
          {followUps.map((application) => {
            const days = differenceInCalendarDays(
              new Date(),
              new Date(application.applied_at ?? application.created_at),
            );
            return (
              <li key={application.id} className={ROW}>
                <span className="bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-lg">
                  <Clock className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {displayCompany(application.company)}
                  </span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {application.role}, waiting {days} days
                  </span>
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={<Link href="/app/applications" />}
                >
                  Follow up
                </Button>
              </li>
            );
          })}
          {jobs.map((job) => (
            <li key={job.id} className={ROW}>
              <span
                className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-lg font-mono text-sm font-medium tabular-nums"
                role="img"
                aria-label={`Match score ${job.score} out of 100: ${bandOf(job.score ?? 0).label}`}
              >
                {job.score}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{job.title}</span>
                <span className="text-muted-foreground block truncate text-xs">
                  {displayCompany(job.company)}, new match
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                nativeButton={false}
                render={<a href={job.url} target="_blank" rel="noopener noreferrer" />}
              >
                View
                <ArrowUpRight />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** How far applications get: each stage counts everything that reached it. */
export function PipelineFunnel({ className }: { className?: string }) {
  const stats = useApplicationStats();
  const data = stats.data;
  const stages = data
    ? [
        { label: 'Saved', value: data.total },
        { label: 'Applied', value: data.sent },
        { label: 'Replied', value: data.responded },
        { label: 'Interview', value: data.interviews },
        { label: 'Offer', value: data.offers },
      ]
    : [];

  return (
    <section className={cn(PANEL, className)}>
      <SectionHead title="Pipeline" />
      {stats.isError ? (
        <Retry error={stats.error} onRetry={() => stats.refetch()} />
      ) : !data ? (
        <div aria-hidden className="flex flex-col gap-4 py-1">
          {Array.from({ length: 5 }, (_, index) => (
            <span key={index} className={cn(SKELETON, 'h-6')} />
          ))}
        </div>
      ) : data.total === 0 ? (
        <Empty
          text="Track an application to see how far your applications get."
          action={
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/app/applications" />}
            >
              Open tracker
            </Button>
          }
        />
      ) : (
        <ol className="flex flex-col gap-3.5">
          {stages.map((stage, index) => {
            const previous = stages[index - 1]?.value;
            return (
              <li key={stage.label} className="min-w-0">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span>{stage.label}</span>
                  <span className="flex items-baseline gap-3">
                    {previous ? (
                      <span className="text-muted-foreground font-mono text-xs tabular-nums">
                        {Math.round((stage.value / previous) * 100)}%
                      </span>
                    ) : null}
                    <span className="w-10 text-right font-mono font-medium tabular-nums">
                      {stage.value}
                    </span>
                  </span>
                </div>
                <div className="bg-muted mt-1.5 h-1.5 overflow-hidden rounded-full">
                  <div
                    className="bg-foreground/70 h-full rounded-full"
                    style={{ width: `${(stage.value / data.total) * 100}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** The five latest tracked jobs. */
export function RecentApplications({ className }: { className?: string }) {
  const recent = useRecentApplications(5);
  const items = recent.data?.items ?? [];

  return (
    <section className={cn(PANEL, className)}>
      <SectionHead title="Recent applications" action={<SeeAll href="/app/applications" />} />
      {recent.isError ? (
        <Retry error={recent.error} onRetry={() => recent.refetch()} />
      ) : recent.isPending ? (
        <RowSkeleton rows={5} />
      ) : items.length === 0 ? (
        <Empty
          text="No applications yet. Press Apply on a job page and it lands here."
          action={
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href="/app/applications" />}
            >
              Add one
            </Button>
          }
        />
      ) : (
        <ul className="flex flex-col">
          {items.map((application) => (
            <li key={application.id}>
              <Link
                href="/app/applications"
                className={cn(ROW, 'focus-visible:ring-ring outline-none focus-visible:ring-2')}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{application.role}</span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {displayCompany(application.company)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs">
                  <StatusDot status={application.status} />
                  {STATUS_META[application.status].label}
                </span>
                <span className="text-muted-foreground hidden w-24 shrink-0 text-right text-xs sm:block">
                  {timeAgo(application.updated_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** One slim row until setup is complete; gone once done or dismissed. */
export function SetupProgress() {
  const profile = useProfile();
  const matches = useRecentMatches(1);
  const extension = useQuery({ queryKey: ['extension', 'status'], queryFn: getExtensionStatus });
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(SETUP_DISMISSED) === '1';
    } catch {
      return false;
    }
  });

  const steps = [
    {
      title: 'Build your profile',
      href: '/app/profile',
      done: (profile.data?.completeness ?? 0) >= 45,
    },
    {
      title: 'Check your first job',
      href: '/app/check',
      done: (matches.data?.items.length ?? 0) > 0,
    },
    {
      title: 'Connect the extension',
      href: '/app/settings',
      done: extension.data?.connected === true,
    },
    { title: 'Connect Gmail (soon)', href: null, done: false },
  ];
  const done = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);
  // Gmail is not available yet, so it alone never keeps the bar showing.
  const actionable = steps.some((step) => !step.done && step.href);

  if (dismissed || profile.isPending || matches.isPending || !next || !actionable) return null;

  function dismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(SETUP_DISMISSED, '1');
    } catch {
      // Without storage it simply shows again next visit.
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-4 border-b pb-3 text-sm">
      <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
        {done} of {steps.length} done
      </span>
      <div
        className="bg-muted h-1 w-24 shrink-0 overflow-hidden rounded-full"
        role="progressbar"
        aria-label="Setup progress"
        aria-valuenow={done}
        aria-valuemin={0}
        aria-valuemax={steps.length}
      >
        <div className="bg-primary h-full" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      {next.href ? (
        <Link
          href={next.href}
          className="hover:text-foreground flex min-w-0 items-center gap-1 truncate font-medium transition-colors duration-150"
        >
          <span className="truncate">{next.title}</span>
          <ChevronRight className="size-4 shrink-0" aria-hidden />
        </Link>
      ) : (
        <span className="text-muted-foreground truncate">{next.title}</span>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Hide setup progress"
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring ml-auto rounded-md p-1 transition-colors duration-150 outline-none focus-visible:ring-2"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
