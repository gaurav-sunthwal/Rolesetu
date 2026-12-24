'use client';

import { TopFive } from '@/components/TopFive';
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
      className="bg-raised ring-line h-16 w-10 shrink-0 rounded-md object-cover ring-1"
    />
  ) : (
    <div className="bg-raised ring-line h-16 w-10 shrink-0 rounded-md ring-1" />
  );
}

function Watch({ ms }: { ms: number | null }) {
  if (ms === null) return <span className="text-ink-3">—</span>;
  const good = ms >= WATCH_GOAL_MS;
  return (
    <span
      className={`rounded px-1.5 py-0.5 font-medium ${good ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}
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
          <p className="border-line text-ink-3 border-b px-4 py-3 text-sm">
            {reels.data.length} {reels.data.length === 1 ? 'post' : 'posts'}, most viewed first.
          </p>
          <TopFive>
            <table className="stack stack-3 w-full text-sm lg:min-w-[900px]">
              <thead className="border-line bg-raised border-b">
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
              <tbody className="divide-line divide-y">
                {reels.data.map((reel, index) => (
                  <tr key={reel.id} className="hover:bg-raised">
                    <td data-label="Rank" className={`${td} text-ink-3`}>
                      {index + 1}
                    </td>
                    <td data-lead className={td}>
                      <div className="flex items-center gap-3">
                        <Thumbnail reel={reel} />
                        <div className="min-w-0">
                          <p className="line-clamp-2 font-medium">{reel.title}</p>
                          <p className="mt-0.5 flex flex-wrap gap-2 text-xs">
                            {reel.links.map((link) =>
                              link.url ? (
                                <a
                                  key={link.platform}
                                  href={link.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-accent-ink font-medium underline-offset-2 hover:underline"
                                >
                                  {PLATFORM_NAMES[link.platform]}
                                </a>
                              ) : (
                                <span key={link.platform} className="text-ink-3">
                                  {PLATFORM_NAMES[link.platform]}
                                </span>
                              ),
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td data-label="Views" className={`${td} text-right font-medium tabular-nums`}>
                      {reel.views.toLocaleString()}
                    </td>
                    <td data-label="Instagram" className={`${td} text-right tabular-nums`}>
                      {count(reel.views_by_platform.instagram)}
                    </td>
                    <td data-label="YouTube" className={`${td} text-right tabular-nums`}>
                      {count(reel.views_by_platform.youtube)}
                    </td>
                    <td data-label="Watch" className={`${td} text-right`}>
                      <Watch ms={reel.avg_watch_ms} />
                    </td>
                    <td data-label="Likes" className={`${td} text-right tabular-nums`}>
                      {count(reel.likes)}
                    </td>
                    <td data-label="Comments" className={`${td} text-right tabular-nums`}>
                      {count(reel.comments)}
                    </td>
                    <td data-label="Shares" className={`${td} text-right tabular-nums`}>
                      {count(reel.shares)}
                    </td>
                    <td
                      data-label="Since refresh"
                      className={`${td} text-right tabular-nums ${reel.views_since_refresh ? 'text-emerald-700' : 'text-ink-3'}`}
                    >
                      {reel.views_since_refresh === null
                        ? '—'
                        : `${reel.views_since_refresh > 0 ? '+' : ''}${reel.views_since_refresh.toLocaleString()}`}
                    </td>
                    <td
                      data-label="Posted"
                      className={`${td} text-ink-3 text-right whitespace-nowrap`}
                    >
                      {reel.posted_at ? timeAgo(reel.posted_at) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TopFive>
        </>
      )}
    </Card>
  );
}
