'use client';

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Suspense, type ReactNode } from 'react';

import { type BarRow, BarList, TrendChart } from '@/components/charts';
import { TopFive } from '@/components/TopFive';
import {
  Badge,
  Card,
  Empty,
  ErrorNote,
  Loading,
  LoadMore,
  Metric,
  MetricRow,
  PageHeader,
  pill,
  pillRow,
  StatsLoading,
  td,
  th,
} from '@/components/ui';
import { api, errorMessage, LIVE_REFRESH_MS } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { LinkEmailPage, LinkEmailRow, StartPageReport } from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const PERIODS = [7, 30, 90] as const;
const n = (value: number) => value.toLocaleString('en-IN');
const count = (value: number, one: string, many: string) =>
  `${n(value)} ${value === 1 ? one : many}`;
const share = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : '–';

// Everything a visitor can press, listed even at zero so nothing looks untracked.
const ACTIONS: Record<string, string> = {
  play_sound: 'Played the video with sound',
  play_video: 'Started the video (it had not started by itself)',
  add_to_chrome: 'Pressed Add to Chrome',
  see_jobs: 'Pressed Check the latest jobs',
  get_started: 'Pressed Get started or Log in',
  email_open: 'Opened “Send extension to my laptop”',
  share_link: 'Shared the extension link',
  copy_link: 'Copied the extension link',
  demo_restart: 'Restarted the autofill demo',
  demo_autofill: 'Pressed Autofill in the demo',
  demo_ai: 'Pressed Write with AI in the demo',
  faq: 'Opened a question',
  link: 'Opened another link',
};
// Top to bottom, as named in dashboard/src/app/start/page.tsx.
const SECTIONS = [
  'Try autofill',
  'Screenshots',
  'Fresh jobs',
  'All features',
  'Three steps',
  'Questions',
];
const DEVICES: Record<string, string> = { mobile: 'Phone', tablet: 'Tablet', desktop: 'Laptop' };
const OUTCOMES = {
  opened: 'Opened',
  clicked: 'Clicked the link',
  unopened: 'Not opened',
  failed: 'Failed',
} as const;

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-ink text-[15px] font-medium">{title}</h2>
      {note && <p className="text-ink-3 mt-1 text-xs">{note}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

/** Every day of the period, so a day with no visitors shows as zero. */
function dailyVisitors(report: StartPageReport, days: number) {
  const known = new Map(report.days.map((row) => [row.day, row.visitors]));
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(Date.now() - (days - 1 - index) * 86_400_000).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kolkata',
    });
    return { day, value: known.get(day) ?? 0 };
  });
}

function Report({
  report,
  days,
  children,
}: {
  report: StartPageReport;
  days: number;
  children: ReactNode;
}) {
  const { emails, visitors } = report;
  const rowsOf = (action: string) => report.actions.filter((row) => row.action === action);
  const details = (action: string): BarRow[] =>
    rowsOf(action).map((row) => ({ label: row.detail ?? 'Unknown', value: row.times }));
  const addToChrome = rowsOf('add_to_chrome')[0];

  const actions = Object.entries(ACTIONS)
    .map(([action, label]): BarRow => {
      const rows = rowsOf(action);
      const times = rows.reduce((sum, row) => sum + row.times, 0);
      const pressed = count(times, 'time', 'times');
      return {
        label,
        value: times,
        // One person may open several questions, so people can't be added up across them.
        text:
          rows.length === 1
            ? `${pressed} by ${count(rows[0]!.people, 'person', 'people')}`
            : pressed,
      };
    })
    .sort((a, b) => b.value - a.value);
  const reached = SECTIONS.map((section): BarRow => {
    const people = rowsOf('section').find((row) => row.detail === section)?.people ?? 0;
    return {
      label: section,
      value: people,
      text: `${count(people, 'person', 'people')}, ${share(people, visitors)}`,
    };
  });

  return (
    <div className="space-y-6">
      <MetricRow columns={6}>
        <Metric label="Visitors" value={visitors} note="Counted once a day each" />
        <Metric
          label="Add to Chrome"
          value={addToChrome?.people ?? 0}
          note={`people · ${n(addToChrome?.times ?? 0)} presses`}
        />
        <Metric
          label="Emails added"
          value={emails.added}
          note={count(emails.people, 'address', 'different addresses')}
        />
        <Metric label="Sent" value={emails.sent} note={`${n(emails.failed)} failed`} />
        <Metric
          label="Opened"
          value={emails.opened}
          note={`${share(emails.opened, emails.sent)} of sent`}
        />
        <Metric
          label="Clicked the link"
          value={emails.clicked}
          note={`${share(emails.clicked, emails.sent)} of sent`}
        />
      </MetricRow>

      {children}

      <Section title="Visitors per day">
        <TrendChart points={dailyVisitors(report, days)} unit="visitors" height={220} />
      </Section>

      <Section
        title="What visitors did"
        note="Presses on the page. Pausing or skipping inside the YouTube player can’t be seen."
      >
        <BarList rows={actions} unit="times" />
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="How far down they got" note="People who reached each part of the page.">
          <BarList rows={reached} unit="people" max={visitors} accent />
        </Section>
        <Section
          title="Where they came from"
          note="The ad’s utm_source, or the site before this one."
        >
          {report.sources.length === 0 ? (
            <p className="text-ink-2 text-sm">No visitors yet.</p>
          ) : (
            <BarList
              rows={report.sources.map((row) => ({
                label: row.source ?? 'Direct or unknown',
                value: row.visitors,
                text: `${count(row.visitors, 'visitor', 'visitors')}, ${count(row.emails, 'email', 'emails')}`,
              }))}
              unit="visitors"
            />
          )}
          {report.devices.length > 0 && (
            <div className="border-line mt-5 border-t pt-5">
              <BarList
                rows={report.devices
                  .map((row) => ({
                    label: DEVICES[row.device] ?? row.device,
                    value: row.visitors,
                    text: `${count(row.visitors, 'visitor', 'visitors')}, ${share(row.visitors, visitors)}`,
                  }))
                  .sort((a, b) => b.value - a.value)}
                unit="visitors"
              />
            </div>
          )}
        </Section>
        {details('faq').length > 0 && (
          <Section title="Questions they opened">
            <BarList rows={details('faq')} unit="times" />
          </Section>
        )}
        {details('link').length > 0 && (
          <Section title="Other links they opened">
            <BarList rows={details('link')} unit="times" />
          </Section>
        )}
      </div>
    </div>
  );
}

function outcomeOf(row: LinkEmailRow) {
  if (row.status === 'failed') return <Badge tone="red">Failed</Badge>;
  if (row.status === 'sending') return <Badge>Sending</Badge>;
  if (row.clicked_at) return <Badge tone="green">Clicked the link</Badge>;
  if (row.opened_at) return <Badge tone="blue">Opened</Badge>;
  return <Badge tone="amber">Sent, not opened</Badge>;
}

function Emails() {
  const [outcome, setOutcome] = useUrlFilter('outcome');
  const emails = useInfiniteQuery({
    queryKey: ['admin', 'start-page', 'emails', outcome],
    queryFn: ({ pageParam }) =>
      api<LinkEmailPage>('/admin/start-page/emails', {
        params: { outcome: outcome ?? undefined, cursor: pageParam },
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    refetchInterval: LIVE_REFRESH_MS,
  });
  const rows = emails.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section>
      <h2 className="text-ink text-lg font-medium">People who asked for the link by email</h2>
      <p className="text-ink-2 mt-1 max-w-2xl text-sm text-pretty">
        “Sent” means the mail service accepted it; “Opened” proves it arrived. Some mail apps hide
        opens, so a few people marked “not opened” did read it.
      </p>
      <div className={`${pillRow} my-4`} role="group" aria-label="Filter by result">
        <button onClick={() => setOutcome(null)} aria-pressed={!outcome} className={pill(!outcome)}>
          All
        </button>
        {Object.entries(OUTCOMES).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setOutcome(key)}
            aria-pressed={outcome === key}
            className={pill(outcome === key)}
          >
            {label}
          </button>
        ))}
      </div>
      <Card>
        {emails.isPending ? (
          <Loading />
        ) : emails.isError ? (
          <ErrorNote message={errorMessage(emails.error)} onRetry={() => emails.refetch()} />
        ) : rows.length === 0 ? (
          <Empty>
            {outcome ? 'No emails with this result.' : 'Nobody has asked for the link yet.'}
          </Empty>
        ) : (
          <TopFive>
            <table className="stack w-full text-sm">
              <thead className="border-line border-b">
                <tr>
                  <th className={th}>Email</th>
                  <th className={th}>Result</th>
                  <th className={th}>Asked</th>
                  <th className={th}>Opened</th>
                  <th className={th}>Clicked</th>
                  <th className={th}>From</th>
                </tr>
              </thead>
              <tbody className="divide-line divide-y">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td data-lead data-label="Email" className={`${td} font-medium break-all`}>
                      {row.email}
                    </td>
                    <td data-label="Result" className={td}>
                      {outcomeOf(row)}
                    </td>
                    <td data-label="Asked" className={`${td} text-ink-2 whitespace-nowrap`}>
                      {formatDateTime(row.created_at)}
                    </td>
                    <td data-label="Opened" className={`${td} text-ink-2 whitespace-nowrap`}>
                      {row.opened_at ? formatDateTime(row.opened_at) : '–'}
                    </td>
                    <td data-label="Clicked" className={`${td} text-ink-2 whitespace-nowrap`}>
                      {row.clicked_at ? formatDateTime(row.clicked_at) : '–'}
                    </td>
                    <td data-label="From" className={`${td} text-ink-2`}>
                      {row.source ?? 'Direct'}, {(DEVICES[row.device] ?? row.device).toLowerCase()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TopFive>
        )}
        <LoadMore
          show={emails.hasNextPage}
          busy={emails.isFetchingNextPage}
          onClick={() => emails.fetchNextPage()}
        />
      </Card>
    </section>
  );
}

function StartPage() {
  const [picked, setPicked] = useUrlFilter('days');
  const days = PERIODS.find((period) => String(period) === picked) ?? 30;
  const report = useQuery({
    queryKey: ['admin', 'start-page', days],
    queryFn: () => api<StartPageReport>('/admin/start-page', { params: { days: String(days) } }),
    refetchInterval: LIVE_REFRESH_MS,
  });

  return (
    <>
      <PageHeader
        title="Start page"
        subtitle="rolesetu.tech/start, where the ads lead: who came, what they pressed, and the extension links emailed to them."
      >
        <div className={pillRow} role="group" aria-label="Period">
          {PERIODS.map((period) => (
            <button
              key={period}
              onClick={() => setPicked(String(period))}
              aria-pressed={days === period}
              className={pill(days === period)}
            >
              {period} days
            </button>
          ))}
        </div>
      </PageHeader>
      <div>
        {report.isPending ? (
          <StatsLoading count={6} />
        ) : report.isError ? (
          <Card>
            <ErrorNote message={errorMessage(report.error)} onRetry={() => report.refetch()} />
          </Card>
        ) : (
          <Report report={report.data} days={days}>
            <Emails />
          </Report>
        )}
      </div>
    </>
  );
}

export default function StartPagePage() {
  return (
    <Suspense>
      <StartPage />
    </Suspense>
  );
}
