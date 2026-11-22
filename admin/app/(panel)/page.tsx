'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Suspense, useId } from 'react';

import { ActivityChart } from '@/components/ActivityChart';
import { Icon } from '@/components/NavLinks';
import {
  Card,
  Empty,
  ErrorNote,
  Loading,
  Skeleton,
  StatsLoading,
  Tabs,
  cardSurface,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import type { AiCallSummary, BillingOverview, Stats } from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const n = (value: number) => value.toLocaleString('en-IN');

const SECTIONS = [
  { value: 'overview', label: 'Overview' },
  { value: 'trends', label: 'Trends' },
  { value: 'sites', label: 'Sites' },
] as const;
type Section = (typeof SECTIONS)[number]['value'];

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

/** A small line chart of one count per day, drawn to fill its box. */
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const id = useId();
  if (values.length < 2) return null;
  const top = Math.max(1, ...values);
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 100;
    const y = 28 - (value / top) * 24;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  return (
    <svg
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      className={`h-8 w-full ${color}`}
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.25" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,30 ${points.join(' ')} 100,30`} fill={`url(#${id})`} />
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

type Tile = {
  label: string;
  value: number;
  href: string;
  icon: Parameters<typeof Icon>[0]['name'];
  tone: string;
  note?: string;
  trend?: { values: number[]; color: string };
  more?: { href: string; label: string }[];
};

/** One count. The tile opens the list behind it; `more` links open parts of it. */
function StatTile({ tile }: { tile: Tile }) {
  return (
    <div
      className={`${cardSurface} group relative flex flex-col p-4 transition hover:-translate-y-0.5`}
    >
      <Link
        href={tile.href}
        className="absolute inset-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-indigo-500"
        aria-label={`${tile.label}: ${n(tile.value)}. Open the list`}
      />
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-zinc-500">{tile.label}</p>
        <span
          className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${tile.tone}`}
        >
          <Icon name={tile.icon} className="size-4" />
        </span>
      </div>
      <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">
        {n(tile.value)}
      </p>
      {tile.note && <p className="mt-0.5 text-xs text-zinc-500">{tile.note}</p>}
      {tile.trend && (
        <div className="mt-2">
          <Sparkline values={tile.trend.values} color={tile.trend.color} />
        </div>
      )}
      {tile.more && tile.more.length > 0 && (
        <div className="relative mt-3 flex flex-wrap gap-1.5">
          {tile.more.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full bg-zinc-900/[0.04] px-2.5 py-1 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-900/[0.08] hover:text-zinc-950"
            >
              {item.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

/** The last 24 hours at a glance, at the top of the page. */
function Today({
  stats,
  ai,
  billing,
}: {
  stats: Stats | undefined;
  ai: AiCallSummary | undefined;
  billing: BillingOverview | undefined;
}) {
  const items = [
    {
      label: 'Errors',
      value: stats?.errors_today,
      href: '/errors',
      alarm: (stats?.errors_today ?? 0) > 0,
    },
    {
      label: 'Previews',
      value: stats?.previews_today,
      href: '/previews',
      alarm: false,
    },
    {
      label: 'Paid reads',
      value: stats?.paid_reads_today,
      href: '/paid-reads',
      alarm: false,
    },
    { label: 'AI calls', value: ai?.total, href: '/ai-calls', alarm: false },
  ];
  return (
    <section className="animate-rise relative overflow-hidden rounded-3xl bg-zinc-950 p-5 text-white shadow-xl shadow-indigo-950/20 sm:p-7">
      <div
        aria-hidden
        className="absolute -top-24 -right-16 size-64 rounded-full bg-indigo-500/40 blur-3xl"
      />
      <div
        aria-hidden
        className="absolute -bottom-28 -left-10 size-56 rounded-full bg-sky-400/25 blur-3xl"
      />
      <div className="relative">
        <h1 className="sr-only">Dashboard</h1>
        <p className="text-sm text-white/60">{greeting()}</p>
        <Link href="/billing" className="group mt-3 block rounded-2xl focus-visible:outline-2">
          <span className="block text-[11px] font-semibold tracking-widest text-white/40 uppercase">
            Total earned, after refunds
          </span>
          {billing ? (
            <span className="mt-1 block text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
              {formatMoney(billing.revenue_total, billing.currency)}
            </span>
          ) : (
            <span className="mt-2 block h-10 w-40 animate-pulse rounded-lg bg-white/10" />
          )}
          <span className="mt-3 flex flex-wrap gap-1.5 text-xs">
            {billing && (
              <>
                <span className="rounded-full bg-emerald-400/15 px-2.5 py-1 font-semibold text-emerald-200 ring-1 ring-emerald-300/20">
                  {formatMoney(billing.revenue_30d, billing.currency)} in 30 days
                </span>
                <span className="rounded-full bg-white/[0.08] px-2.5 py-1 font-semibold text-white/80 ring-1 ring-white/10">
                  {n(billing.pro_now)} on Pro
                </span>
              </>
            )}
            {stats && (
              <span className="rounded-full bg-white/[0.08] px-2.5 py-1 font-semibold text-white/80 ring-1 ring-white/10">
                {n(stats.users)} users
              </span>
            )}
            <span className="px-1 py-1 font-semibold text-white/50 group-hover:text-white/80">
              Payments <span aria-hidden>→</span>
            </span>
          </span>
        </Link>
        <p className="mt-6 text-[11px] font-semibold tracking-widest text-white/40 uppercase">
          Last 24 hours
        </p>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {items.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`rounded-2xl px-2.5 py-2.5 ring-1 transition active:scale-95 sm:px-4 ${item.alarm ? 'bg-rose-500/20 ring-rose-400/40' : 'bg-white/[0.06] ring-white/10 hover:bg-white/10'}`}
            >
              {item.value === undefined ? (
                <span className="block h-7 w-10 animate-pulse rounded-md bg-white/10" />
              ) : (
                <span
                  className={`block text-xl font-bold tabular-nums sm:text-2xl ${item.alarm ? 'text-rose-200' : ''}`}
                >
                  {n(item.value)}
                </span>
              )}
              <span className="block truncate text-[11px] text-white/55">{item.label}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function Overview({ stats }: { stats: Stats }) {
  const days = stats.daily;
  const signupsWeek = days.slice(-7).reduce((sum, day) => sum + day.signups, 0);
  const checksWeek = days.slice(-7).reduce((sum, day) => sum + day.job_checks, 0);
  const tiles: Tile[] = [
    {
      label: 'Users',
      value: stats.users,
      href: '/users',
      icon: 'users',
      tone: 'bg-indigo-50 text-indigo-600',
      note: `+${n(signupsWeek)} in the last 7 days`,
      trend: {
        values: days.map((day) => day.signups),
        color: 'text-indigo-500',
      },
      more: [
        {
          href: '/users?has=profile',
          label: `${n(stats.users_with_profile)} with a profile`,
        },
      ],
    },
    {
      label: 'Job checks',
      value: stats.job_checks,
      href: '/job-checks',
      icon: 'search',
      tone: 'bg-violet-50 text-violet-600',
      note: `${n(checksWeek)} in the last 7 days`,
      trend: {
        values: days.map((day) => day.job_checks),
        color: 'text-violet-500',
      },
    },
    {
      label: 'Applications',
      value: stats.applications,
      href: '/applications',
      icon: 'briefcase',
      tone: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Extension',
      value: stats.extension_connected,
      href: '/users?has=extension',
      icon: 'puzzle',
      tone: 'bg-amber-50 text-amber-600',
      note: `${n(stats.extension_active_week)} used it this week`,
      more: [
        { href: '/users?has=extension_week', label: 'Active this week' },
        { href: '/users?has=no_extension', label: 'Without it' },
      ],
    },
    {
      label: 'Gmail connected',
      value: stats.gmail_connected,
      href: '/users?has=gmail',
      icon: 'mail',
      tone: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Waiting list',
      value: stats.waitlist,
      href: '/waitlist',
      icon: 'clock',
      tone: 'bg-pink-50 text-pink-600',
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {tiles.map((tile) => (
        <StatTile key={tile.label} tile={tile} />
      ))}
    </div>
  );
}

function Trends({ stats }: { stats: Stats }) {
  const signups = stats.daily.reduce((sum, day) => sum + day.signups, 0);
  const checks = stats.daily.reduce((sum, day) => sum + day.job_checks, 0);
  return (
    <Card className="p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold tracking-tight">Last 14 days</h2>
          <p className="mt-0.5 text-sm text-zinc-500">
            {n(signups)} sign-ups · {n(checks)} job checks
          </p>
        </div>
        <Link
          href="/activity"
          className="rounded-full bg-zinc-900/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-900/[0.08]"
        >
          Pick dates <span aria-hidden>→</span>
        </Link>
      </div>
      <ActivityChart days={stats.daily} />
    </Card>
  );
}

/** Job links pasted on the landing page in the last 24 hours, by site. */
function Sites({ sites }: { sites: Stats['sites'] }) {
  if (sites.length === 0) {
    return (
      <Card>
        <Empty>No job links in the last 24 hours.</Empty>
      </Card>
    );
  }
  return (
    <Card>
      <div className="px-4 pt-4 pb-2 sm:px-5">
        <h2 className="font-semibold tracking-tight">Landing page links by site</h2>
        <p className="mt-0.5 text-sm text-zinc-500">
          Last 24 hours. A long red bar means that site needs work.
        </p>
      </div>
      <ul className="divide-y divide-zinc-100">
        {sites.map((site) => {
          const total = Math.max(1, site.read + site.failed);
          return (
            <li key={site.host}>
              <Link
                href={`/previews?host=${encodeURIComponent(site.host)}`}
                className="block px-4 py-3 transition hover:bg-zinc-900/[0.02] sm:px-5"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-semibold">{site.host}</span>
                  <span className="shrink-0 text-xs text-zinc-500 tabular-nums">
                    {n(site.read)} read
                    {site.failed > 0 && (
                      <span className="font-semibold text-rose-600">
                        {' '}
                        · {n(site.failed)} failed
                      </span>
                    )}
                    {site.paid > 0 && <span> · {n(site.paid)} paid</span>}
                  </span>
                </div>
                <div
                  className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-zinc-100"
                  aria-hidden
                >
                  <span
                    className="bg-emerald-400"
                    style={{ width: `${(site.read / total) * 100}%` }}
                  />
                  <span
                    className="bg-rose-400"
                    style={{ width: `${(site.failed / total) * 100}%` }}
                  />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Dashboard() {
  const stats = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api<Stats>('/admin/stats'),
  });
  // Its own request, sent at the same time, so a problem with it only affects its number.
  const aiCalls = useQuery({
    queryKey: ['admin', 'ai-calls', 'summary', 24],
    queryFn: () =>
      api<AiCallSummary>('/admin/ai-calls/summary', {
        params: { hours: '24' },
      }),
  });
  // The same request as the Payments page, so opening that page next is instant.
  const billing = useQuery({
    queryKey: ['admin', 'billing', 'overview'],
    queryFn: () => api<BillingOverview>('/admin/billing'),
  });
  const [tab, setTab] = useUrlFilter('tab');
  const section: Section = SECTIONS.some((item) => item.value === tab)
    ? (tab as Section)
    : 'overview';

  return (
    <div className="space-y-5 sm:space-y-6">
      <Today stats={stats.data} ai={aiCalls.data} billing={billing.data} />
      <Tabs
        label="Dashboard sections"
        tabs={SECTIONS}
        value={section}
        onChange={(value) => setTab(value === 'overview' ? null : value)}
      />
      {stats.isPending ? (
        section === 'overview' ? (
          <StatsLoading count={6} />
        ) : (
          <Card>
            {section === 'trends' ? (
              <div className="space-y-4 p-5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-48 w-full rounded-xl" />
              </div>
            ) : (
              <Loading rows={6} />
            )}
          </Card>
        )
      ) : stats.isError ? (
        <Card>
          <ErrorNote message={errorMessage(stats.error)} onRetry={() => stats.refetch()} />
        </Card>
      ) : section === 'overview' ? (
        <Overview stats={stats.data} />
      ) : section === 'trends' ? (
        <Trends stats={stats.data} />
      ) : (
        <Sites sites={stats.data.sites} />
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}
