'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Suspense, useState } from 'react';

import { BarList, TrendChart } from '@/components/charts';
import { SearchReport, SETUP, useSearchPerformance } from '@/components/SearchReport';
import {
  Badge,
  Card,
  Empty,
  ErrorNote,
  Loading,
  LoadMore,
  PageHeader,
  pill,
  pillRow,
  Skeleton,
  StatsLoading,
  Tabs,
  td,
  th,
  Metric,
  MetricRow,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatDay } from '@/lib/format';
import type { IndexSummary, SearchPageList } from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const KINDS: Record<string, string> = {
  job: 'Single job pages',
  job_list: 'Jobs by city and role',
  company: 'Company pages',
  blog: 'Blog posts',
  skills: 'Skills pages',
  ats: 'ATS checker pages',
  feature: 'Feature pages',
  other: 'Home and others',
};

// Google's own wording, in plain words.
const REASONS: Record<string, string> = {
  'Discovered - currently not indexed': 'Google knows the page but has not read it yet',
  'Crawled - currently not indexed': 'Google read the page and chose not to add it',
  'URL is unknown to Google': 'Google has not found the page yet',
  'Excluded by ‘noindex’ tag': 'The page told Google to stay away when it last looked',
};

const STATUSES = {
  new: 'New today',
  indexed: 'On Google',
  not_indexed: 'Not on Google',
  unchecked: 'Not checked yet',
};

const n = (value: number) => value.toLocaleString('en-IN');
const percent = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : '—';

/** How much of the site is on Google, and what was added today. */
function IndexCounts({ index }: { index: IndexSummary }) {
  const performance = useSearchPerformance();
  const bing = performance.data?.bing;
  return (
    <MetricRow columns={5}>
      <Metric
        label="Pages on Google"
        value={n(index.indexed)}
        note={`of ${n(index.checked)} checked · the site has ${n(index.pages)}`}
      />
      <Metric
        label="New on Google today"
        value={n(index.indexed_today)}
        note="Were not there at the check before"
      />
      <Metric
        label="Sent to Google today"
        value={n(index.sent_to_google_today)}
        note="New and changed job pages, 200 a day at most"
      />
      <Metric
        label="Sent to Bing today"
        value={n(index.sent_to_bing_today)}
        note="New and changed pages of every sort"
      />
      <Metric
        label="Pages on Bing"
        value={bing?.in_index == null ? '—' : n(bing.in_index)}
        note={bing?.connected === false ? 'Not connected yet' : 'Bing’s own count'}
      />
    </MetricRow>
  );
}

/** Times shown and clicks in Google, day by day. */
function Trend() {
  const [value, setValue] = useState<'impressions' | 'clicks'>('impressions');
  const performance = useSearchPerformance();
  const google = performance.data?.google;
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-ink text-[15px] font-medium">Google · last 28 days</h2>
          {google?.connected && !google.error && (
            <p className="text-ink-2 mt-1 text-sm tabular-nums">
              Shown {n(google.impressions)} times, clicked {n(google.clicks)} times. Google’s
              numbers run 2 to 3 days behind.
            </p>
          )}
        </div>
        <Tabs
          tabs={[
            { value: 'impressions', label: 'Times shown' },
            { value: 'clicks', label: 'Clicks' },
          ]}
          value={value}
          onChange={setValue}
          label="Times shown or clicks"
        />
      </div>
      {performance.isPending ? (
        <Skeleton className="h-60 w-full rounded-xl" />
      ) : performance.isError ? (
        <ErrorNote
          message={errorMessage(performance.error)}
          onRetry={() => void performance.refetch()}
        />
      ) : !google?.connected ? (
        <Empty>Not connected yet. {SETUP.google}</Empty>
      ) : google.error ? (
        <ErrorNote message={google.error} onRetry={() => void performance.refetch()} />
      ) : !google.by_day?.length ? (
        <Empty>Google has not shown the site in this period.</Empty>
      ) : (
        <TrendChart
          points={google.by_day.map((day) => ({ day: day.day, value: day[value] }))}
          unit={value === 'clicks' ? 'clicks' : 'times shown'}
          height={240}
        />
      )}
    </Card>
  );
}

/** Each sort of page side by side: how many are on Google and what they bring in. */
function WhatWorks({ index }: { index: IndexSummary }) {
  const google = useSearchPerformance().data?.google;
  const known = google?.connected && !google.error;
  const rows = index.kinds
    .map((kind) => ({
      ...kind,
      clicks: google?.by_kind?.find((total) => total.kind === kind.kind)?.clicks ?? 0,
      shown: google?.by_kind?.find((total) => total.kind === kind.kind)?.impressions ?? 0,
    }))
    .sort((a, b) => b.clicks - a.clicks || b.shown - a.shown);
  return (
    <Card className="p-5">
      <h2 className="text-ink text-[15px] font-medium">What is working</h2>
      <p className="text-ink-2 mt-1 mb-3 text-sm">
        Most clicks from Google first, last 28 days. One search can show several pages, so these add
        up to more than the total above.
      </p>
      <div className="overflow-x-auto">
        <table className="stack stack-3 w-full text-sm">
          <thead>
            <tr>
              <th className={th}>Pages</th>
              <th className={`${th} text-right`}>Clicks</th>
              <th className={`${th} text-right`}>Shown</th>
              <th className={`${th} text-right`}>On Google</th>
              <th className={`${th} text-right`}>Share</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.kind} className="border-line border-t">
                <td data-lead data-label="Pages" className={`${td} text-ink min-w-40`}>
                  {KINDS[row.kind] ?? row.kind}
                </td>
                <td data-label="Clicks" className={`${td} text-right tabular-nums`}>
                  {known ? n(row.clicks) : '—'}
                </td>
                <td data-label="Shown" className={`${td} text-right tabular-nums`}>
                  {known ? n(row.shown) : '—'}
                </td>
                <td
                  data-label="On Google"
                  className={`${td} text-right whitespace-nowrap tabular-nums`}
                >
                  {n(row.indexed)} <span className="text-ink-3">of {n(row.checked)} checked</span>
                </td>
                <td data-label="Share" className={`${td} text-right tabular-nums`}>
                  {percent(row.indexed, row.checked)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function NotOnGoogle({ index }: { index: IndexSummary }) {
  return (
    <Card className="p-5">
      <h2 className="text-ink mb-4 text-[15px] font-medium">Why pages are not on Google</h2>
      {index.reasons.length === 0 ? (
        <Empty>Every page checked so far is on Google.</Empty>
      ) : (
        <BarList
          unit="pages"
          rows={index.reasons.map((reason) => ({
            label: REASONS[reason.state] ?? reason.state,
            value: reason.pages,
          }))}
        />
      )}
    </Card>
  );
}

function NewByDay({ index }: { index: IndexSummary }) {
  return (
    <Card className="p-5">
      <h2 className="text-ink mb-4 text-[15px] font-medium">New on Google, day by day</h2>
      {index.new_by_day.length === 0 ? (
        <Empty>Nothing yet. It takes two checks, a day apart, to see a page arrive.</Empty>
      ) : (
        <BarList
          unit="pages"
          rows={[...index.new_by_day]
            .reverse()
            .slice(0, 10)
            .map((day) => ({ label: formatDay(day.day), value: day.pages }))}
        />
      )}
    </Card>
  );
}

/** Every page of the site with Google's last answer about it. */
function PageList() {
  const [status, setStatus] = useUrlFilter('status');
  const [kind, setKind] = useUrlFilter('kind');
  const list = useInfiniteQuery({
    queryKey: ['admin', 'search-index', 'pages', status, kind],
    queryFn: ({ pageParam }) =>
      api<SearchPageList>('/admin/search-index/pages', {
        params: { status: status ?? undefined, kind: kind ?? undefined, cursor: pageParam },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
  });
  const rows = list.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section>
      <h2 className="text-ink mb-4 text-[15px] font-medium">Every page</h2>
      <div className={`${pillRow} mb-3`} role="group" aria-label="Filter by status">
        <button onClick={() => setStatus(null)} aria-pressed={!status} className={pill(!status)}>
          All
        </button>
        {Object.entries(STATUSES).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setStatus(key)}
            aria-pressed={status === key}
            className={pill(status === key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={`${pillRow} mb-4`} role="group" aria-label="Filter by sort of page">
        {Object.entries(KINDS).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setKind(kind === key ? null : key)}
            aria-pressed={kind === key}
            className={pill(kind === key)}
          >
            {label}
          </button>
        ))}
      </div>
      <Card>
        {list.isPending ? (
          <Loading />
        ) : list.isError ? (
          <ErrorNote message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
        ) : rows.length === 0 ? (
          <Empty>No pages here.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="stack w-full text-sm">
              <thead>
                <tr>
                  <th className={th}>Page</th>
                  <th className={th}>On Google</th>
                  <th className={th}>Google last read it</th>
                  <th className={th}>Checked</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.url} className="border-line border-t">
                    <td data-lead data-label="Page" className={`${td} max-w-md min-w-56`}>
                      <a
                        href={row.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-ink break-words underline-offset-4 hover:underline"
                      >
                        {new URL(row.url).pathname}
                      </a>
                    </td>
                    <td data-label="On Google" className={`${td} min-w-48`}>
                      {row.indexed ? (
                        <Badge tone="green">
                          {row.indexed_on ? `Since ${formatDay(row.indexed_on)}` : 'Yes'}
                        </Badge>
                      ) : row.indexed === false ? (
                        <span className="text-ink-2">
                          {REASONS[row.state ?? ''] ?? row.state ?? 'No'}
                        </span>
                      ) : (
                        <span className="text-ink-3">Not checked yet</span>
                      )}
                    </td>
                    <td
                      data-label="Google last read it"
                      className={`${td} text-ink-2 whitespace-nowrap`}
                    >
                      {row.last_crawled ? formatDateTime(row.last_crawled) : 'Never'}
                    </td>
                    <td data-label="Checked" className={`${td} text-ink-2 whitespace-nowrap`}>
                      {row.checked_at ? formatDateTime(row.checked_at) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <LoadMore
          show={Boolean(list.hasNextPage)}
          busy={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        />
      </Card>
    </section>
  );
}

function Search() {
  const index = useQuery({
    queryKey: ['admin', 'search-index'],
    queryFn: () => api<IndexSummary>('/admin/search-index'),
  });
  const checked = index.data?.last_checked;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Google & Bing"
        subtitle={
          checked
            ? `How the site does in search. Google was last asked about its pages on ${formatDateTime(checked)}; that happens once a day.`
            : 'How the site does in search. Google is asked about its pages once a day.'
        }
      />
      {index.isPending ? (
        <StatsLoading count={5} />
      ) : index.isError ? (
        <ErrorNote message={errorMessage(index.error)} onRetry={() => void index.refetch()} />
      ) : (
        <IndexCounts index={index.data} />
      )}
      <Trend />
      {index.data && index.data.checked > 0 && (
        <>
          <WhatWorks index={index.data} />
          <div className="grid gap-6 lg:grid-cols-2">
            <NotOnGoogle index={index.data} />
            <NewByDay index={index.data} />
          </div>
        </>
      )}
      <SearchReport />
      <PageList />
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense>
      <Search />
    </Suspense>
  );
}
