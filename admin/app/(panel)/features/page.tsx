'use client';

import { useQuery } from '@tanstack/react-query';
import { Suspense, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { BarList, INK, SplitBar } from '@/components/charts';
import {
  Card,
  Empty,
  ErrorNote,
  PageHeader,
  Skeleton,
  StatsLoading,
  pill,
  pillRow,
} from '@/components/ui';
import { api, errorMessage, LIVE_REFRESH_MS } from '@/lib/api';
import { formatDay } from '@/lib/format';
import type { FeatureReport } from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const PERIODS = [7, 30, 90] as const;
const n = (value: number) => value.toLocaleString('en-IN');
const percent = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : '–';

const FAILED: Record<string, string> = {
  too_little_text: 'Too little text (scanned or photo PDF)',
  not_a_pdf: 'Not a readable PDF',
  too_large: 'File over 2 MB',
};

type Series = { key: keyof FeatureReport['daily'][number]; label: string; color: string };

const ATS_SERIES: Series[] = [
  { key: 'ats_signed_out', label: 'Signed out', color: '#d4d4d8' },
  { key: 'ats_signed_in', label: 'Signed in', color: INK.accent },
];
const JOB_SERIES: Series[] = [
  { key: 'job_scores', label: 'Scores shown', color: INK.accent },
  { key: 'job_applies', label: 'Apply clicks', color: '#10b981' },
  { key: 'job_shares', label: 'Shares', color: '#f59e0b' },
];

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <h2 className="text-ink text-[15px] font-medium">{title}</h2>
      {note && <p className="text-ink-3 mt-1 text-xs">{note}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function Stats({ items }: { items: { label: string; value: string; note: ReactNode }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {items.map((item) => (
        <Card key={item.label} className="p-4">
          <p className="text-ink-2 text-xs">{item.label}</p>
          <p className="text-ink mt-1 text-2xl font-medium tabular-nums">{item.value}</p>
          <p className="text-ink-3 mt-1 text-xs">{item.note}</p>
        </Card>
      ))}
    </div>
  );
}

function Daily({
  report,
  series,
  label,
}: {
  report: FeatureReport;
  series: Series[];
  label: string;
}) {
  return (
    <div className="h-56" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={report.daily} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid vertical={false} stroke={INK.grid} />
          <XAxis
            dataKey="day"
            tickFormatter={(day: string) => formatDay(day)}
            tick={{ fontSize: 11, fill: INK.label }}
            tickLine={false}
            axisLine={false}
            minTickGap={24}
          />
          <YAxis
            tick={{ fontSize: 11, fill: INK.label }}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
            width={40}
          />
          <Tooltip
            cursor={{ fill: INK.track }}
            labelFormatter={(day) => formatDay(String(day))}
            formatter={(value, name) => [
              n(Number(value)),
              series.find((s) => s.key === name)?.label ?? String(name),
            ]}
          />
          {series.map((s, index) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId="day"
              fill={s.color}
              radius={index === series.length - 1 ? [3, 3, 0, 0] : 0}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <p className="mt-2 flex flex-wrap gap-4 text-xs text-zinc-500">
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
            {s.label}
          </span>
        ))}
      </p>
    </div>
  );
}

function AtsChecker({ report }: { report: FeatureReport }) {
  const ats = report.ats;
  const people = ats.signed_out_people + ats.signed_in_people;
  return (
    <div className="space-y-4">
      <h2 className="text-ink pt-2 text-lg font-medium">ATS checker</h2>
      <Stats
        items={[
          {
            label: 'Checks',
            value: n(ats.checks),
            note: `${n(ats.signed_out_checks)} signed out · ${n(ats.signed_in_checks)} signed in`,
          },
          {
            label: 'People who checked',
            value: n(people),
            note: `${n(ats.signed_out_people)} signed out · ${n(ats.signed_in_people)} signed in`,
          },
          {
            label: 'Signed up from the ATS report',
            value: n(ats.signups),
            note: `${percent(ats.signups, ats.signed_out_people)} of signed-out checkers · ${n(ats.signup_clicks)} clicked sign up`,
          },
          {
            label: 'Hit the daily limit',
            value: n(ats.limit_hits_signed_out + ats.limit_hits_free + ats.limit_hits_pro),
            note: `${n(ats.limit_hits_signed_out)} signed out · ${n(ats.limit_hits_free)} Free · ${n(ats.limit_hits_pro)} Pro`,
          },
        ]}
      />

      <Section title="Checks per day">
        {ats.checks === 0 ? (
          <Empty>No ATS checks in this period.</Empty>
        ) : (
          <Daily report={report} series={ATS_SERIES} label="ATS checks per day" />
        )}
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          title="How often one person checks"
          note={`Most by one person: ${n(ats.most_by_one_person)}. Signed out, people are told apart by a hash of their address, so a shared Wi-Fi counts as one.`}
        >
          {people === 0 ? (
            <Empty>No one yet.</Empty>
          ) : (
            <BarList
              unit="people"
              rows={ats.repeat.map((bucket, index) => ({
                label: bucket.label,
                value: bucket.count,
                lead: index === 0,
              }))}
            />
          )}
        </Section>

        <Section
          title="What was checked"
          note={
            ats.average_score === null
              ? 'No scores yet.'
              : `Average ATS score: ${ats.average_score} / 100.`
          }
        >
          <SplitBar
            parts={[
              { label: 'Uploaded PDF', value: ats.from_pdf, color: INK.accent },
              { label: 'Pasted text', value: ats.from_text, color: '#f59e0b' },
            ]}
          />
          <div className="mt-6">
            <p className="text-ink-2 mb-3 text-xs">Checks that couldn&apos;t run</p>
            {ats.failed.length === 0 ? (
              <p className="text-ink-3 text-sm">None.</p>
            ) : (
              <BarList
                unit="failed checks"
                rows={ats.failed.map((row) => ({
                  label: FAILED[row.label] ?? row.label,
                  value: row.count,
                }))}
              />
            )}
          </div>
        </Section>
      </div>

      <Section
        title="“Fix all with AI” in the resume editor"
        note="Uses the assistant, so each one spends a credit."
      >
        <p className="text-ink text-sm">
          <span className="text-2xl font-medium tabular-nums">{n(ats.fix_all_uses)}</span> uses by{' '}
          {n(ats.fix_all_people)} {ats.fix_all_people === 1 ? 'person' : 'people'}
        </p>
      </Section>
    </div>
  );
}

function JobPages({ report }: { report: FeatureReport }) {
  const job = report.job_pages;
  return (
    <div className="space-y-4">
      <h2 className="text-ink pt-4 text-lg font-medium">Job pages</h2>
      <Stats
        items={[
          {
            label: 'Landed on a job page',
            value: n(job.landed),
            note: `${n(job.landed_from_search)} from search (${percent(job.landed_from_search, job.landed)})`,
          },
          {
            label: 'Clicked “Sign in to see my score”',
            value: n(job.signin_clicks),
            note: `${percent(job.signin_clicks, job.landed)} of visitors who landed`,
          },
          {
            label: 'Signed up from a job page',
            value: n(job.signups),
            note: `${percent(job.signups, job.signin_clicks)} of sign-in clicks`,
          },
          {
            label: 'Scores shown',
            value: n(job.scores_shown),
            note: `To ${n(job.scored_people)} signed-in ${job.scored_people === 1 ? 'person' : 'people'}`,
          },
        ]}
      />
      <Section
        title="Scores, Apply and Share per day"
        note={`${n(job.applies)} Apply clicks · ${n(job.shares)} shares in this period.`}
      >
        {job.scores_shown + job.applies + job.shares === 0 ? (
          <Empty>Nothing on job pages yet in this period.</Empty>
        ) : (
          <Daily report={report} series={JOB_SERIES} label="Job page actions per day" />
        )}
      </Section>
    </div>
  );
}

function Features() {
  const [daysParam, setDays] = useUrlFilter('days');
  const days = PERIODS.find((p) => String(p) === daysParam) ?? 30;
  const report = useQuery({
    queryKey: ['admin', 'features', days],
    queryFn: () => api<FeatureReport>('/admin/features', { params: { days: String(days) } }),
    refetchInterval: LIVE_REFRESH_MS,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Features"
        subtitle="How the ATS checker and the job pages are used, how often people come back to them, and the sign-ups they bring. Counted from 9 December 2026."
      />
      <div className={pillRow} role="group" aria-label="Period">
        {PERIODS.map((period) => (
          <button
            key={period}
            onClick={() => setDays(period === 30 ? null : String(period))}
            aria-pressed={days === period}
            className={pill(days === period)}
          >
            Last {period} days
          </button>
        ))}
      </div>
      {report.isPending ? (
        <>
          <StatsLoading count={4} />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </>
      ) : report.isError || !report.data ? (
        <Card>
          <ErrorNote message={errorMessage(report.error)} onRetry={() => void report.refetch()} />
        </Card>
      ) : (
        <>
          <AtsChecker report={report.data} />
          <JobPages report={report.data} />
        </>
      )}
    </div>
  );
}

export default function FeaturesPage() {
  return (
    <Suspense>
      <Features />
    </Suspense>
  );
}
