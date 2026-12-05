'use client';

import type { ReactNode } from 'react';

import { PageHeader, button } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { formatDateTime, timeAgo } from '@/lib/format';
import { useCheckNow, useRefreshStats, useSocialDashboard, useSocialOverview } from '@/lib/social';
import type { SocialDashboard, SocialPlatform } from '@/lib/types';

function Gain({ value }: { value: number }) {
  return (
    <span className={value > 0 ? 'text-emerald-700' : 'text-zinc-500'}>
      {value > 0 ? '+' : ''}
      {value.toLocaleString()} in 24h
    </span>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: ReactNode }) {
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-zinc-200">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-sm font-medium">{note}</p>
    </div>
  );
}

function platformViews(board: SocialDashboard, platform: SocialPlatform) {
  return board.platforms.find((item) => item.platform === platform) ?? { views: 0, views_24h: 0 };
}

/** The page title, its two actions, and the totals: like a creator studio's front page. */
export function Dashboard() {
  const board = useSocialDashboard();
  const refresh = useRefreshStats();
  const check = useCheckNow();
  const data = board.data;
  const next = data?.next_post;
  const instagram = data ? platformViews(data, 'instagram') : null;
  const youtube = data ? platformViews(data, 'youtube') : null;
  const facebook = data ? platformViews(data, 'facebook') : null;
  const accounts = useSocialOverview().data?.accounts ?? [];
  const connected = (platform: SocialPlatform) =>
    accounts.some((account) => account.platform === platform && account.status === 'active');
  const error = refresh.error ?? check.error ?? board.error;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title="Reels"
          subtitle={
            next
              ? `Next: “${next.title}” ${formatDateTime(next.scheduled_at)}`
              : data
                ? 'Nothing waiting to post'
                : 'Loading…'
          }
        />
        <div className="flex gap-2">
          <button
            onClick={() => refresh.mutate()}
            disabled={refresh.isPending}
            className="bg-accent hover:bg-accent-ink rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {refresh.isPending ? 'Refreshing…' : '↻ Refresh numbers'}
          </button>
          <button
            onClick={() => check.mutate()}
            disabled={check.isPending}
            className={`${button} px-4 py-2`}
            title="Post anything that is due now, instead of at the next hourly check"
          >
            {check.isPending ? 'Checking…' : 'Check now'}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {errorMessage(error)}
        </p>
      )}

      {!data ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile
              label="Total views"
              value={data.total_views.toLocaleString()}
              note={<Gain value={data.views_24h} />}
            />
            <Tile
              label="Instagram views"
              value={(instagram?.views ?? 0).toLocaleString()}
              note={<Gain value={instagram?.views_24h ?? 0} />}
            />
            <Tile
              label="YouTube views"
              value={(youtube?.views ?? 0).toLocaleString()}
              note={<Gain value={youtube?.views_24h ?? 0} />}
            />
            <Tile
              label="Facebook views"
              value={connected('facebook') ? (facebook?.views ?? 0).toLocaleString() : '—'}
              note={
                connected('facebook') ? (
                  <Gain value={facebook?.views_24h ?? 0} />
                ) : (
                  <span className="text-zinc-500">Not connected</span>
                )
              }
            />
            <Tile
              label="LinkedIn views"
              value="—"
              note={
                <span className="text-zinc-500">
                  {connected('linkedin')
                    ? 'LinkedIn does not share views for profile posts'
                    : 'Not connected'}
                </span>
              }
            />
            <Tile
              label="Likes"
              value={data.likes.toLocaleString()}
              note={
                <span className="text-zinc-500">{data.comments.toLocaleString()} comments</span>
              }
            />
            <Tile
              label="Posted (24h)"
              value={data.posted_24h.toLocaleString()}
              note={<span className="text-zinc-500">{data.posted_total} all time</span>}
            />
            <Tile
              label="Up next"
              value={data.queued.toLocaleString()}
              note={
                <span className="text-zinc-500">
                  {next ? formatDateTime(next.scheduled_at) : 'queue empty'}
                </span>
              }
            />
          </div>
          <p className="text-xs text-zinc-500">
            {data.refreshed_at
              ? `Numbers from ${timeAgo(data.refreshed_at)}. They update every few hours, or press Refresh numbers.`
              : 'Numbers appear a few hours after the first post goes up.'}
          </p>
        </>
      )}
    </div>
  );
}
