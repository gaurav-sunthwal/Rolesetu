'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { TopFive } from '@/components/TopFive';
import { Badge, Card, Empty, ErrorNote, Skeleton, Tabs, td, th } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { SearchPerformance } from '@/lib/types';

const ENGINES = [
  { value: 'google', label: 'Google' },
  { value: 'bing', label: 'Bing' },
] as const;
const VIEWS = [
  { value: 'queries', label: 'Searches' },
  { value: 'pages', label: 'Pages' },
] as const;

export const SETUP = {
  google: 'Add GOOGLE_INDEXING_KEY to the API on Render, the same value as the GitHub secret.',
  bing: 'Add the site in Bing Webmaster Tools, then its API key to Render as BING_WEBMASTER_KEY.',
};

const n = (value: number) => value.toLocaleString('en-IN');
const nearPageOne = (position: number) => position > 10 && position <= 20;

/** Read live from Google and Bing, so it is not asked for again on every visit. */
export function useSearchPerformance() {
  return useQuery({
    queryKey: ['admin', 'search-performance'],
    queryFn: () => api<SearchPerformance>('/admin/search-performance'),
    staleTime: 10 * 60_000,
  });
}

/** What people search for when Google or Bing shows the site, and how high it ranks. */
export function SearchReport() {
  const [engine, setEngine] = useState<'google' | 'bing'>('google');
  const [view, setView] = useState<'queries' | 'pages'>('queries');
  const report = useSearchPerformance();
  const side = report.data?.[engine];
  const rows = side?.[view] ?? [];

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-ink text-[15px] font-medium">Top searches and pages · last 28 days</h2>
        <div className="flex flex-wrap gap-2">
          <Tabs tabs={ENGINES} value={engine} onChange={setEngine} label="Search engine" />
          <Tabs tabs={VIEWS} value={view} onChange={setView} label="Searches or pages" />
        </div>
      </div>
      {report.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : report.isError ? (
        <ErrorNote message={errorMessage(report.error)} onRetry={() => void report.refetch()} />
      ) : !side?.connected ? (
        <Empty>Not connected yet. {SETUP[engine]}</Empty>
      ) : side.error ? (
        <ErrorNote message={side.error} onRetry={() => void report.refetch()} />
      ) : rows.length === 0 ? (
        <Empty>Nothing to show yet. New sites can take a few days to get numbers.</Empty>
      ) : (
        <>
          <p className="text-ink-2 mb-3 text-sm tabular-nums">
            Shown {n(side.impressions)} times, clicked {n(side.clicks)} times
          </p>
          <TopFive>
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={th}>{view === 'queries' ? 'Search' : 'Page'}</th>
                  <th className={`${th} text-right`}>Shown</th>
                  <th className={`${th} text-right`}>Clicks</th>
                  <th className={`${th} text-right`}>Position</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.name} className="border-line border-t">
                    <td className={`${td} text-ink min-w-48 break-words`}>
                      {row.name.replace(/^https?:\/\/[^/]+/, '')}{' '}
                      {nearPageOne(row.position) && <Badge>Close to page 1</Badge>}
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{n(row.impressions)}</td>
                    <td className={`${td} text-right tabular-nums`}>{n(row.clicks)}</td>
                    <td className={`${td} text-right tabular-nums`}>{row.position.toFixed(1)}</td>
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
