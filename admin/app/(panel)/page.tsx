'use client';

import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import Link from 'next/link';
import { Suspense, useState } from 'react';

import { MiniBars, type Point } from '@/components/charts';
import { CountUp } from '@/components/CountUp';
import { Icon } from '@/components/NavLinks';
import { cardSurface, Skeleton, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { SOCIAL_ENABLED } from '@/lib/features';
import { formatDay, formatMoney } from '@/lib/format';
import type {
  BillingOverview,
  DailyActivity,
  ExtAnalytics,
  FeatureReport,
  JobAlertReport,
  PosthogReport,
  SearchPerformance,
  SocialPostPage,
  Stats,
  TrafficReport,
} from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const n = (value: number) => value.toLocaleString('en-IN');
const PERIODS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
] as const;
// Ten reports load here, so they refresh every five minutes, not every one.
const FRESH_FOR = 5 * 60_000;

// Days are counted in UTC, the same as the pages these charts open.
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const daysAgo = (days: number) => iso(Date.now() - days * 86_400_000);

/** One point for each of the `count` days up to `end`, with 0 for a day nobody recorded. */
function lastDays(rows: Point[], count: number, end: string): Point[] {
  const values = new Map(rows.map((row) => [row.day, row.value]));
  return Array.from({ length: count }, (_, index) => {
    const day = iso(Date.parse(end) - (count - 1 - index) * 86_400_000);
    return { day, value: values.get(day) ?? 0 };
  });
}

const sum = (points: Point[]) => points.reduce((total, point) => total + point.value, 0);

type Chart = {
  label: string;
  /** The page that explains this number, opened on the same period. */
  href: string;
  state: 'loading' | 'failed' | 'ready';
  points: Point[];
  total: number;
};

/** Every number the panel has per day. The first five are the main ones. */
function useCharts(days: number): Chart[] {
  const today = daysAgo(0);
  const start = daysAgo(days - 1);
  const params = { days: String(days) };
  const live = { refetchInterval: FRESH_FOR, staleTime: FRESH_FOR };

  // The same requests as the detail pages, so opening one next is instant.
  const traffic = useQuery({
    queryKey: ['admin', 'traffic-report', days, null, null],
    queryFn: () => api<TrafficReport>('/admin/traffic/report', { params }),
    ...live,
  });
  const daily = useQuery({
    queryKey: ['admin', 'daily', start, today],
    queryFn: () => api<DailyActivity[]>('/admin/daily', { params: { start, end: today } }),
    ...live,
  });
  const extension = useQuery({
    queryKey: ['admin', 'ext-analytics', days * 24],
    queryFn: () =>
      api<ExtAnalytics>('/admin/ext-analytics', { params: { hours: String(days * 24) } }),
    ...live,
  });
  const features = useQuery({
    queryKey: ['admin', 'features', days],
    queryFn: () => api<FeatureReport>('/admin/features', { params }),
    ...live,
  });
  const search = useQuery({
    queryKey: ['admin', 'search-performance'],
    queryFn: () => api<SearchPerformance>('/admin/search-performance'),
    ...live,
  });
  const posthog = useQuery({
    queryKey: ['admin', 'posthog', days],
    queryFn: () => api<PosthogReport>('/admin/posthog', { params }),
    ...live,
  });
  const jobEmail = useQuery({
    queryKey: ['admin', 'job-alerts'],
    queryFn: () => api<JobAlertReport>('/admin/job-alerts'),
    ...live,
  });

  /** `read` gives the numbers per day, or null when the source is not connected. */
  function chart<T>(
    label: string,
    href: string,
    query: UseQueryResult<T>,
    read: (data: T) => { rows: Point[]; total?: number; end?: string } | null,
  ): Chart {
    const found = query.data ? read(query.data) : null;
    const points = found ? lastDays(found.rows, days, found.end ?? today) : [];
    return {
      label,
      href,
      state: found ? 'ready' : query.isPending ? 'loading' : 'failed',
      points,
      total: found?.total ?? sum(points),
    };
  }
  const activity = (label: string, key: 'signups' | 'job_checks' | 'applications') =>
    chart(label, `/activity?show=${key}&start=${start}&end=${today}`, daily, (rows) => ({
      rows: rows.map((row) => ({ day: row.day, value: row[key] })),
    }));

  return [
    chart('Visitors', `/traffic?days=${days}`, traffic, (data) => ({
      rows: data.daily.map((row) => ({
        day: row.day,
        value: row.search + row.ai + row.referral + row.direct,
      })),
      total: data.visitors,
    })),
    activity('Sign-ups', 'signups'),
    activity('Job checks', 'job_checks'),
    activity('Applications', 'applications'),
    chart('Extension users', `/extension-usage?hours=${days * 24}`, extension, (data) => ({
      rows: data.daily.map((row) => ({ day: row.day, value: row.active_users })),
      // People, not a sum of days: someone who came twice counts once.
      total: days === 7 ? data.overview.active_7d : data.overview.active_30d,
    })),
    chart('Shown on Google', '/search', search, ({ google }) => {
      if (!google.connected || google.error) return null;
      const rows = (google.by_day ?? []).map((row) => ({ day: row.day, value: row.impressions }));
      // Google runs two to three days behind; its newest day ends the chart.
      return {
        rows,
        end: rows
          .map((row) => row.day)
          .sort()
          .at(-1),
      };
    }),
    chart('Page views', `/analytics?days=${days}`, posthog, (data) =>
      data.configured
        ? {
            rows: data.daily.map((row) => ({ day: row.day, value: row.pageviews })),
            total: data.pageviews,
          }
        : null,
    ),
    chart('Resume checks', `/features?days=${days}`, features, (data) => ({
      rows: data.daily.map((row) => ({
        day: row.day,
        value: row.ats_signed_out + row.ats_signed_in,
      })),
    })),
    chart('Apply clicks', `/features?days=${days}`, features, (data) => ({
      rows: data.daily.map((row) => ({ day: row.day, value: row.job_applies })),
    })),
    chart('Job email opens', '/job-alerts', jobEmail, (data) => ({
      rows: data.days.map((row) => ({ day: row.day, value: row.opened })),
    })),
  ];
}

/** The number and the words beside it: the period's total, or the day being pointed at. */
function reading(chart: Chart, day: string | null) {
  const at = chart.points.find((point) => point.day === day);
  const last = chart.points.at(-1);
  if (at) return { value: at.value, note: formatDay(at.day), pointed: true };
  const when = last?.day === daysAgo(0) ? 'today' : last ? `on ${formatDay(last.day)}` : '';
  return { value: chart.total, note: last ? `${n(last.value)} ${when}` : '', pointed: false };
}

type TileProps = { chart: Chart; day: string | null; onDay: (day: string | null) => void };

const tileLink = 'group transition-colors duration-150 hover:bg-[#fcfcfc] active:bg-raised';

/** One of the five main numbers. The first is the large one. */
function Tile({ chart, day, onDay, large = false }: TileProps & { large?: boolean }) {
  const { value, note, pointed } = reading(chart, day);
  return (
    <Link
      href={chart.href}
      className={`${cardSurface} ${tileLink} flex flex-col px-4 py-3 lg:p-5 ${large ? 'col-span-2 lg:row-span-2' : ''}`}
    >
      <span className="text-ink-2 flex items-center justify-between gap-2 text-sm">
        <span className="truncate">{chart.label}</span>
        <Chevron />
      </span>
      {chart.state === 'loading' ? (
        <Skeleton className={`mt-2 w-20 ${large ? 'h-9' : 'h-7'}`} />
      ) : chart.state === 'failed' ? (
        <span className="text-ink-3 mt-2 text-sm">Could not load</span>
      ) : (
        <span className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
          <span
            className={`text-ink leading-none font-medium tracking-tight tabular-nums ${large ? 'text-4xl lg:text-5xl' : 'text-2xl lg:text-[28px]'}`}
          >
            {pointed ? n(value) : <CountUp value={value} />}
          </span>
          <span className="text-ink-3 text-xs whitespace-nowrap tabular-nums">{note}</span>
        </span>
      )}
      <MiniBars
        points={chart.points}
        picked={day}
        onPick={onDay}
        className={`mt-2 lg:mt-4 ${large ? 'h-16 sm:h-28 lg:h-auto lg:min-h-48 lg:flex-1' : 'h-8 sm:h-14 xl:h-24'}`}
      />
      {large && chart.points.length > 0 && (
        <span className="text-ink-3 mt-1.5 flex justify-between text-[11px]" aria-hidden>
          <span>{formatDay(chart.points[0]!.day)}</span>
          <span>{formatDay(chart.points.at(-1)!.day)}</span>
        </span>
      )}
    </Link>
  );
}

/** One of the other numbers: a slim row on a phone, a column on a wide screen. */
function Row({ chart, day, onDay }: TileProps) {
  const { value, note } = reading(chart, day);
  return (
    <Link
      href={chart.href}
      className={`${tileLink} grid min-h-11 grid-cols-[minmax(0,1fr)_6.5rem_3.5rem] items-center gap-3 px-4 py-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-y-3 lg:p-5`}
    >
      <span className="min-w-0">
        <span className="text-ink lg:text-ink-2 block truncate text-sm">{chart.label}</span>
        <span className="text-ink-3 hidden truncate text-xs tabular-nums lg:block">
          {chart.state === 'failed' ? 'Could not load' : note}
        </span>
      </span>
      <MiniBars
        points={chart.points}
        picked={day}
        onPick={onDay}
        className="h-6 lg:col-span-2 lg:row-start-2 lg:h-10 xl:h-14"
      />
      <span className="text-ink text-right text-base font-medium tabular-nums lg:text-lg">
        {chart.state === 'loading' ? (
          <Skeleton className="ml-auto h-5 w-10" />
        ) : chart.state === 'failed' ? (
          '–'
        ) : (
          n(value)
        )}
      </span>
    </Link>
  );
}

function Chevron() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="text-ink-3 size-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

/** Reels that failed and errors, in one line. Nothing at all when nothing is wrong. */
function Attention({ errors }: { errors: number }) {
  const posts = useQuery({
    queryKey: ['admin', 'social', 'posts', 'home'],
    queryFn: () => api<SocialPostPage>('/admin/social/posts', { params: { limit: '8' } }),
    refetchInterval: FRESH_FOR,
    enabled: SOCIAL_ENABLED,
  });
  const reels =
    posts.data?.items.filter((post) => post.status === 'failed' || post.status === 'partly_posted')
      .length ?? 0;
  const items = [
    { count: reels, text: reels === 1 ? 'reel failed' : 'reels failed', href: '/social' },
    { count: errors, text: errors === 1 ? 'error today' : 'errors today', href: '/errors' },
  ].filter((item) => item.count > 0);
  if (items.length === 0) return null;
  return (
    <p className="text-bad flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="inline-flex min-h-8 items-center gap-1.5 font-medium hover:underline"
        >
          <Icon name="alert" className="size-4 shrink-0" />
          {n(item.count)} {item.text}
        </Link>
      ))}
    </p>
  );
}

/** A lifetime total in the header, as a plain figure rather than another card. */
function Lifetime({ label, value, href }: { label: string; value?: string; href: string }) {
  return (
    <Link href={href} className="group block rounded-md">
      <span className="text-ink block text-2xl leading-tight font-medium tracking-tight tabular-nums lg:text-[28px]">
        {value ? <CountUp value={value} /> : '–'}
      </span>
      <span className="text-ink-3 group-hover:text-ink text-xs transition-colors duration-150">
        {label}
      </span>
    </Link>
  );
}

function Home() {
  const [period, setPeriod] = useUrlFilter('days');
  const days = period === '7' ? 7 : 30;
  // The day under the mouse, shared: every chart reads out the same day.
  const [day, setDay] = useState<string | null>(null);
  const charts = useCharts(days);
  const stats = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api<Stats>('/admin/stats'),
    refetchInterval: FRESH_FOR,
  });
  const billing = useQuery({
    queryKey: ['admin', 'billing', 'overview'],
    queryFn: () => api<BillingOverview>('/admin/billing'),
  });
  const tile = { day, onDay: setDay };

  return (
    <div className="space-y-2.5 lg:space-y-4" onPointerLeave={() => setDay(null)}>
      <h1 className="sr-only">Dashboard</h1>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex gap-6 lg:gap-10">
          <Lifetime label="Users" value={stats.data && n(stats.data.users)} href="/users" />
          <Lifetime
            label="Earned"
            value={billing.data && formatMoney(billing.data.revenue_total, billing.data.currency)}
            href="/billing"
          />
        </div>
        <div className="w-40 sm:w-auto">
          <Tabs
            tabs={PERIODS}
            value={days === 7 ? '7' : '30'}
            onChange={(value) => setPeriod(value === '30' ? null : value)}
            label="Period"
          />
        </div>
      </header>

      <Attention errors={stats.data?.errors_today ?? 0} />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
        {charts.slice(0, 5).map((chart, index) => (
          <Tile key={chart.label} chart={chart} large={index === 0} {...tile} />
        ))}
      </div>

      <div
        className={`${cardSurface} divide-line grid divide-y overflow-hidden lg:grid-cols-5 lg:divide-x lg:divide-y-0`}
      >
        {charts.slice(5).map((chart) => (
          <Row key={chart.label} chart={chart} {...tile} />
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
