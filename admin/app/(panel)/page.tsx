'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { BarList, INK, SplitBar, TrendChart } from '@/components/charts';
import { Icon } from '@/components/NavLinks';
import { Card, ErrorNote, Skeleton, Tabs, pill } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import type {
  AiCallSummary,
  BillingOverview,
  DailyActivity,
  PaymentFunnel,
  Stats,
  UnusualActivity,
} from '@/lib/types';

const n = (value: number) => value.toLocaleString('en-IN');

// Days are counted in UTC, the same as the Activity page.
const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

const today = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

type QueryState = { isPending: boolean; isError: boolean; error: unknown };

/** A card's title row, with a quiet link to the page behind it. */
function CardHead({ title, note, href }: { title: string; note?: string; href?: string }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-ink text-[15px] font-medium">{title}</h2>
        {note && <p className="text-ink-3 mt-0.5 text-xs">{note}</p>}
      </div>
      {href && (
        <Link
          href={href}
          className="text-ink-3 hover:text-ink -mr-1 shrink-0 rounded-md px-1 text-xs transition-colors duration-150"
        >
          View all
        </Link>
      )}
    </div>
  );
}

/** One figure with its label and what it compares to. */
function Stat({
  label,
  value,
  note,
  href,
  state,
  total,
  alarm,
}: {
  label: string;
  value: string | undefined;
  note?: ReactNode;
  href: string;
  state: QueryState;
  total?: boolean;
  alarm?: boolean;
}) {
  return (
    <Link
      href={href}
      className="bg-card ring-line block rounded-2xl p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 transition-colors duration-150 hover:bg-[#fcfcfc]"
    >
      <p className="text-ink-2 flex items-center gap-1.5 text-sm">
        {alarm && <Icon name="alert" className="text-bad size-4" />}
        {label}
      </p>
      {state.isPending ? (
        <Skeleton className="mt-3 h-8 w-28" />
      ) : state.isError ? (
        <p className="text-ink-3 mt-3 text-sm">Could not load</p>
      ) : (
        <p
          className={`mt-2 text-[28px] leading-none font-medium tabular-nums ${alarm ? 'text-bad' : 'text-ink'}`}
        >
          <span className={total ? 'ledger-total inline-block' : undefined}>{value}</span>
        </p>
      )}
      {note && !state.isPending && !state.isError && (
        <p className="text-ink-3 mt-3 text-xs">{note}</p>
      )}
    </Link>
  );
}

const METRICS = [
  { value: 'signups', label: 'Sign-ups', unit: 'sign-ups' },
  { value: 'job_checks', label: 'Job checks', unit: 'job checks' },
  { value: 'applications', label: 'Applications', unit: 'applications' },
] as const;
type Metric = (typeof METRICS)[number]['value'];
const RANGES = [7, 14, 30] as const;

/** The main chart: one count per day, compared with the period before it. */
function Growth() {
  const [metric, setMetric] = useState<Metric>('signups');
  const [range, setRange] = useState<(typeof RANGES)[number]>(14);
  // Twice the range, so this period can be compared with the one before it.
  const start = daysAgo(range * 2 - 1);
  const end = daysAgo(0);
  const daily = useQuery({
    queryKey: ['admin', 'daily', start, end],
    queryFn: () => api<DailyActivity[]>('/admin/daily', { params: { start, end } }),
  });
  const chosen = METRICS.find((item) => item.value === metric) ?? METRICS[0];
  const days = daily.data ?? [];
  const current = days.slice(-range).map((day) => ({ day: day.day, value: day[metric] }));
  const before = days.slice(0, -range).reduce((sum, day) => sum + day[metric], 0);
  const total = current.reduce((sum, point) => sum + point.value, 0);
  const change = before > 0 ? Math.round(((total - before) * 100) / before) : null;

  return (
    <Card className="p-5 lg:col-span-2">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs label="What to chart" tabs={METRICS} value={metric} onChange={setMetric} />
        <div className="flex gap-1" role="group" aria-label="Period">
          {RANGES.map((days) => (
            <button
              key={days}
              onClick={() => setRange(days)}
              aria-pressed={range === days}
              className={pill(range === days)}
            >
              {days}d
            </button>
          ))}
        </div>
      </div>
      {daily.isError ? (
        <ErrorNote message={errorMessage(daily.error)} onRetry={() => void daily.refetch()} />
      ) : (
        <>
          <div className="mb-4">
            {daily.isPending ? (
              <Skeleton className="h-9 w-32" />
            ) : (
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-ink text-[32px] leading-none font-medium tabular-nums">
                  {n(total)}
                </span>
                <span className="text-ink-2 text-sm">
                  {chosen.unit} in the last {range} days
                </span>
                {change !== null && (
                  <span
                    className={`text-xs tabular-nums ${change >= 0 ? 'text-good' : 'text-bad'}`}
                  >
                    {change >= 0 ? '+' : ''}
                    {change}% vs the {range} days before
                  </span>
                )}
              </p>
            )}
          </div>
          {daily.isPending ? (
            <Skeleton className="h-[300px] w-full rounded-xl" />
          ) : (
            <TrendChart points={current} unit={chosen.unit} />
          )}
        </>
      )}
    </Card>
  );
}

/** The last 24 hours as a short list of figures, next to the main chart. */
function LastDay({
  stats,
  ai,
}: {
  stats: { data?: Stats } & QueryState;
  ai: { data?: AiCallSummary } & QueryState;
}) {
  const failedLinks = stats.data?.sites.reduce((sum, site) => sum + site.failed, 0) ?? 0;
  const rows: { label: string; value?: number; href: string; bad?: boolean; note?: string }[] = [
    { label: 'Errors', value: stats.data?.errors_today, href: '/errors', bad: true },
    { label: 'Job links read', value: stats.data?.previews_today, href: '/previews' },
    {
      label: 'Links that failed',
      value: stats.data ? failedLinks : undefined,
      href: '/previews?show=failed',
      bad: true,
    },
    { label: 'Paid page reads', value: stats.data?.paid_reads_today, href: '/paid-reads' },
    {
      label: 'AI calls',
      value: ai.data?.total,
      href: '/ai-calls',
      note: ai.data
        ? `${n(ai.data.by_source.extension ?? 0)} extension · ${n(ai.data.by_source.resume ?? 0)} resume`
        : undefined,
    },
    { label: 'AI calls that failed', value: ai.data?.failed, href: '/ai-calls', bad: true },
  ];
  return (
    <Card className="p-5">
      <CardHead title="Last 24 hours" />
      <ul className="divide-line divide-y">
        {rows.map((row) => {
          const pending = row.value === undefined;
          const alarm = row.bad && (row.value ?? 0) > 0;
          return (
            <li key={row.label}>
              <Link
                href={row.href}
                className="hover:bg-raised -mx-2 flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors duration-150"
              >
                <span className="min-w-0">
                  <span className="text-ink-2 flex items-center gap-1.5 text-sm">
                    {alarm && <span className="bg-bad size-1.5 rounded-full" aria-hidden />}
                    {row.label}
                  </span>
                  {row.note && <span className="text-ink-3 block text-xs">{row.note}</span>}
                </span>
                {pending ? (
                  <Skeleton className="h-4 w-10" />
                ) : (
                  <span
                    className={`text-base font-medium tabular-nums ${alarm ? 'text-bad' : 'text-ink'}`}
                  >
                    {n(row.value ?? 0)}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {(stats.isError || ai.isError) && (
        <p className="text-ink-3 mt-3 text-xs">
          Some of these could not load. Reload to try again.
        </p>
      )}
    </Card>
  );
}

const listLoading = (
  <div className="space-y-5" role="status" aria-label="Loading">
    {['w-1/3', 'w-1/2', 'w-2/5', 'w-1/4'].map((width) => (
      <div key={width} className="space-y-2.5">
        <Skeleton className={`h-3 ${width}`} />
        <Skeleton className="h-1.5 w-full rounded-full" />
      </div>
    ))}
  </div>
);

/** A card holding one ranked list, with its own loading and error state. */
function ListCard({
  title,
  note,
  href,
  state,
  onRetry,
  children,
}: {
  title: string;
  note: string;
  href: string;
  state: QueryState;
  onRetry: () => void;
  children: () => ReactNode;
}) {
  return (
    <Card className="p-5">
      <CardHead title={title} note={note} href={href} />
      {state.isPending ? (
        listLoading
      ) : state.isError ? (
        <ErrorNote message={errorMessage(state.error)} onRetry={onRetry} />
      ) : (
        children()
      )}
    </Card>
  );
}

function Dashboard() {
  const stats = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api<Stats>('/admin/stats'),
  });
  // Each block has its own request, sent at the same time, so one failing leaves the rest.
  const aiCalls = useQuery({
    queryKey: ['admin', 'ai-calls', 'summary', 24],
    queryFn: () => api<AiCallSummary>('/admin/ai-calls/summary', { params: { hours: '24' } }),
  });
  // The same requests as the Payments and Payment funnel pages, so opening them next is instant.
  const billing = useQuery({
    queryKey: ['admin', 'billing', 'overview'],
    queryFn: () => api<BillingOverview>('/admin/billing'),
  });
  const funnel = useQuery({
    queryKey: ['payment-funnel', 30],
    queryFn: () => api<PaymentFunnel>('/admin/billing/funnel?days=30'),
  });

  const money = (paise: number) => formatMoney(paise, billing.data?.currency);
  const signupsWeek = stats.data?.daily.slice(-7).reduce((sum, day) => sum + day.signups, 0);
  const errors = stats.data?.errors_today ?? 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      <header>
        <p className="text-ink-3 text-sm">Today</p>
        <h1 className="text-ink text-2xl leading-tight font-medium sm:text-[28px]">
          {today.format(new Date())}
        </h1>
      </header>

      <UnusualActivityAlert />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="col-span-2 h-full lg:col-span-1">
          <Stat
            label="Total earned, after refunds"
            value={billing.data && money(billing.data.revenue_total)}
            note={billing.data && `${money(billing.data.revenue_30d)} in the last 30 days`}
            href="/billing"
            state={billing}
            total
          />
        </div>
        <Stat
          label="On Pro"
          value={billing.data && n(billing.data.pro_now)}
          note={
            billing.data &&
            `${n(billing.data.paying_now)} paying · ${n(billing.data.granted_now)} free`
          }
          href="/billing"
          state={billing}
        />
        <Stat
          label="Users"
          value={stats.data && n(stats.data.users)}
          note={signupsWeek !== undefined && `+${n(signupsWeek)} in the last 7 days`}
          href="/users"
          state={stats}
        />
        <div className="col-span-2 h-full sm:col-span-1">
          <Stat
            label="Errors, last 24 hours"
            value={stats.data && n(errors)}
            note={errors > 0 ? 'Open to see what broke' : 'Nothing broke'}
            href="/errors"
            state={stats}
            alarm={errors > 0}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
        <Growth />
        <LastDay stats={stats} ai={aiCalls} />
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
        <ListCard
          title="Payment funnel"
          note="People who reached each step, last 30 days"
          href="/payment-funnel"
          state={funnel}
          onRetry={() => void funnel.refetch()}
        >
          {() =>
            funnel.data && (
              <BarList
                unit="people"
                rows={funnel.data.steps.map((step, index, steps) => ({
                  label: step.label,
                  value: step.users,
                  lead: index === steps.length - 1,
                }))}
              />
            )
          }
        </ListCard>

        <ListCard
          title="Who uses what"
          note="Out of everyone who signed up"
          href="/users"
          state={stats}
          onRetry={() => void stats.refetch()}
        >
          {() =>
            stats.data && (
              <div className="space-y-6">
                <BarList
                  unit="people"
                  rows={[
                    { label: 'Signed up', value: stats.data.users },
                    { label: 'Made a profile', value: stats.data.users_with_profile },
                    { label: 'Connected the extension', value: stats.data.extension_connected },
                    {
                      label: 'Used the extension this week',
                      value: stats.data.extension_active_week,
                      lead: true,
                    },
                    { label: 'Connected Gmail', value: stats.data.gmail_connected },
                  ]}
                />
                {billing.data && (
                  <SplitBar
                    parts={[
                      {
                        label: 'Paying for Pro',
                        value: billing.data.paying_now,
                        color: INK.accent,
                      },
                      {
                        label: 'Pro given free',
                        value: billing.data.granted_now,
                        color: INK.neutral,
                      },
                    ]}
                  />
                )}
              </div>
            )
          }
        </ListCard>

        <ListCard
          title="Job links by site"
          note="Pasted on the landing page, last 24 hours"
          href="/previews"
          state={stats}
          onRetry={() => void stats.refetch()}
        >
          {() =>
            stats.data &&
            (stats.data.sites.length === 0 ? (
              <p className="text-ink-3 py-8 text-center text-sm">
                No job links in the last 24 hours
              </p>
            ) : (
              <BarList
                unit="links read"
                extraLabel="failed"
                rows={stats.data.sites.map((site) => ({
                  label: site.host,
                  value: site.read,
                  extra: site.failed,
                }))}
              />
            ))
          }
        </ListCard>
      </div>
    </div>
  );
}

/** Shown only when an account that is not paused made changes faster than a person can. */
function UnusualActivityAlert() {
  const activity = useQuery({
    queryKey: ['admin', 'unusual-activity'],
    queryFn: () => api<UnusualActivity>('/admin/unusual-activity'),
  });
  const active = activity.data?.rows.filter((row) => row.suspended_at === null) ?? [];
  if (active.length === 0) return null;
  return (
    <Link
      href="/unusual-activity"
      className="flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200 transition-colors duration-150 hover:bg-amber-100/60"
    >
      <Icon name="shield" className="size-[18px] shrink-0 text-amber-700" />
      <span className="min-w-0 flex-1 text-sm text-amber-950">
        {active.length === 1
          ? `${active[0]?.email} made changes faster than a person can`
          : `${active.length} accounts made changes faster than a person can`}
      </span>
      <span className="shrink-0 text-xs text-amber-800">Review</span>
    </Link>
  );
}

export default function DashboardPage() {
  return <Dashboard />;
}
