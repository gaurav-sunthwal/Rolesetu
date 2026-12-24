'use client';

import Link from 'next/link';
import { useState } from 'react';

import { DayBars } from '@/components/charts';
import { CountUp } from '@/components/CountUp';
import { Empty, button } from '@/components/ui';
import { formatDay } from '@/lib/format';
import { useUrlFilter } from '@/lib/url-filter';

type Day = { day: string; signups: number; job_checks: number; applications?: number };

// `list` is the page that shows one day of that series.
const SERIES = [
  { key: 'signups', label: 'Sign-ups', list: (day: string) => `/users?joined_on=${day}` },
  { key: 'job_checks', label: 'Job checks', list: (day: string) => `/job-checks?day=${day}` },
  { key: 'applications', label: 'Applications', list: (day: string) => `/applications?day=${day}` },
] as const;

/**
 * One count at a time, a bar per day, since the three run at very different sizes.
 * The totals switch between them. The line above the bars reads out the picked
 * day (the newest to begin with) and opens that day's list; its arrows step a day
 * at a time, for a thumb or a keyboard.
 */
export function ActivityChart({ days }: { days: Day[] }) {
  const series = SERIES.filter((item) => days.some((day) => day[item.key] !== undefined));
  const [key, setKey] = useUrlFilter('show');
  const [pickedDay, setPickedDay] = useState<string | null>(null);

  const shown = series.find((item) => item.key === key) ?? series[0];
  if (!shown) return <Empty>Nothing recorded on these days.</Empty>;

  const found = days.findIndex((day) => day.day === pickedDay);
  const at = found === -1 ? days.length - 1 : found;
  const picked = days[at];
  const value = picked?.[shown.key] ?? 0;
  const step = (by: number) => setPickedDay(days[at + by]?.day ?? null);

  return (
    <div>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="What to show">
        {series.map((item) => {
          const active = item.key === shown.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => setKey(item.key)}
              className={`rounded-xl px-3 py-2.5 text-left transition-colors duration-150 ${active ? 'bg-raised' : 'hover:bg-raised'}`}
            >
              <span
                className={`block truncate text-xs ${active ? 'text-accent-ink font-medium' : 'text-ink-3'}`}
              >
                {item.label}
              </span>
              <span
                className={`mt-1 block text-xl leading-none font-medium tabular-nums ${active ? 'text-ink' : 'text-ink-2'}`}
              >
                <CountUp value={days.reduce((sum, day) => sum + (day[item.key] ?? 0), 0)} />
              </span>
            </button>
          );
        })}
      </div>

      {picked && (
        <div className="mt-4 mb-2 flex items-center gap-2 text-sm">
          <button
            type="button"
            aria-label="Day before"
            disabled={at === 0}
            onClick={() => step(-1)}
            className={`${button} w-10 px-0! sm:w-9`}
          >
            ‹
          </button>
          <p className="min-w-0 flex-1 text-center" aria-live="polite">
            <span className="text-ink-3">{formatDay(picked.day)}</span>{' '}
            <span className="font-medium tabular-nums">
              {value.toLocaleString('en-IN')} {shown.label.toLowerCase()}
            </span>
            {value > 0 && (
              <Link
                href={shown.list(picked.day)}
                className="text-accent-ink ml-2 inline-block font-medium hover:underline"
              >
                See list
              </Link>
            )}
          </p>
          <button
            type="button"
            aria-label="Day after"
            disabled={at === days.length - 1}
            onClick={() => step(1)}
            className={`${button} w-10 px-0! sm:w-9`}
          >
            ›
          </button>
        </div>
      )}

      <DayBars
        points={days.map((day) => ({ day: day.day, value: day[shown.key] ?? 0 }))}
        unit={shown.label}
        picked={picked?.day}
        onPick={setPickedDay}
      />
    </div>
  );
}
