'use client';

import { useEffect, useMemo, useState } from 'react';

import { PreviewFeed, titleOf } from '@/components/social/PostQueue';
import { Card, Empty, ErrorNote, Loading, button, field, td, th } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { PLATFORM_NAMES, useSocialOverview, useSocialPosts, useUploadNow } from '@/lib/social';
import type { SocialPlatform, SocialPost, SocialTarget } from '@/lib/types';
import { useSetUrlFilters, useUrlFilter } from '@/lib/url-filter';

const PLATFORMS: SocialPlatform[] = ['instagram', 'youtube', 'facebook', 'linkedin'];
// Platforms the API can add to a reel queued without them (see prepare_upload_now).
const ADDABLE: SocialPlatform[] = ['facebook', 'linkedin'];
const SHORT: Record<SocialPlatform, string> = {
  instagram: 'IG',
  youtube: 'YT',
  facebook: 'FB',
  linkedin: 'IN',
};

type SortKey = 'date' | 'views' | 'likes' | 'comments' | 'watch';
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'date', label: 'Date' },
  { key: 'views', label: 'Views' },
  { key: 'likes', label: 'Likes' },
  { key: 'comments', label: 'Comments' },
  { key: 'watch', label: 'Watch' },
];

const STATUS_FILTERS = {
  queued: 'Waiting to post',
  posted: 'Posted somewhere',
  failed: 'Failed somewhere',
  draft: 'Drafts',
} as const;
type StatusFilter = keyof typeof STATUS_FILTERS;

const DAYS = ['7', '30', '90'] as const;

/** A number summed over the platforms that report it; null when none does. */
function total(post: SocialPost, field: 'views' | 'likes' | 'comments'): number | null {
  const values = post.targets.map((t) => t[field]).filter((v): v is number => v !== null);
  return values.length ? values.reduce((sum, v) => sum + v, 0) : null;
}

function watchOf(post: SocialPost): number | null {
  return post.targets.find((t) => t.avg_watch_ms !== null)?.avg_watch_ms ?? null;
}

/** When the reel went up (first platform), else when it is due, else when it was made. */
function dateOf(post: SocialPost): string {
  const posted = post.targets
    .map((t) => t.posted_at)
    .filter((at): at is string => Boolean(at))
    .sort()[0];
  return posted ?? post.scheduled_at ?? post.created_at;
}

function valueOf(post: SocialPost, key: SortKey): number | null {
  if (key === 'date') return Date.parse(dateOf(post));
  if (key === 'watch') return watchOf(post);
  return total(post, key);
}

function matchesStatus(post: SocialPost, status: StatusFilter): boolean {
  const statuses = post.targets.map((t) => t.status);
  if (status === 'posted') return statuses.includes('posted');
  if (status === 'failed') return statuses.includes('failed');
  if (status === 'draft') return post.status === 'draft';
  return post.status === 'scheduled' || post.status === 'publishing';
}

/** `on:facebook` keeps reels up on Facebook; `off:facebook` keeps those not up there yet. */
function matchesPlatform(post: SocialPost, filter: string): boolean {
  const [mode, platform] = filter.split(':');
  const up = post.targets.some((t) => t.platform === platform && t.status === 'posted');
  return mode === 'on' ? up : !up;
}

function count(value: number | null): string {
  return value === null ? '—' : value.toLocaleString();
}

function Chip({ target }: { target: SocialTarget }) {
  const look =
    target.status === 'posted'
      ? { text: '✓', tone: 'bg-emerald-50 text-emerald-800', label: 'posted' }
      : target.status === 'failed'
        ? { text: '✗', tone: 'bg-red-50 text-bad', label: 'failed' }
        : target.status === 'publishing'
          ? { text: '…', tone: 'bg-amber-50 text-amber-800', label: 'posting now' }
          : { text: '⏳', tone: 'bg-raised text-ink-2', label: 'waiting' };
  const name = PLATFORM_NAMES[target.platform];
  const title = `${name}: ${look.label}${target.views !== null ? `, ${target.views.toLocaleString()} views` : ''}${target.error ? `. ${target.error}` : ''}`;
  const chip = (
    <span
      className={`inline-flex min-w-7 justify-center rounded-md px-1.5 py-0.5 text-xs font-medium ${look.tone}`}
      title={title}
    >
      {look.text}
      <span className="sr-only">{title}</span>
    </span>
  );
  return target.external_url ? (
    <a
      href={target.external_url}
      target="_blank"
      rel="noreferrer"
      onClick={(event) => event.stopPropagation()}
      className="focus-visible:outline-accent rounded-md focus-visible:outline-2"
    >
      {chip}
    </a>
  ) : (
    chip
  );
}

/**
 * Where the reel stands on one platform, and, when it is not up there, an Upload
 * button that sends it now (after one confirmation). A platform the reel was never
 * queued for can be added when exactly one account is connected there.
 */
function PlatformCell({
  post,
  platform,
  canAdd,
}: {
  post: SocialPost;
  platform: SocialPlatform;
  canAdd: boolean;
}) {
  const upload = useUploadNow();
  const [confirming, setConfirming] = useState(false);
  const target = post.targets.find((t) => t.platform === platform);
  const uploadable =
    post.status !== 'publishing' &&
    (target ? target.status === 'pending' || target.status === 'failed' : canAdd);
  const name = PLATFORM_NAMES[platform];
  const small =
    'rounded-md px-1.5 py-0.5 text-xs font-medium max-lg:px-3 max-lg:py-2 focus-visible:outline-2 focus-visible:outline-accent';

  return (
    <div
      className="flex flex-col items-start gap-1 lg:items-center"
      onClick={(event) => event.stopPropagation()}
    >
      {target ? <Chip target={target} /> : <span className="text-ink-3">—</span>}
      {upload.isPending ? (
        <span className="text-ink-3 text-xs">Starting…</span>
      ) : upload.isSuccess ? (
        <span className="text-xs text-emerald-700">Uploading</span>
      ) : confirming ? (
        <span className="flex gap-1">
          <button
            onClick={() =>
              upload.mutate({ id: post.id, platform }, { onSettled: () => setConfirming(false) })
            }
            className={`${small} bg-ink hover:bg-ink/85 text-white`}
            aria-label={`Yes, upload to ${name} now`}
          >
            Yes
          </button>
          <button
            onClick={() => setConfirming(false)}
            className={`${small} ring-field hover:bg-raised ring-1`}
          >
            No
          </button>
        </span>
      ) : (
        uploadable && (
          <button
            onClick={() => setConfirming(true)}
            className={`${small} text-accent-ink ring-field hover:bg-raised ring-1`}
            aria-label={`Upload to ${name}`}
            title={`Upload to ${name} now`}
          >
            ↑ Upload
          </button>
        )
      )}
      {upload.error && (
        <span role="alert" className="text-bad max-w-32 text-xs">
          {errorMessage(upload.error)}
        </span>
      )}
    </div>
  );
}

/**
 * Every reel in one table: where it is up, and its numbers. Filter by status,
 * platform, date and caption; click a column to sort (largest first, again to flip);
 * click a thumbnail (or title) to watch it; ↑ Upload sends it to a platform it is not on.
 */
export function ReelTable() {
  const posts = useSocialPosts('all');
  const accounts = useSocialOverview().data?.accounts ?? [];
  const addable = ADDABLE.filter(
    (p) => accounts.filter((a) => a.platform === p && a.status === 'active').length === 1,
  );
  const setFilters = useSetUrlFilters();
  const [status] = useUrlFilter('status');
  const [platform] = useUrlFilter('platform');
  const [days] = useUrlFilter('days');
  const [query] = useUrlFilter('q');
  const [sortParam] = useUrlFilter('sort');
  const [dirParam] = useUrlFilter('dir');
  const [search, setSearch] = useState(query ?? '');
  const [previewId, setPreviewId] = useState<string | null>(null);
  // "Last 7 days" counts back from when the table was opened.
  const [openedAt] = useState(() => Date.now());

  // Sorting and filtering happen here, so every reel is loaded, page by page.
  // shortcut: fine for a few hundred reels; past ~1,000, filter and sort in the API instead.
  useEffect(() => {
    if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
  }, [posts.hasNextPage, posts.isFetchingNextPage, posts]);

  // The search box updates the address a moment after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      if ((query ?? '') !== search.trim()) setFilters({ q: search.trim() || null });
    }, 300);
    return () => clearTimeout(timer);
  }, [search, query, setFilters]);

  const sort: SortKey = SORTS.some((s) => s.key === sortParam) ? (sortParam as SortKey) : 'date';
  const ascending = dirParam === 'asc';
  const all = useMemo(() => posts.data?.pages.flatMap((page) => page.items) ?? [], [posts.data]);

  const rows = useMemo(() => {
    const since = days ? openedAt - Number(days) * 86_400_000 : null;
    const words = (query ?? '').toLowerCase();
    const kept = all.filter(
      (post) =>
        (!status || !(status in STATUS_FILTERS) || matchesStatus(post, status as StatusFilter)) &&
        (!platform || matchesPlatform(post, platform)) &&
        (since === null || Date.parse(dateOf(post)) >= since) &&
        (!words || `${post.youtube_title ?? ''} ${post.text}`.toLowerCase().includes(words)),
    );
    // Reels without the number (not measured yet) always go last.
    return kept.sort((a, b) => {
      const x = valueOf(a, sort);
      const y = valueOf(b, sort);
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      return ascending ? x - y : y - x;
    });
  }, [all, status, platform, days, query, sort, ascending, openedAt]);

  const filtered = Boolean(status || platform || days || query);
  const views = rows.reduce((sum, post) => sum + (total(post, 'views') ?? 0), 0);
  const likes = rows.reduce((sum, post) => sum + (total(post, 'likes') ?? 0), 0);
  const watchable = rows.filter((post) => post.video_url);

  function sortBy(key: SortKey) {
    // A new column starts largest (or newest) first; the same column flips.
    const flip = key === sort && !ascending;
    setFilters({ sort: key === 'date' ? null : key, dir: flip ? 'asc' : null });
  }

  return (
    <div className="space-y-4">
      {previewId && watchable.length > 0 && (
        <PreviewFeed posts={watchable} startId={previewId} onClose={() => setPreviewId(null)} />
      )}

      <div className="flex flex-wrap items-end gap-3" role="search" aria-label="Filter reels">
        <label className="text-ink-3 flex min-w-48 flex-1 flex-col gap-1 text-xs font-medium">
          Search
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Words in the caption or title"
            className={field}
          />
        </label>
        <label className="text-ink-3 flex flex-col gap-1 text-xs font-medium">
          Status
          <select
            value={status ?? ''}
            onChange={(event) => setFilters({ status: event.target.value || null })}
            className={field}
          >
            <option value="">All reels</option>
            {Object.entries(STATUS_FILTERS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-ink-3 flex flex-col gap-1 text-xs font-medium">
          Platform
          <select
            value={platform ?? ''}
            onChange={(event) => setFilters({ platform: event.target.value || null })}
            className={field}
          >
            <option value="">Any platform</option>
            <optgroup label="Up on">
              {PLATFORMS.map((p) => (
                <option key={p} value={`on:${p}`}>
                  Up on {PLATFORM_NAMES[p]}
                </option>
              ))}
            </optgroup>
            <optgroup label="Not up on yet">
              {PLATFORMS.map((p) => (
                <option key={p} value={`off:${p}`}>
                  Not on {PLATFORM_NAMES[p]}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className="text-ink-3 flex flex-col gap-1 text-xs font-medium">
          Date
          <select
            value={days ?? ''}
            onChange={(event) => setFilters({ days: event.target.value || null })}
            className={field}
          >
            <option value="">All time</option>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                Last {d} days
              </option>
            ))}
          </select>
        </label>
        {filtered && (
          <button
            onClick={() => {
              setSearch('');
              setFilters({ status: null, platform: null, days: null, q: null });
            }}
            className={button}
          >
            Clear filters
          </button>
        )}
      </div>

      <Card>
        {posts.isPending ? (
          <Loading rows={8} />
        ) : posts.isError ? (
          <ErrorNote message={errorMessage(posts.error)} onRetry={() => posts.refetch()} />
        ) : all.length === 0 ? (
          <Empty>No reels yet. Upload one on the Upload tab.</Empty>
        ) : (
          <>
            <p className="border-line text-ink-3 border-b px-4 py-3 text-sm" role="status">
              <span className="text-ink font-medium">{rows.length}</span>
              {filtered ? ` of ${all.length}` : ''} {rows.length === 1 ? 'reel' : 'reels'} ·{' '}
              {views.toLocaleString()} views · {likes.toLocaleString()} likes
              {posts.hasNextPage && ' · loading more…'}
            </p>
            {rows.length === 0 ? (
              <div className="text-ink-3 space-y-3 px-4 py-10 text-center text-sm">
                <p>No reels match these filters.</p>
                <button
                  onClick={() => {
                    setSearch('');
                    setFilters({ status: null, platform: null, days: null, q: null });
                  }}
                  className={button}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="stack stack-3 w-full text-sm lg:min-w-[860px]">
                  <thead className="border-line bg-raised border-b">
                    <tr>
                      <th className={th}>Reel</th>
                      {PLATFORMS.map((p) => (
                        <th key={p} className={`${th} text-center`} title={PLATFORM_NAMES[p]}>
                          {SHORT[p]}
                        </th>
                      ))}
                      {SORTS.map(({ key, label }) => (
                        <th
                          key={key}
                          className={`${th} text-right`}
                          aria-sort={
                            sort === key ? (ascending ? 'ascending' : 'descending') : 'none'
                          }
                        >
                          <button
                            onClick={() => sortBy(key)}
                            className={`hover:text-ink focus-visible:outline-accent inline-flex items-center gap-1 rounded focus-visible:outline-2 ${sort === key ? 'text-ink font-medium' : ''}`}
                          >
                            {label}
                            <span aria-hidden className={sort === key ? '' : 'text-ink-3'}>
                              {sort === key && ascending ? '↑' : '↓'}
                            </span>
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-line divide-y">
                    {rows.map((post) => {
                      const picture = post.thumbnail_url ?? post.image_url;
                      const watch = watchOf(post);
                      return (
                        <tr
                          key={post.id}
                          onClick={() => post.video_url && setPreviewId(post.id)}
                          className={post.video_url ? 'hover:bg-raised cursor-pointer' : ''}
                        >
                          <td data-lead className={td}>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                disabled={!post.video_url}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setPreviewId(post.id);
                                }}
                                aria-label={`Play ${titleOf(post)}`}
                                className="group bg-line ring-line focus-visible:outline-accent relative h-20 w-12 shrink-0 overflow-hidden rounded-md ring-1 focus-visible:outline-2 enabled:cursor-pointer"
                              >
                                {picture && (
                                  // eslint-disable-next-line @next/next/no-img-element -- served by the API
                                  <img
                                    src={picture}
                                    alt=""
                                    loading="lazy"
                                    className="absolute inset-0 h-full w-full object-cover"
                                  />
                                )}
                                {post.video_url && (
                                  <span
                                    aria-hidden
                                    className="absolute inset-0 flex items-center justify-center bg-black/25 text-lg text-white opacity-80 transition group-hover:bg-black/45 group-hover:opacity-100"
                                  >
                                    ▶
                                  </span>
                                )}
                              </button>
                              {post.video_url ? (
                                <button
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setPreviewId(post.id);
                                  }}
                                  className="focus-visible:outline-accent line-clamp-2 max-w-md text-left font-medium hover:underline focus-visible:outline-2"
                                >
                                  {titleOf(post)}
                                </button>
                              ) : (
                                <span className="line-clamp-2 max-w-md font-medium">
                                  {titleOf(post)}
                                </span>
                              )}
                            </div>
                          </td>
                          {PLATFORMS.map((p) => (
                            <td
                              key={p}
                              data-label={PLATFORM_NAMES[p]}
                              className={`${td} text-center`}
                            >
                              <PlatformCell post={post} platform={p} canAdd={addable.includes(p)} />
                            </td>
                          ))}
                          <td
                            data-label="Posted"
                            className={`${td} text-ink-2 text-right whitespace-nowrap`}
                          >
                            {formatDateTime(dateOf(post))}
                          </td>
                          <td
                            data-label="Views"
                            className={`${td} text-right font-medium tabular-nums`}
                          >
                            {count(total(post, 'views'))}
                          </td>
                          <td data-label="Likes" className={`${td} text-right tabular-nums`}>
                            {count(total(post, 'likes'))}
                          </td>
                          <td data-label="Comments" className={`${td} text-right tabular-nums`}>
                            {count(total(post, 'comments'))}
                          </td>
                          <td data-label="Watch" className={`${td} text-right tabular-nums`}>
                            {watch === null ? '—' : `${(watch / 1000).toFixed(1)}s`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
