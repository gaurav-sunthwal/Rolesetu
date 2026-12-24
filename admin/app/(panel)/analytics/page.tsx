'use client';

import { useQuery } from '@tanstack/react-query';
import { Suspense } from 'react';

import { BarList, TrendChart } from '@/components/charts';
import { Recordings } from '@/components/Posthog';
import { TopFive } from '@/components/TopFive';
import {
  Card,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  StatsLoading,
  button,
  pill,
  pillRow,
  td,
  th,
  Metric,
  MetricRow,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { PosthogReport } from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const PERIODS = [7, 30, 90] as const;
// Tables counted in events (how often); the rest in people (how many).
const BY_EVENTS = new Set(['pages', 'clicks', 'events', 'extension', 'extension_sites']);

const n = (value: number) => value.toLocaleString('en-IN');

function NotConnected() {
  return (
    <Card className="p-5">
      <h2 className="text-ink text-[15px] font-medium">Connect PostHog to see this page</h2>
      <p className="text-ink-2 mt-2 text-sm">
        The website and extension already send events once their key is set. To read them here, the
        API needs a personal key:
      </p>
      <ol className="text-ink-2 mt-3 list-decimal space-y-1.5 pl-5 text-sm">
        <li>
          In PostHog: Settings → Personal API keys → Create, with the <b>Query: Read</b> and{' '}
          <b>Session recording: Read</b> scopes, for this project.
        </li>
        <li>Note the project id (Settings → Project → Project ID, a number).</li>
        <li>
          On the API (Heroku config vars) set <code>POSTHOG_PERSONAL_API_KEY</code> and{' '}
          <code>POSTHOG_PROJECT_ID</code>, plus <code>POSTHOG_PROJECT_KEY</code> (the phc_ key) so
          extension events are forwarded.
        </li>
      </ol>
    </Card>
  );
}

/** What broke, most often first: website exceptions and the extension's own failures. */
function Errors({ report }: { report: PosthogReport }) {
  return (
    <Card>
      <div className="border-line flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="text-ink text-[15px] font-medium">Errors ({report.errors.length})</h2>
        {report.errors_url && (
          <a
            href={report.errors_url}
            target="_blank"
            rel="noreferrer"
            className="text-accent text-sm hover:underline"
          >
            Open error tracking
          </a>
        )}
      </div>
      {report.errors.length === 0 ? (
        <Empty>No errors in this period.</Empty>
      ) : (
        <TopFive>
          <table className="stack w-full text-sm">
            <thead className="border-line border-b">
              <tr>
                <th className={th}>Where</th>
                <th className={th}>Error</th>
                <th className={th}>Page or version</th>
                <th className={th}>Times</th>
                <th className={th}>People</th>
                <th className={th}>Last seen</th>
              </tr>
            </thead>
            <tbody className="divide-line divide-y">
              {report.errors.map((error) => (
                <tr key={`${error.source}-${error.error}`}>
                  <td data-lead data-label="Where" className={td}>
                    {error.source === 'website' ? 'Website' : 'Extension'}
                  </td>
                  <td
                    data-label="Error"
                    className={`${td} max-w-md truncate font-medium`}
                    title={error.error}
                  >
                    {error.error}
                  </td>
                  <td data-label="Page or version" className={`${td} text-ink-2 max-w-56 truncate`}>
                    {error.detail ?? '–'}
                  </td>
                  <td data-label="Times" className={`${td} tabular-nums`}>
                    {n(error.events)}
                  </td>
                  <td data-label="People" className={`${td} tabular-nums`}>
                    {n(error.people)}
                  </td>
                  <td data-label="Last seen" className={`${td} whitespace-nowrap`}>
                    {formatDateTime(error.last_seen)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TopFive>
      )}
    </Card>
  );
}

function Report({ report }: { report: PosthogReport }) {
  return (
    <div className="space-y-6">
      {report.problems.length > 0 && (
        <Card className="p-4 ring-amber-200">
          <p className="text-sm font-medium text-amber-800">Some sections could not be read</p>
          <ul className="mt-1 text-xs text-amber-800">
            {report.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </Card>
      )}

      <MetricRow columns={5}>
        <Metric label="People" value={report.people} />
        <Metric label="Signed in" value={report.signed_in_people} />
        <Metric label="Page views" value={report.pageviews} />
        <Metric label="Sessions" value={report.sessions} />
        <Metric label="Extension events" value={report.extension_events} />
      </MetricRow>

      <Card className="p-5">
        <h2 className="text-ink text-[15px] font-medium">People per day</h2>
        <p className="text-ink-3 mt-1 text-xs">Anyone who did anything: website or extension.</p>
        <div className="mt-4">
          <TrendChart
            unit="People"
            points={report.daily.map((day) => ({ day: day.day, value: day.people }))}
            height={240}
          />
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {report.breakdowns.map((table) => {
          const byEvents = BY_EVENTS.has(table.key);
          return (
            <Card key={table.key} className="p-5">
              <h2 className="text-ink text-[15px] font-medium">{table.title}</h2>
              <p className="text-ink-3 mt-1 text-xs">{byEvents ? 'Times' : 'People'}</p>
              <div className="mt-4">
                {table.rows.length === 0 ? (
                  <p className="text-ink-3 text-sm">Nothing yet.</p>
                ) : (
                  <BarList
                    unit={table.title}
                    rows={table.rows.map((row) => ({
                      label: row.label,
                      value: byEvents ? row.events : row.people,
                    }))}
                  />
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <h2 className="border-line text-ink border-b px-4 py-3 text-[15px] font-medium">
          Latest people ({report.people_list.length})
        </h2>
        {report.people_list.length === 0 ? (
          <Empty>Nobody in this period.</Empty>
        ) : (
          <TopFive>
            <table className="stack w-full text-sm">
              <thead className="border-line border-b">
                <tr>
                  <th className={th}>Who</th>
                  <th className={th}>Last seen</th>
                  <th className={th}>First seen</th>
                  <th className={th}>Came from</th>
                  <th className={th}>Campaign</th>
                  <th className={th}>Country</th>
                  <th className={th}>Browser</th>
                  <th className={th}>Pages</th>
                  <th className={th}>Events</th>
                </tr>
              </thead>
              <tbody className="divide-line divide-y">
                {report.people_list.map((person) => (
                  <tr key={person.distinct_id}>
                    <td data-lead data-label="Who" className={`${td} max-w-56 truncate`}>
                      <a
                        href={person.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-accent hover:underline"
                        title={person.email ?? person.distinct_id}
                      >
                        {person.email ?? person.name ?? 'Anonymous visitor'}
                      </a>
                    </td>
                    <td data-label="Last seen" className={`${td} whitespace-nowrap`}>
                      {formatDateTime(person.last_seen)}
                    </td>
                    <td data-label="First seen" className={`${td} whitespace-nowrap`}>
                      {formatDateTime(person.first_seen)}
                    </td>
                    <td data-label="Came from" className={td}>
                      {person.came_from ?? '–'}
                    </td>
                    <td data-label="Campaign" className={td}>
                      {person.utm_source ?? '–'}
                    </td>
                    <td data-label="Country" className={td}>
                      {person.country ?? '–'}
                    </td>
                    <td data-label="Browser" className={td}>
                      {person.browser ?? '–'}
                    </td>
                    <td data-label="Pages" className={`${td} tabular-nums`}>
                      {n(person.pageviews)}
                    </td>
                    <td data-label="Events" className={`${td} tabular-nums`}>
                      {n(person.events)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TopFive>
        )}
      </Card>

      <Errors report={report} />

      <Recordings recordings={report.recordings} />
    </div>
  );
}

function Analytics() {
  const [daysParam, setDays] = useUrlFilter('days');
  const days = PERIODS.find((period) => String(period) === daysParam) ?? 30;
  const report = useQuery({
    queryKey: ['admin', 'posthog', days],
    queryFn: () => api<PosthogReport>('/admin/posthog', { params: { days: String(days) } }),
    // Each load runs several PostHog queries, which PostHog limits per hour.
    staleTime: 5 * 60_000,
  });

  return (
    <div>
      <PageHeader
        title="Product analytics"
        subtitle="From PostHog: who comes, where they first came from, what they do on the website and in the extension, and recordings of their visits."
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className={pillRow} role="group" aria-label="Period">
            {PERIODS.map((period) => (
              <button
                key={period}
                className={pill(period === days)}
                aria-pressed={period === days}
                onClick={() => setDays(String(period))}
              >
                {period} days
              </button>
            ))}
          </div>
          {report.data?.project_url && (
            <a
              href={report.data.project_url}
              target="_blank"
              rel="noreferrer"
              className={`${button} h-8 px-3 text-xs`}
            >
              Open PostHog
            </a>
          )}
        </div>
      </PageHeader>
      {report.isPending ? (
        <div className="space-y-6">
          <StatsLoading count={5} />
          <Card>
            <Loading rows={6} />
          </Card>
        </div>
      ) : report.isError ? (
        <ErrorNote message={errorMessage(report.error)} onRetry={() => void report.refetch()} />
      ) : report.data.configured ? (
        <Report report={report.data} />
      ) : (
        <NotConnected />
      )}
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense>
      <Analytics />
    </Suspense>
  );
}
