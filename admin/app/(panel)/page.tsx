'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ActivityChart } from '@/components/ActivityChart';
import { Icon } from '@/components/NavLinks';
import { SignupSources } from '@/components/SignupSources';
import { SiteTraffic } from '@/components/SiteTraffic';
import { AiCrawlers } from '@/components/AiCrawlers';
import { Card, ErrorNote, Skeleton } from '@/components/ui';
import { api, errorMessage, LIVE_REFRESH_MS } from '@/lib/api';
import { SOCIAL_ENABLED } from '@/lib/features';
import { formatDateTime, formatMoney } from '@/lib/format';
import { PLATFORM_NAMES, useSocialDashboard } from '@/lib/social';
import type {
  BillingOverview,
  DailyActivity,
  SocialPost,
  SocialPostPage,
  Stats,
} from '@/lib/types';

const n = (value: number) => value.toLocaleString('en-IN');
const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });

const REELS_HREF = SOCIAL_ENABLED ? '/social' : '/marketing';
const REELS_SHOWN = 8;
const CHART_DAYS = 14;
const REFRESH_MS = LIVE_REFRESH_MS;

type QueryState = { isPending: boolean; isError: boolean; error: unknown };

/** One figure with its label and a line of context under it. */
function Stat({
  label,
  value,
  note,
  href,
  state,
  alarm,
}: {
  label: string;
  value: string | undefined;
  note?: ReactNode;
  href: string;
  state: QueryState;
  alarm?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`bg-card block h-full rounded-2xl p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 transition-colors duration-150 hover:bg-[#fcfcfc] sm:p-5 ${alarm ? 'ring-red-200' : 'ring-line'}`}
    >
      <p className="text-ink-2 text-sm">{label}</p>
      {state.isPending ? (
        <Skeleton className="mt-3 h-8 w-20" />
      ) : state.isError ? (
        <p className="text-ink-3 mt-3 text-sm">Could not load</p>
      ) : (
        <p className="text-ink mt-2 text-[28px] leading-none font-medium tabular-nums">{value}</p>
      )}
      {note && !state.isPending && !state.isError && (
        <p className={`mt-3 text-xs ${alarm ? 'text-bad' : 'text-ink-3'}`}>{note}</p>
      )}
    </Link>
  );
}

const needsAttention = (post: SocialPost) =>
  post.status === 'failed' || post.status === 'partly_posted';

function reelTitle(post: SocialPost): string {
  const first = (post.youtube_title || post.text).split('\n')[0]?.trim() ?? '';
  return first || 'Untitled post';
}

/** "Posted on Instagram, failed on YouTube", in a few words. */
function platformsSummary(post: SocialPost): string {
  const on = (status: 'posted' | 'failed') =>
    post.targets
      .filter((target) => target.status === status)
      .map((target) => PLATFORM_NAMES[target.platform])
      .join(', ');
  const posted = on('posted');
  const failed = on('failed');
  return [posted && `posted on ${posted}`, failed && `failed on ${failed}`]
    .filter(Boolean)
    .join(', ');
}

function useRecentPosts() {
  return useQuery({
    queryKey: ['admin', 'social', 'posts', 'home', REELS_SHOWN],
    queryFn: () =>
      api<SocialPostPage>('/admin/social/posts', { params: { limit: String(REELS_SHOWN) } }),
    refetchInterval: REFRESH_MS,
  });
}

/**
 * What needs you, above everything else: reels that failed somewhere, and errors.
 * With nothing wrong, one calm line says so.
 */
function Attention({ stats, posts }: { stats?: Stats; posts?: SocialPost[] }) {
  if (!stats || !posts) return null;
  const broken = posts.filter(needsAttention);
  const items: { key: string; text: string; detail?: string; href: string }[] = [
    ...broken.map((post) => ({
      key: post.id,
      text: `Reel "${reelTitle(post)}": ${platformsSummary(post) || 'not posted'}`,
      detail: post.targets.find((target) => target.error)?.error ?? undefined,
      href: REELS_HREF,
    })),
    ...(stats.errors_today > 0
      ? [
          {
            key: 'errors',
            text: `${n(stats.errors_today)} ${stats.errors_today === 1 ? 'error' : 'errors'} in the last 24 hours`,
            href: '/errors',
          },
        ]
      : []),
  ];

  if (items.length === 0) {
    return (
      <p className="text-good flex items-center gap-2 rounded-2xl bg-green-50 px-4 py-3 text-sm ring-1 ring-green-200">
        <span className="size-2 rounded-full bg-current" aria-hidden />
        All good: every recent reel went out and nothing broke.
      </p>
    );
  }
  return (
    <ul className="space-y-2" aria-label="Needs attention">
      {items.map((item) => (
        <li key={item.key}>
          <Link
            href={item.href}
            className="flex items-start gap-3 rounded-2xl bg-red-50 px-4 py-3 ring-1 ring-red-200 transition-colors duration-150 hover:bg-red-100/60"
          >
            <Icon name="alert" className="text-bad mt-0.5 size-[18px] shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-red-950">{item.text}</span>
              {item.detail && (
                <span className="text-bad mt-0.5 line-clamp-2 block text-xs">{item.detail}</span>
              )}
            </span>
            <span className="shrink-0 text-xs text-red-800">Open</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Days are counted in UTC, the same as the Activity page.
const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** Sign-ups, job checks and applications per day: the same chart as the Activity page. */
function Activity() {
  const start = daysAgo(CHART_DAYS - 1);
  const end = daysAgo(0);
  const daily = useQuery({
    queryKey: ['admin', 'daily', start, end],
    queryFn: () => api<DailyActivity[]>('/admin/daily', { params: { start, end } }),
    refetchInterval: REFRESH_MS,
  });
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className="text-ink text-[15px] font-medium">Last {CHART_DAYS} days</h2>
        <Link
          href="/activity"
          className="text-ink-3 hover:text-ink -mr-1 shrink-0 rounded-md px-1 text-xs transition-colors duration-150"
        >
          View all
        </Link>
      </div>
      {daily.isPending ? (
        <Skeleton className="h-[260px] w-full rounded-xl" />
      ) : daily.isError ? (
        <ErrorNote message={errorMessage(daily.error)} onRetry={() => void daily.refetch()} />
      ) : (
        <ActivityChart days={daily.data} />
      )}
    </Card>
  );
}

function Dashboard() {
  const stats = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api<Stats>('/admin/stats'),
    refetchInterval: REFRESH_MS,
  });
  // The same request as the Payments page, so opening it next is instant.
  const billing = useQuery({
    queryKey: ['admin', 'billing', 'overview'],
    queryFn: () => api<BillingOverview>('/admin/billing'),
  });
  const social = useSocialDashboard();
  const posts = useRecentPosts();

  const money = (paise: number) => formatMoney(paise, billing.data?.currency);
  const s = stats.data;
  const broken = posts.data?.items.filter(needsAttention).length ?? 0;
  const unsigned = s?.extension_browsers_unsigned_today ?? 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h1 className="text-ink text-2xl leading-tight font-medium sm:text-[28px]">
          Last 24 hours
        </h1>
        {stats.dataUpdatedAt > 0 && (
          <p className="text-ink-3 text-xs">
            Updated {clock.format(stats.dataUpdatedAt)} · refreshes every minute
          </p>
        )}
      </header>

      <Attention stats={s} posts={posts.data?.items} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        <Stat
          label="Website visitors"
          value={s && n(s.visitors_today)}
          note="Counted once per browser a day"
          href="/activity"
          state={stats}
        />
        <Stat
          label="Used Rolesetu"
          value={s && n(s.active_users_today)}
          note="Signed up, checked, applied or used the extension"
          href="/activity"
          state={stats}
        />
        <Stat
          label="Used the extension"
          value={s && n(s.extension_people_today + unsigned)}
          note={s && `${n(s.extension_people_today)} signed in · ${n(unsigned)} not signed in`}
          href="/extension-usage"
          state={stats}
        />
        <Stat
          label="Job checks"
          value={s && n(s.job_checks_today)}
          note={s && `${n(s.job_checks)} in total`}
          href="/job-checks"
          state={stats}
        />
        <Stat
          label="Applied"
          value={s && n(s.applications_today)}
          note={s && `${n(s.applications)} in total`}
          href="/applications"
          state={stats}
        />
        <Stat
          label="Reels posted"
          value={social.data && n(social.data.posted_24h)}
          note={
            broken > 0
              ? `${n(broken)} failed somewhere: see above`
              : social.data?.next_post
                ? `Next: ${formatDateTime(social.data.next_post.scheduled_at)}`
                : 'Nothing scheduled next'
          }
          href={REELS_HREF}
          state={social}
          alarm={broken > 0}
        />
      </div>

      <section aria-labelledby="all-time" className="space-y-3">
        <h2 id="all-time" className="text-ink-2 text-sm font-medium">
          All time
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:max-w-xl">
          <Stat
            label="Total users"
            value={s && n(s.users)}
            note={s && `${n(s.extension_connected)} with the extension`}
            href="/users"
            state={stats}
          />
          <Stat
            label="Total earned"
            value={billing.data && money(billing.data.revenue_total)}
            note={billing.data && `${money(billing.data.revenue_30d)} in the last 30 days`}
            href="/billing"
            state={billing}
          />
        </div>
      </section>

      <Activity />
      <SiteTraffic />
      <AiCrawlers />
      <SignupSources />
    </div>
  );
}

export default function DashboardPage() {
  return <Dashboard />;
}
