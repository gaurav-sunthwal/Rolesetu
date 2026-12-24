'use client';

import { useQuery } from '@tanstack/react-query';

import { BarList } from '@/components/charts';
import { Badge, Card, Empty, ErrorNote, Loading, PageHeader, td, th } from '@/components/ui';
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

function Tile({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <Card className="p-4">
      <p className="text-ink-3 text-xs">{label}</p>
      <p className="text-ink mt-1 text-2xl font-medium tabular-nums">{n(value)}</p>
      {note && <p className="text-ink-3 mt-0.5 text-xs">{note}</p>}
    </Card>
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
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Tile label={`Sent (last ${report.days_covered} days)`} value={totals.sent} />
        <Tile label="Opened" value={totals.opened} note={share(totals.opened, totals.sent)} />
        <Tile
          label="Clicked a link"
          value={totals.clicked}
          note={share(totals.clicked, totals.sent)}
        />
        <Tile label="Apply clicks" value={totals.apply_clicks} />
        <Tile
          label="Match / all-jobs clicks"
          value={totals.match_clicks + totals.all_jobs_clicks}
          note={`${n(totals.match_clicks)} match · ${n(totals.all_jobs_clicks)} all jobs`}
        />
        <Tile label="Unsubscribed" value={opt_outs.length} />
      </div>

      <Card>
        <h2 className="border-line border-b px-4 py-3 font-semibold">
          Unsubscribe reasons ({opt_outs.length})
        </h2>
        {opt_outs.length === 0 ? (
          <Empty>Nobody has unsubscribed.</Empty>
        ) : (
          <>
            <div className="p-4">
              <BarList rows={reasons} unit="people" />
            </div>
            <table className="w-full text-sm">
              <thead className="border-line border-y">
                <tr>
                  <th className={th}>Person</th>
                  <th className={th}>Reason</th>
                  <th className={th}>Note</th>
                  <th className={th}>When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {opt_outs.map((row) => (
                  <tr key={row.user_id}>
                    <td className={td}>
                      <p className="font-semibold">{row.name ?? row.email}</p>
                      {row.name && <p className="text-ink-3 text-xs">{row.email}</p>}
                    </td>
                    <td className={td}>
                      {row.reason ? REASONS[row.reason] : <span className="text-ink-3">–</span>}
                    </td>
                    <td className={`${td} text-ink-2`}>{row.note ?? '–'}</td>
                    <td className={`${td} text-ink-3 whitespace-nowrap`}>
                      {formatDateTime(row.at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>

      <Card>
        <h2 className="border-line border-b px-4 py-3 font-semibold">By person</h2>
        {people.length === 0 ? (
          <Empty>No job email has been sent yet. The first goes out at 8:30 am IST.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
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
              <tbody className="divide-y divide-zinc-100 tabular-nums">
                {people.map((row) => (
                  <tr key={row.user_id}>
                    <td className={td}>
                      <p className="font-semibold">
                        {row.name ?? row.email}{' '}
                        {row.unsubscribed && <Badge tone="red">Unsubscribed</Badge>}
                      </p>
                      {row.name && <p className="text-ink-3 text-xs">{row.email}</p>}
                    </td>
                    <td className={td}>{n(row.sent)}</td>
                    <td className={td}>{n(row.opened)}</td>
                    <td className={td}>{n(row.clicked)}</td>
                    <td className={td}>{n(row.apply_clicks)}</td>
                    <td className={td}>{n(row.match_clicks)}</td>
                    <td className={td}>{n(row.all_jobs_clicks)}</td>
                    <td className={`${td} text-ink-3 whitespace-nowrap`}>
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
          <h2 className="border-line border-b px-4 py-3 font-semibold">By day</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-line border-b">
                <tr>
                  <th className={th}>Day</th>
                  <th className={th}>Sent</th>
                  <th className={th}>Opened</th>
                  <th className={th}>Clicked</th>
                  <th className={th}>Apply clicks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 tabular-nums">
                {days.map((row) => (
                  <tr key={row.day}>
                    <td className={`${td} font-semibold`}>{formatDate(row.day)}</td>
                    <td className={td}>{n(row.sent)}</td>
                    <td className={td}>
                      {n(row.opened)}{' '}
                      <span className="text-ink-3 text-xs">{share(row.opened, row.sent)}</span>
                    </td>
                    <td className={td}>
                      {n(row.clicked)}{' '}
                      <span className="text-ink-3 text-xs">{share(row.clicked, row.sent)}</span>
                    </td>
                    <td className={td}>{n(row.apply_clicks)}</td>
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
