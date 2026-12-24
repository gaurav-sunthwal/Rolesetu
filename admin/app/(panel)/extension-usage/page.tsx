'use client';

import { useQuery } from '@tanstack/react-query';
import { Suspense } from 'react';

import { BarList, TrendChart } from '@/components/charts';
import { TopFive } from '@/components/TopFive';
import {
  Card,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  pillRow,
  td,
  th,
  Metric,
  MetricRow,
  pill,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, formatDay } from '@/lib/format';
import type { ExtAnalytics } from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const PRESETS = [
  { label: '24 h', hours: 24 },
  { label: '7 d', hours: 168 },
  { label: '30 d', hours: 720 },
  { label: '90 d', hours: 2160 },
] as const;

/** What each event means, in the words an admin reads. */
const EVENT_NAMES: Record<string, string> = {
  extension_installed: 'Installed',
  extension_updated: 'Updated',
  extension_connected: 'Connected an account',
  extension_uninstalled: 'Removed the extension',
  setup_opened: 'Setup page opened',
  setup_page_seen: 'Setup page loaded',
  signup_started: 'Started signing up',
  sign_in_failed: 'Sign-in failed',
  signed_in: 'Signed in',
  connect_failed: 'Connecting failed',
  uninstall_reason: 'Said why they removed it',
  popup_opened: 'Opened the popup',
  popup_loaded: 'Popup stats loaded',
  popup_clicked: 'Pressed a popup button',
  page_checked: 'Pressed "Check this page"',
  job_detected: 'Job page found',
  form_detected: 'Application form found',
  panel_opened: 'Opened the panel',
  job_scored: 'Job scored',
  apply_clicked: 'Clicked Apply',
  application_tracked: 'Added to tracker',
  autofill_offered: 'Autofill offered',
  autofill_filled: 'Autofill filled',
  autofill_failed: 'Autofill failed',
  autofill_undone: 'Learned answer undone',
  autofill_learned: 'Answer learned (automatic)',
  answer_saved: 'Answer saved (button)',
  suggestion_shown: 'Suggestion shown',
  suggestion_used: 'Suggestion used',
  ai_requested: 'AI asked',
  ai_succeeded: 'AI answered',
  ai_failed: 'AI failed',
  review_asked: 'Asked for a review',
  review_answered: 'Answered the review ask',
  ext_error: 'Extension error',
};

const n = (value: number) => value.toLocaleString();
const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part * 100) / whole)}%` : '–';

/** A bar's number, with a quieter second one beside it. */
function Share({ count, share }: { count: string; share: string }) {
  return (
    <>
      {count} <span className="text-ink-3 ml-1.5 font-normal">{share}</span>
    </>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <h2 className="text-ink px-4 pt-4 text-[15px] font-medium">{title}</h2>
      <p className="text-ink-3 px-4 pb-3 text-sm">{note}</p>
      {children}
    </Card>
  );
}

function Funnel({ steps }: { steps: ExtAnalytics['funnel'] }) {
  const first = steps[0]?.users ?? 0;
  if (steps.every((step) => step.users === 0))
    return <Empty>No one has reached a form yet in this period.</Empty>;
  return (
    <div className="px-4 pb-5">
      <BarList
        unit="people at each step"
        accent
        max={first}
        rows={steps.map((step, index) => ({
          label: `${index + 1}. ${step.label}`,
          value: step.users,
          text: <Share count={`${n(step.users)} people`} share={pct(step.users, first)} />,
        }))}
      />
    </div>
  );
}

function Daily({ rows }: { rows: ExtAnalytics['daily'] }) {
  if (rows.length === 0) return <Empty>No activity in this period.</Empty>;
  // Newest first in the table; a chart reads left to right.
  const points = rows
    .map((row) => ({ day: row.day, value: row.active_users }))
    .sort((a, b) => a.day.localeCompare(b.day));
  return (
    <>
      <div className="px-4 pb-4">
        <TrendChart points={points} unit="active users" height={220} />
      </div>
      <TopFive>
        <table className="stack stack-3 w-full text-sm">
          <thead className="border-line border-y">
            <tr>
              <th className={th}>Day</th>
              <th className={th}>Active users</th>
              <th className={th}>Forms filled</th>
              <th className={th}>Answers saved</th>
              <th className={th}>Answers reused</th>
              <th className={th}>AI answers</th>
              <th className={th}>Jobs scored</th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {rows.map((row) => (
              <tr key={row.day}>
                <td data-lead data-label="Day" className={td}>
                  {formatDay(row.day)}
                </td>
                <td data-label="Active users" className={`${td} tabular-nums`}>
                  {n(row.active_users)}
                </td>
                <td data-label="Forms filled" className={`${td} tabular-nums`}>
                  {n(row.autofill_filled)}
                </td>
                <td data-label="Answers saved" className={`${td} tabular-nums`}>
                  {n(row.answers_saved)}
                </td>
                <td data-label="Answers reused" className={`${td} tabular-nums`}>
                  {n(row.suggestions_used)}
                </td>
                <td data-label="AI answers" className={`${td} tabular-nums`}>
                  {n(row.ai_answers)}
                </td>
                <td data-label="Jobs scored" className={`${td} tabular-nums`}>
                  {n(row.jobs_scored)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TopFive>
    </>
  );
}

function Ai({ ai }: { ai: ExtAnalytics['ai'] }) {
  if (ai.requested === 0)
    return <Empty>No one asked AI to write or improve an answer in this period.</Empty>;
  return (
    <div className="grid gap-6 px-4 pb-4 md:grid-cols-3">
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between">
          <dt>Asked</dt>
          <dd className="tabular-nums">{n(ai.requested)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Answered</dt>
          <dd className="tabular-nums">
            {n(ai.succeeded)} ({pct(ai.succeeded, ai.requested)})
          </dd>
        </div>
        <div className="flex justify-between">
          <dt>Failed</dt>
          <dd className="tabular-nums">{n(ai.failed)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Hit the daily limit</dt>
          <dd className="tabular-nums">{n(ai.limit_hits)}</dd>
        </div>
      </dl>
      <div className="text-sm">
        <p className="mb-1 font-medium">Why it failed</p>
        {ai.failures.length === 0 ? (
          <p className="text-ink-3">No failures.</p>
        ) : (
          <ul className="space-y-1">
            {ai.failures.map((row) => (
              <li key={row.label} className="flex justify-between">
                <span>{row.label.replace('_', ' ')}</span>
                <span className="tabular-nums">{n(row.events)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 mb-1 font-medium">Write or improve</p>
        <ul className="space-y-1">
          {ai.by_mode.map((row) => (
            <li key={row.label} className="flex justify-between">
              <span>{row.label}</span>
              <span className="tabular-nums">{n(row.events)}</span>
            </li>
          ))}
        </ul>
      </div>
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between">
          <dt>Paid by Rolesetu</dt>
          <dd className="tabular-nums">{n(ai.paid_calls)} calls</dd>
        </div>
        <div className="flex justify-between">
          <dt>On users&apos; own keys</dt>
          <dd className="tabular-nums">{n(ai.own_key_calls)} calls</dd>
        </div>
        <div className="flex justify-between">
          <dt>Tokens in / out</dt>
          <dd className="tabular-nums">
            {n(ai.input_tokens)} / {n(ai.output_tokens)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

// Every popup button, so one nobody presses still shows (with 0).
const POPUP_TARGETS: [string, string][] = [
  ['check_page', 'Check this page'],
  ['tracker', 'Tracker'],
  ['find_jobs', 'Find jobs'],
  ['resume', 'Resume'],
  ['check_link', 'Check a link'],
  ['dashboard', 'Open dashboard (header)'],
  ['follow_ups', 'Follow-ups due'],
  ['get_pro', 'Get Pro'],
  ['heatmap', 'Looked at the grid (hover)'],
  ['settings', 'Settings'],
  ['retry', 'Try again (stats failed)'],
  ['setup', 'Set up (signed out)'],
];

const LOAD_STATES: Record<string, string> = {
  stats: 'Stats shown',
  no_stats: 'Signed in, no stats',
  signed_out: 'Signed out',
};

function Popup({ popup }: { popup: ExtAnalytics['popup'] }) {
  if (popup.opened === 0) return <Empty>No one opened the popup in this period.</Empty>;
  const clicks = new Map(popup.clicks.map((row) => [row.label, row.events]));
  return (
    <div className="grid gap-6 px-4 pb-4 md:grid-cols-3">
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between">
          <dt>Opened</dt>
          <dd className="tabular-nums">
            {n(popup.opened)} by {n(popup.opened_users)} people
          </dd>
        </div>
        <div className="flex justify-between">
          <dt>Pressed anything</dt>
          <dd className="tabular-nums">
            {n(popup.clickers)} people ({pct(popup.clickers, popup.opened_users)})
          </dd>
        </div>
        <div className="flex justify-between">
          <dt>Stats shown in (median)</dt>
          <dd className="tabular-nums">
            {popup.median_load_ms === null ? '–' : `${n(popup.median_load_ms)} ms`}
          </dd>
        </div>
        <p className="pt-2 font-medium">What people saw</p>
        {popup.loads.map((row) => (
          <div key={row.label} className="flex justify-between">
            <dt>{LOAD_STATES[row.label] ?? row.label}</dt>
            <dd className="tabular-nums">{n(row.events)}</dd>
          </div>
        ))}
      </dl>
      <div className="md:col-span-2">
        <BarList
          unit="times each button was pressed"
          rows={POPUP_TARGETS.map(([target, label]) => {
            const count = clicks.get(target) ?? 0;
            return {
              label,
              value: count,
              text: <Share count={n(count)} share={`${pct(count, popup.opened)} of opens`} />,
            };
          })}
        />
      </div>
    </div>
  );
}

const REVIEW_ANSWERS: [string, string][] = [
  ['review', 'Rate Rolesetu (went to the store)'],
  ['feedback', 'Could be better'],
  ['later', 'Not now (×)'],
  ['never', "Don't ask again"],
];

function Reviews({ reviews }: { reviews: ExtAnalytics['reviews'] }) {
  if (reviews.asked === 0) return <Empty>No one was asked for a review in this period.</Empty>;
  const answers = new Map(reviews.answers.map((row) => [row.label, row.events]));
  const answered = reviews.answers.reduce((sum, row) => sum + row.events, 0);
  const rows: [string, number][] = [
    ...REVIEW_ANSWERS.map(([key, label]): [string, number] => [label, answers.get(key) ?? 0]),
    ['Closed the panel without choosing', Math.max(0, reviews.asked - answered)],
  ];
  return (
    <div className="px-4 pb-4 text-sm">
      <p className="mb-3">
        Shown <b className="tabular-nums">{n(reviews.asked)}</b> times to{' '}
        <b className="tabular-nums">{n(reviews.asked_users)}</b> people.
      </p>
      <BarList
        unit="answers"
        max={reviews.asked}
        rows={rows.map(([label, count], index) => ({
          label,
          value: count,
          lead: index === 0,
          text: <Share count={n(count)} share={pct(count, reviews.asked)} />,
        }))}
      />
    </div>
  );
}

function Sites({ rows }: { rows: ExtAnalytics['sites'] }) {
  if (rows.length === 0) return <Empty>No sites in this period.</Empty>;
  return (
    <TopFive>
      <table className="stack stack-3 w-full text-sm">
        <thead className="border-line border-y">
          <tr>
            <th className={th}>Site</th>
            <th className={th}>People</th>
            <th className={th}>Offered</th>
            <th className={th}>Filled</th>
            <th className={th}>Failed</th>
            <th className={th}>Fill rate</th>
            <th className={th}>Answers reused</th>
            <th className={th}>AI answers</th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {rows.map((row) => (
            <tr key={row.host}>
              <td data-lead data-label="Site" className={`${td} font-medium`}>
                {row.host}
              </td>
              <td data-label="People" className={`${td} tabular-nums`}>
                {n(row.users)}
              </td>
              <td data-label="Offered" className={`${td} tabular-nums`}>
                {n(row.offered)}
              </td>
              <td data-label="Filled" className={`${td} tabular-nums`}>
                {n(row.filled)}
              </td>
              <td
                data-label="Failed"
                className={`${td} tabular-nums ${row.failed > 0 ? 'text-bad' : ''}`}
              >
                {n(row.failed)}
              </td>
              <td data-label="Fill rate" className={`${td} tabular-nums`}>
                {row.offered > 0 ? `${row.fill_rate_pct}%` : '–'}
              </td>
              <td data-label="Answers reused" className={`${td} tabular-nums`}>
                {n(row.suggestions_used)}
              </td>
              <td data-label="AI answers" className={`${td} tabular-nums`}>
                {n(row.ai_answers)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TopFive>
  );
}

function Features({ rows }: { rows: ExtAnalytics['features'] }) {
  if (rows.length === 0) return <Empty>No events in this period.</Empty>;
  return (
    <div className="px-4 pb-5">
      <BarList
        unit="times each thing happened"
        rows={rows.map((row, index) => ({
          label: EVENT_NAMES[row.name] ?? row.name,
          value: row.events,
          lead: index === 0,
          text: <Share count={n(row.events)} share={`${n(row.users)} people`} />,
        }))}
      />
    </div>
  );
}

function Versions({ rows }: { rows: ExtAnalytics['versions'] }) {
  if (rows.length === 0)
    return <Empty>No version reported yet (older versions do not send one).</Empty>;
  return (
    <ul className="space-y-1 px-4 pb-4 text-sm">
      {rows.map((row) => (
        <li key={row.version} className="flex justify-between">
          <span className="font-mono">{row.version}</span>
          <span className="tabular-nums">{n(row.users)} people</span>
        </li>
      ))}
    </ul>
  );
}

function Errors({ rows }: { rows: ExtAnalytics['errors'] }) {
  if (rows.length === 0) return <Empty>No extension errors in this period.</Empty>;
  return (
    <TopFive>
      <table className="stack w-full text-sm">
        <thead className="border-line border-y">
          <tr>
            <th className={th}>Where</th>
            <th className={th}>Version</th>
            <th className={th}>Times</th>
            <th className={th}>People</th>
            <th className={th}>Last seen</th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {rows.map((row) => (
            <tr key={`${row.where}-${row.version ?? ''}`}>
              <td data-lead data-label="Where" className={td}>
                {row.where}
              </td>
              <td data-label="Version" className={`${td} font-mono`}>
                {row.version ?? '–'}
              </td>
              <td data-label="Times" className={`${td} tabular-nums`}>
                {n(row.events)}
              </td>
              <td data-label="People" className={`${td} tabular-nums`}>
                {n(row.users)}
              </td>
              <td data-label="Last seen" className={td}>
                {formatDateTime(row.last_seen)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TopFive>
  );
}

function ExtensionUsage() {
  const [hoursParam, setHours] = useUrlFilter('hours');
  const hours = PRESETS.find((preset) => String(preset.hours) === hoursParam)?.hours ?? 168;
  const stats = useQuery({
    queryKey: ['admin', 'ext-analytics', hours],
    queryFn: () => api<ExtAnalytics>('/admin/ext-analytics', { params: { hours: String(hours) } }),
  });
  const data = stats.data;

  return (
    <>
      <PageHeader
        title="Extension usage"
        subtitle="Who uses the extension, how far they get, what AI costs, and where it breaks. Counts only: never page content or what users type."
      >
        <div className={pillRow} role="group" aria-label="Period">
          {PRESETS.map((preset) => (
            <button
              key={preset.hours}
              type="button"
              aria-pressed={hours === preset.hours}
              onClick={() => setHours(String(preset.hours))}
              className={pill(hours === preset.hours)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </PageHeader>

      {stats.isPending ? (
        <Card>
          <Loading rows={8} />
        </Card>
      ) : stats.isError || !data ? (
        <Card>
          <ErrorNote message={errorMessage(stats.error)} onRetry={() => void stats.refetch()} />
        </Card>
      ) : (
        <div className="space-y-6">
          <MetricRow>
            <Metric
              label="Active today"
              value={data.overview.active_1d}
              note="Used the extension in the last 24 h"
            />
            <Metric
              label="Active this week"
              value={data.overview.active_7d}
              note={`${n(data.overview.active_30d)} in the last 30 days`}
            />
            <Metric
              label="Installs"
              value={data.overview.installs}
              note={`${n(data.overview.connects)} connected an account in this period`}
            />
            <Metric
              label="Errors"
              value={data.overview.errors}
              note={`${n(data.overview.updates)} updates · ${n(data.overview.events)} events in all`}
            />
          </MetricRow>

          <Section
            title="From form to reused answer"
            note="People who reached each step in this period, and what share of those who found a form."
          >
            <Funnel steps={data.funnel} />
          </Section>

          <Section title="Day by day" note="Active users and what they did each day.">
            <Daily rows={data.daily} />
          </Section>

          <Section
            title="AI answers"
            note="Write and Improve with AI: how often it is asked, how it ends, and who pays for it."
          >
            <Ai ai={data.ai} />
          </Section>

          <Section
            title="Toolbar popup"
            note="What people see when they open it, and which buttons they press. A faded row was never pressed."
          >
            <Popup popup={data.popup} />
          </Section>

          <Section
            title="Store review ask"
            note="The rating card in the job panel: how often it showed and what people chose."
          >
            <Reviews reviews={data.reviews} />
          </Section>

          <Section
            title="Sites"
            note="Where people use the extension. A high failed count is the next site to fix."
          >
            <Sites rows={data.sites} />
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section
              title="Every feature"
              note="How often each thing happened, and by how many people."
            >
              <Features rows={data.features} />
            </Section>
            <div className="space-y-6">
              <Section title="Versions" note="Which version people used last in this period.">
                <Versions rows={data.versions} />
              </Section>
              <Section
                title="Errors"
                note="Failures in the extension's own code, by where and version."
              >
                <Errors rows={data.errors} />
              </Section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function ExtensionUsagePage() {
  return (
    <Suspense>
      <ExtensionUsage />
    </Suspense>
  );
}
