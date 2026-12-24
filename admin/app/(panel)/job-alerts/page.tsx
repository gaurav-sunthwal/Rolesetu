'use client';

import { useQuery } from '@tanstack/react-query';

import { BarList } from '@/components/charts';
import {
  Badge,
  Card,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  td,
  th,
  Metric,
  MetricRow,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import type { JobAlertReport } from '@/lib/types';

const n = (value: number) => value.toLocaleString('en-IN');
const share = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : '–';

// The options on rolesetu.tech/unsubscribe/jobs.
const REASONS: Record<string, string> = {
  too_many: 'Don’t want an email every day',
  not_relevant: 'The jobs didn’t fit',
  low_scores: 'Match scores too low',
  found_job: 'Found a job',
  other: 'Something else',
};

/** The daily job email: who opens it, what they click, and who stopped it and why. */
export default function JobAlertsPage() {
  const report = useQuery({
    queryKey: ['admin', 'job-alerts'],
    queryFn: () => api<JobAlertReport>('/admin/job-alerts'),
  });

  return (
    <>
      <PageHeader
        title="Daily job email"
        subtitle="Sent at 8:30 am IST to the most active users. Opens are a lower bound: many mail apps block the tracking image, so a click also counts as an open."
      />
      {report.isPending ? (
        <Card>
          <Loading />
        </Card>
      ) : report.isError ? (
        <Card>
          <ErrorNote message={errorMessage(report.error)} onRetry={() => report.refetch()} />
        </Card>
      ) : (
        <Body report={report.data} />
      )}
    </>
  );
}

function Body({ report }: { report: JobAlertReport }) {
  const { totals, people, days, opt_outs } = report;
  const reasons = Object.entries(
    opt_outs.reduce<Record<string, number>>((counts, row) => {
      const key = row.reason ?? 'none';
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {}),
  )
    .map(([reason, value]) => ({ label: REASONS[reason] ?? 'Didn’t say', value }))
    .sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-6">
      <MetricRow columns={6}>
        <Metric label={`Sent (last ${report.days_covered} days)`} value={totals.sent} />
        <Metric label="Opened" value={totals.opened} note={share(totals.opened, totals.sent)} />
        <Metric
          label="Clicked a link"
          value={totals.clicked}
          note={share(totals.clicked, totals.sent)}
        />
        <Metric label="Apply clicks" value={totals.apply_clicks} />
        <Metric
          label="Match / all-jobs clicks"
          value={totals.match_clicks + totals.all_jobs_clicks}
          note={`${n(totals.match_clicks)} match · ${n(totals.all_jobs_clicks)} all jobs`}
        />
        <Metric label="Unsubscribed" value={opt_outs.length} />
      </MetricRow>

      <Card>
        <h2 className="border-line text-ink border-b px-4 py-3 text-[15px] font-medium">
          Unsubscribe reasons ({opt_outs.length})
        </h2>
        {opt_outs.length === 0 ? (
          <Empty>Nobody has unsubscribed.</Empty>
        ) : (
          <>
            <div className="p-4">
              <BarList rows={reasons} unit="people" />
            </div>
            <div className="overflow-x-auto">
              <table className="stack w-full text-sm">
                <thead className="border-line border-y">
                  <tr>
                    <th className={th}>Person</th>
                    <th className={th}>Reason</th>
                    <th className={th}>Note</th>
                    <th className={th}>When</th>
                  </tr>
                </thead>
                <tbody className="divide-line divide-y">
                  {opt_outs.map((row) => (
                    <tr key={row.user_id}>
                      <td data-lead data-label="Person" className={td}>
                        <p className="font-medium">{row.name ?? row.email}</p>
                        {row.name && <p className="text-ink-3 text-xs">{row.email}</p>}
                      </td>
                      <td data-label="Reason" className={td}>
                        {row.reason ? REASONS[row.reason] : <span className="text-ink-3">–</span>}
                      </td>
                      <td data-wide data-label="Note" className={`${td} text-ink-2`}>
                        {row.note ?? '–'}
                      </td>
                      <td data-label="When" className={`${td} text-ink-3 whitespace-nowrap`}>
                        {formatDateTime(row.at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Card>
        <h2 className="border-line text-ink border-b px-4 py-3 text-[15px] font-medium">
          By person
        </h2>
        {people.length === 0 ? (
          <Empty>No job email has been sent yet. The first goes out at 8:30 am IST.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="stack stack-3 w-full text-sm">
              <thead className="border-line border-b">
                <tr>
                  <th className={th}>Person</th>
                  <th className={th}>Sent</th>
                  <th className={th}>Opened</th>
                  <th className={th}>Clicked</th>
                  <th className={th}>Apply</th>
                  <th className={th}>Match</th>
                  <th className={th}>All jobs</th>
                  <th className={th}>Last sent</th>
                </tr>
              </thead>
              <tbody className="divide-line divide-y tabular-nums">
                {people.map((row) => (
                  <tr key={row.user_id}>
                    <td data-lead data-label="Person" className={td}>
                      <p className="font-medium">
                        {row.name ?? row.email}{' '}
                        {row.unsubscribed && <Badge tone="red">Unsubscribed</Badge>}
                      </p>
                      {row.name && <p className="text-ink-3 text-xs">{row.email}</p>}
                    </td>
                    <td data-label="Sent" className={td}>
                      {n(row.sent)}
                    </td>
                    <td data-label="Opened" className={td}>
                      {n(row.opened)}
                    </td>
                    <td data-label="Clicked" className={td}>
                      {n(row.clicked)}
                    </td>
                    <td data-label="Apply" className={td}>
                      {n(row.apply_clicks)}
                    </td>
                    <td data-label="Match" className={td}>
                      {n(row.match_clicks)}
                    </td>
                    <td data-label="All jobs" className={td}>
                      {n(row.all_jobs_clicks)}
                    </td>
                    <td data-label="Last sent" className={`${td} text-ink-3 whitespace-nowrap`}>
                      {formatDateTime(row.last_sent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {days.length > 0 && (
        <Card>
          <h2 className="border-line text-ink border-b px-4 py-3 text-[15px] font-medium">
            By day
          </h2>
          <div className="overflow-x-auto">
            <table className="stack stack-3 w-full text-sm">
              <thead className="border-line border-b">
                <tr>
                  <th className={th}>Day</th>
                  <th className={th}>Sent</th>
                  <th className={th}>Opened</th>
                  <th className={th}>Clicked</th>
                  <th className={th}>Apply clicks</th>
                </tr>
              </thead>
              <tbody className="divide-line divide-y tabular-nums">
                {days.map((row) => (
                  <tr key={row.day}>
                    <td data-label="Day" className={`${td} font-medium`}>
                      {formatDate(row.day)}
                    </td>
                    <td data-lead data-label="Sent" className={td}>
                      {n(row.sent)}
                    </td>
                    <td data-label="Opened" className={td}>
                      {n(row.opened)}{' '}
                      <span className="text-ink-3 text-xs">{share(row.opened, row.sent)}</span>
                    </td>
                    <td data-label="Clicked" className={td}>
                      {n(row.clicked)}{' '}
                      <span className="text-ink-3 text-xs">{share(row.clicked, row.sent)}</span>
                    </td>
                    <td data-label="Apply clicks" className={td}>
                      {n(row.apply_clicks)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
