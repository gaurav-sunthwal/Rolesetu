'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Card, ErrorNote, Skeleton } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { SOCIAL_ENABLED } from '@/lib/features';
import { formatDateTime, formatMoney } from '@/lib/format';
import { PLATFORM_NAMES } from '@/lib/social';
import type { BillingOverview, SocialPost, SocialPostPage, Stats } from '@/lib/types';

const n = (value: number) => value.toLocaleString('en-IN');

const today = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const REELS_HREF = SOCIAL_ENABLED ? '/social' : '/marketing';
const REELS_SHOWN = 8;

type QueryState = { isPending: boolean; isError: boolean; error: unknown };

/** One figure with its label and a line of context under it. */
function Stat({
  label,
  value,
  note,
  href,
  state,
}: {
  label: string;
  value: string | undefined;
  note?: ReactNode;
  href: string;
  state: QueryState;
}) {
  return (
    <Link
      href={href}
      className="bg-card ring-line block h-full rounded-2xl p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 transition-colors duration-150 hover:bg-[#fcfcfc]"
    >
      <p className="text-ink-2 text-sm">{label}</p>
      {state.isPending ? (
        <Skeleton className="mt-3 h-8 w-24" />
      ) : state.isError ? (
        <p className="text-ink-3 mt-3 text-sm">Could not load</p>
      ) : (
        <p className="text-ink mt-2 text-[28px] leading-none font-medium tabular-nums">{value}</p>
      )}
      {note && !state.isPending && !state.isError && (
        <p className="text-ink-3 mt-3 text-xs">{note}</p>
      )}
    </Link>
  );
}

const STATUS: Record<SocialPost['status'], { label: string; tone: string }> = {
  posted: { label: 'Posted', tone: 'text-good bg-green-50 ring-green-200' },
  partly_posted: { label: 'Partly posted', tone: 'text-amber-800 bg-amber-50 ring-amber-200' },
  failed: { label: 'Failed', tone: 'text-bad bg-red-50 ring-red-200' },
  publishing: { label: 'Posting now', tone: 'text-ink-2 bg-raised ring-line' },
  scheduled: { label: 'Scheduled', tone: 'text-ink-2 bg-raised ring-line' },
  draft: { label: 'Not scheduled', tone: 'text-ink-3 bg-raised ring-line' },
};

const TARGET_MARK: Record<SocialPost['targets'][number]['status'], string> = {
  posted: 'text-good',
  failed: 'text-bad',
  publishing: 'text-ink-2',
  pending: 'text-ink-3',
};

function reelTitle(post: SocialPost): string {
  const first = (post.youtube_title || post.text).split('\n')[0]?.trim() ?? '';
  return first || 'Untitled post';
}

/** When it went out, or when it will, or why it did not. */
function reelWhen(post: SocialPost): string | null {
  const postedAt = post.targets
    .map((target) => target.posted_at)
    .filter((at): at is string => at !== null)
    .sort()
    .at(-1);
  if (postedAt) return formatDateTime(postedAt);
  if (post.status === 'scheduled' && post.scheduled_at) return formatDateTime(post.scheduled_at);
  return null;
}

/** The newest posts, each with whether it went out on every platform. */
function Reels() {
  const posts = useQuery({
    queryKey: ['admin', 'social', 'posts', 'home', REELS_SHOWN],
    queryFn: () =>
      api<SocialPostPage>('/admin/social/posts', { params: { limit: String(REELS_SHOWN) } }),
    // Scheduled posts change on the server as they go out.
    refetchInterval: (query) =>
      query.state.data?.items.some(
        (post) => post.status === 'scheduled' || post.status === 'publishing',
      )
        ? 30_000
        : false,
  });

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-ink text-[15px] font-medium">Reels and posts</h2>
          <p className="text-ink-3 mt-0.5 text-xs">Newest first: did each one go out?</p>
        </div>
        <Link
          href={REELS_HREF}
          className="text-ink-3 hover:text-ink -mr-1 shrink-0 rounded-md px-1 text-xs transition-colors duration-150"
        >
          View all
        </Link>
      </div>

      {posts.isPending ? (
        <div className="space-y-4" role="status" aria-label="Loading">
          {[1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-10 w-full" />
          ))}
        </div>
      ) : posts.isError ? (
        <ErrorNote message={errorMessage(posts.error)} onRetry={() => void posts.refetch()} />
      ) : posts.data.items.length === 0 ? (
        <p className="text-ink-3 py-8 text-center text-sm">
          No posts yet. Make one in{' '}
          <Link href={REELS_HREF} className="text-ink underline">
            Reels
          </Link>
          .
        </p>
      ) : (
        <ul className="divide-line divide-y">
          {posts.data.items.map((post) => {
            const status = STATUS[post.status];
            const when = reelWhen(post);
            const error = post.targets.find((target) => target.error)?.error;
            return (
              <li key={post.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <p className="text-ink truncate text-sm">{reelTitle(post)}</p>
                  <p className="text-ink-3 mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {post.targets.map((target) => (
                      <span key={target.id} className={TARGET_MARK[target.status]}>
                        {PLATFORM_NAMES[target.platform]}: {target.status}
                      </span>
                    ))}
                    {when && <span>{when}</span>}
                  </p>
                  {error && (post.status === 'failed' || post.status === 'partly_posted') && (
                    <p className="text-bad mt-1 line-clamp-2 text-xs">{error}</p>
                  )}
                </div>
                <span
                  className={`shrink-0 self-start rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${status.tone}`}
                >
                  {status.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Dashboard() {
  const stats = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api<Stats>('/admin/stats'),
  });
  // The same request as the Payments page, so opening it next is instant.
  const billing = useQuery({
    queryKey: ['admin', 'billing', 'overview'],
    queryFn: () => api<BillingOverview>('/admin/billing'),
  });
  const money = (paise: number) => formatMoney(paise, billing.data?.currency);
  const s = stats.data;

  return (
    <div className="space-y-4 sm:space-y-6">
      <header>
        <p className="text-ink-3 text-sm">Today</p>
        <h1 className="text-ink text-2xl leading-tight font-medium sm:text-[28px]">
          {today.format(new Date())}
        </h1>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <Stat
          label="Used Rolesetu, last 24 hours"
          value={s && n(s.active_users_today)}
          note="Signed up, checked a job, tracked an application or used the extension"
          href="/activity"
          state={stats}
        />
        <Stat
          label="Total users"
          value={s && n(s.users)}
          note={s && `${n(s.extension_connected)} with the extension`}
          href="/users"
          state={stats}
        />
        <div className="col-span-2 lg:col-span-1">
          <Stat
            label="Total earned, after refunds"
            value={billing.data && money(billing.data.revenue_total)}
            note={billing.data && `${money(billing.data.revenue_30d)} in the last 30 days`}
            href="/billing"
            state={billing}
          />
        </div>
        <Stat
          label="Job checks, last 24 hours"
          value={s && n(s.job_checks_today)}
          note={s && `${n(s.job_checks)} in total`}
          href="/job-checks"
          state={stats}
        />
        <Stat
          label="Applied, last 24 hours"
          value={s && n(s.applications_today)}
          note={s && `${n(s.applications)} in total`}
          href="/applications"
          state={stats}
        />
      </div>

      <Reels />
    </div>
  );
}

export default function DashboardPage() {
  return <Dashboard />;
}
