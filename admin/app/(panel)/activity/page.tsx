'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Suspense, useState } from 'react';

import { ActivityChart } from '@/components/ActivityChart';
import { TopFive } from '@/components/TopFive';
import {
  Card,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  pill,
  pillRow,
  td,
  th,
  field,
  primaryButton,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDate, formatDay } from '@/lib/format';
import type { DailyActivity } from '@/lib/types';
import { useSetUrlFilters, useUrlFilter } from '@/lib/url-filter';

const PRESETS = [7, 14, 30, 90, 365] as const;
const MAX_DAYS = 366;

/** A UTC date as YYYY-MM-DD, the form the API and date inputs use. */
const iso = (day: Date) => day.toISOString().slice(0, 10);
const today = () => iso(new Date());
const daysBefore = (end: string, days: number) => {
  const day = new Date(`${end}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - (days - 1));
  return iso(day);
};
const span = (start: string, end: string) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;

function Activity() {
  const [startParam] = useUrlFilter('start');
  const [endParam] = useUrlFilter('end');
  const setFilters = useSetUrlFilters();
  const end = endParam ?? today();
  const start = startParam ?? daysBefore(end, 14);
  // Typed dates are applied together with the button, so a half-typed range is never sent.
  const [draft, setDraft] = useState({ start, end });
  const days = span(start, end);
  const rangeProblem =
    draft.end < draft.start
      ? 'The end date is before the start date.'
      : span(draft.start, draft.end) > MAX_DAYS
        ? `Pick at most ${MAX_DAYS} days at a time.`
        : null;

  const activity = useQuery({
    queryKey: ['admin', 'daily', start, end],
    queryFn: () => api<DailyActivity[]>('/admin/daily', { params: { start, end } }),
  });

  function choose(nextStart: string, nextEnd: string) {
    setDraft({ start: nextStart, end: nextEnd });
    // Both in one step: two separate changes would lose the first.
    setFilters({ start: nextStart, end: nextEnd });
  }

  const rows = activity.data ?? [];

  return (
    <>
      <PageHeader
        title="Activity"
        subtitle="Sign-ups, job checks and applications per day, for any dates you pick. Days are in UTC."
      />

      <div className={`${pillRow} mb-4`} role="group" aria-label="Quick ranges">
        {PRESETS.map((preset) => {
          const active = end === today() && days === preset;
          return (
            <button
              key={preset}
              onClick={() => choose(daysBefore(today(), preset), today())}
              aria-pressed={active}
              className={pill(active)}
            >
              Last {preset} days
            </button>
          );
        })}
      </div>

      <form
        className="mb-6 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!rangeProblem) choose(draft.start, draft.end);
        }}
      >
        <label className="text-ink-2 min-w-0 flex-1 text-sm font-medium sm:flex-none">
          From
          <input
            type="date"
            value={draft.start}
            max={today()}
            onChange={(event) => setDraft({ ...draft, start: event.target.value })}
            className={`mt-1 block w-full ${field}`}
            required
          />
        </label>
        <label className="text-ink-2 min-w-0 flex-1 text-sm font-medium sm:flex-none">
          To
          <input
            type="date"
            value={draft.end}
            max={today()}
            onChange={(event) => setDraft({ ...draft, end: event.target.value })}
            className={`mt-1 block w-full ${field}`}
            required
          />
        </label>
        {(draft.start !== start || draft.end !== end) && (
          <button
            disabled={rangeProblem !== null}
            className={`${primaryButton} animate-rise w-full sm:w-auto`}
          >
            Show these dates
          </button>
        )}
        {rangeProblem && (
          <p role="alert" className="text-bad w-full text-sm font-medium">
            {rangeProblem}
          </p>
        )}
      </form>

      {activity.isPending ? (
        <Card>
          <Loading rows={8} />
        </Card>
      ) : activity.isError ? (
        <Card>
          <ErrorNote message={errorMessage(activity.error)} onRetry={() => activity.refetch()} />
        </Card>
      ) : (
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="text-ink mb-4 text-[15px] font-medium">
              {formatDate(start)} to {formatDate(end)}{' '}
              <span className="text-ink-3 font-normal">
                ({days} {days === 1 ? 'day' : 'days'})
              </span>
            </h2>

            <ActivityChart days={rows} />
          </Card>

          <Card>
            <h2 className="text-ink px-4 pt-4 pb-3 text-[15px] font-medium">Day by day</h2>
            {rows.length === 0 ? (
              <Empty>No days in this range.</Empty>
            ) : (
              <TopFive>
                <table className="w-full text-sm">
                  <thead className="border-line border-y">
                    <tr>
                      <th className={th}>Day</th>
                      <th className={th}>Sign-ups</th>
                      <th className={th}>Job checks</th>
                      <th className={th}>Applications</th>
                    </tr>
                  </thead>
                  <tbody className="divide-line divide-y">
                    {[...rows].reverse().map((day) => (
                      <tr key={day.day}>
                        <th scope="row" className={`${td} text-left font-medium whitespace-nowrap`}>
                          <span className="sm:hidden">{formatDay(day.day)}</span>
                          <span className="hidden sm:inline">{formatDate(day.day)}</span>
                        </th>
                        <Count value={day.signups} href={`/users?joined_on=${day.day}`} />
                        <Count value={day.job_checks} href={`/job-checks?day=${day.day}`} />
                        <Count value={day.applications} href={`/applications?day=${day.day}`} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TopFive>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

/** A day's count; when there is anything to see, it opens that day's list. */
function Count({ value, href }: { value: number; href: string }) {
  return (
    <td className={`${td} tabular-nums`}>
      {value ? (
        <Link href={href} className="text-accent-ink font-medium hover:underline">
          {value}
        </Link>
      ) : (
        <span className="text-ink-3">0</span>
      )}
    </td>
  );
}

export default function ActivityPage() {
  return (
    <Suspense>
      <Activity />
    </Suspense>
  );
}
