'use client';

import { Card, Empty, ErrorNote, Loading, td, th } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { PLATFORM_NAMES, useReelStats } from '@/lib/social';
import type { ReelStats } from '@/lib/types';

// Below this, people leave before the reel lands; above it, the hook works.
const WATCH_GOAL_MS = 6000;

function count(value: number | null | undefined) {
  return value === null || value === undefined ? '—' : value.toLocaleString();
}

function Thumbnail({ reel }: { reel: ReelStats }) {
  const src = reel.thumbnail_url ?? reel.image_url;
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- served by the API, any size
    <img
      src={src}
      alt=""
      loading="lazy"
      className="h-16 w-10 shrink-0 rounded-md bg-zinc-100 object-cover ring-1 ring-zinc-200"
    />
  ) : (
    <div className="h-16 w-10 shrink-0 rounded-md bg-zinc-100 ring-1 ring-zinc-200" />
  );
}

function Watch({ ms }: { ms: number | null }) {
  if (ms === null) return <span className="text-zinc-400">—</span>;
  const good = ms >= WATCH_GOAL_MS;
  return (
    <span
      className={`rounded px-1.5 py-0.5 font-semibold ${good ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}
      title="Average watch time per view on Instagram. The goal is 6 seconds or more."
    >
      {(ms / 1000).toFixed(1)}s
    </span>
  );
}

/** Every posted reel, most viewed first, with each platform's numbers side by side. */
export function ReelStatsTable() {
  const reels = useReelStats();

  return (
    <Card>
      {reels.isPending ? (
        <Loading rows={6} />
      ) : reels.isError ? (
        <ErrorNote message={errorMessage(reels.error)} onRetry={() => reels.refetch()} />
      ) : reels.data.length === 0 ? (
        <Empty>Nothing posted yet. Reels show here, ranked by views, once they go up.</Empty>
      ) : (
        <>
          <p className="border-b border-zinc-200 px-4 py-3 text-sm text-zinc-500">
            {reels.data.length} {reels.data.length === 1 ? 'post' : 'posts'}, most viewed first.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50">
                <tr>
                  <th className={`${th} w-10`}>#</th>
                  <th className={th}>Reel</th>
                  <th className={`${th} text-right`}>Views</th>
                  <th className={`${th} text-right`}>Instagram</th>
                  <th className={`${th} text-right`}>YouTube</th>
                  <th className={`${th} text-right`}>Watch</th>
                  <th className={`${th} text-right`}>Likes</th>
                  <th className={`${th} text-right`}>Comments</th>
                  <th className={`${th} text-right`}>Shares</th>
                  <th className={`${th} text-right`}>Since refresh</th>
                  <th className={`${th} text-right`}>Posted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {reels.data.map((reel, index) => (
                  <tr key={reel.id} className="hover:bg-zinc-50">
                    <td className={`${td} text-zinc-500`}>{index + 1}</td>
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <Thumbnail reel={reel} />
                        <div className="min-w-0">
                          <p className="line-clamp-2 font-semibold">{reel.title}</p>
                          <p className="mt-0.5 flex flex-wrap gap-2 text-xs">
                            {reel.links.map((link) =>
                              link.url ? (
                                <a
                                  key={link.platform}
                                  href={link.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-accent-ink font-semibold underline-offset-2 hover:underline"
                                >
                                  {PLATFORM_NAMES[link.platform]}
                                </a>
                              ) : (
                                <span key={link.platform} className="text-zinc-500">
                                  {PLATFORM_NAMES[link.platform]}
                                </span>
                              ),
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>
                      {reel.views.toLocaleString()}
                    </td>
                    <td className={`${td} text-right tabular-nums`}>
                      {count(reel.views_by_platform.instagram)}
                    </td>
                    <td className={`${td} text-right tabular-nums`}>
                      {count(reel.views_by_platform.youtube)}
                    </td>
                    <td className={`${td} text-right`}>
                      <Watch ms={reel.avg_watch_ms} />
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{count(reel.likes)}</td>
                    <td className={`${td} text-right tabular-nums`}>{count(reel.comments)}</td>
                    <td className={`${td} text-right tabular-nums`}>{count(reel.shares)}</td>
                    <td
                      className={`${td} text-right tabular-nums ${reel.views_since_refresh ? 'text-emerald-700' : 'text-zinc-400'}`}
                    >
                      {reel.views_since_refresh === null
                        ? '—'
                        : `${reel.views_since_refresh > 0 ? '+' : ''}${reel.views_since_refresh.toLocaleString()}`}
                    </td>
                    <td className={`${td} text-right whitespace-nowrap text-zinc-500`}>
                      {reel.posted_at ? timeAgo(reel.posted_at) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
