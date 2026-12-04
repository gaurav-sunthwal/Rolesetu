'use client';

import { useState } from 'react';

import { NewReel } from '@/components/marketing/NewReel';
import { ReelDetail, STATUS_TEXT } from '@/components/marketing/ReelDetail';
import { Badge, Card, Empty, ErrorNote, LoadMore, Loading, PageHeader } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { MARKETING_URL, useReelJobs, useReelStatus, type ReelJob } from '@/lib/marketing';

function activeStep(job: ReelJob): string {
  return job.steps.find((s) => s.state === 'active')?.label ?? STATUS_TEXT[job.status].text;
}

export default function MarketingPage() {
  const status = useReelStatus();
  const jobs = useReelJobs();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const all = jobs.data?.pages.flatMap((page) => page.items) ?? [];
  const selected = all.find((j) => j.id === selectedId) ?? all[0] ?? null;

  return (
    <>
      <PageHeader
        title="Marketing"
        subtitle="Make a reel with or without an idea, watch every step, and post it."
      />
      {!MARKETING_URL ? (
        <Card className="p-6 text-sm text-zinc-600">
          The reel server address is not set. Add <code>NEXT_PUBLIC_MARKETING_URL</code> to this
          panel&apos;s environment (locally it is <code>http://127.0.0.1:8770</code>, after{' '}
          <code>uv run marketing serve</code>).
        </Card>
      ) : status.isError ? (
        <Card>
          <ErrorNote message={errorMessage(status.error)} onRetry={() => void status.refetch()} />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <div className="space-y-6">
            {status.data ? (
              <NewReel status={status.data} onCreated={(job) => setSelectedId(job.id)} />
            ) : (
              <Card>
                <Loading rows={6} />
              </Card>
            )}
            <Card>
              <h2 className="border-b border-zinc-200 px-4 py-3 text-sm font-semibold">Reels</h2>
              {jobs.isPending ? (
                <Loading rows={4} />
              ) : jobs.isError ? (
                <ErrorNote message={errorMessage(jobs.error)} onRetry={() => void jobs.refetch()} />
              ) : all.length === 0 ? (
                <Empty>No reels yet. Press “Make reel” — an idea is optional.</Empty>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {all.map((job) => {
                    const state = STATUS_TEXT[job.status];
                    const current = selected?.id === job.id;
                    return (
                      <li key={job.id}>
                        <button
                          onClick={() => setSelectedId(job.id)}
                          aria-current={current ? 'true' : undefined}
                          className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-zinc-50 ${current ? 'bg-zinc-50' : ''}`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold">
                              {job.angle || job.idea || (job.mode === 'repost' ? 'Repost' : 'Reel')}
                            </span>
                            <span className="block text-xs text-zinc-500">
                              {new Date(job.created_at).toLocaleString()} · {activeStep(job)}
                            </span>
                          </span>
                          <Badge tone={state.tone}>{state.text}</Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <LoadMore
                show={Boolean(jobs.hasNextPage)}
                busy={jobs.isFetchingNextPage}
                onClick={() => void jobs.fetchNextPage()}
              />
            </Card>
          </div>
          <div>
            {selected ? (
              <ReelDetail job={selected} />
            ) : (
              !jobs.isPending && (
                <Card>
                  <Empty>Your reel&apos;s live status shows here.</Empty>
                </Card>
              )
            )}
          </div>
        </div>
      )}
    </>
  );
}
