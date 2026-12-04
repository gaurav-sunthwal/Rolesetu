'use client';

import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
  type TooltipValueType,
} from 'recharts';

import { formatDay } from '@/lib/format';

// Chart colours: the accent leads, everything else is a neutral step.
export const INK = {
  accent: '#2061f5',
  neutral: '#a3a3a3',
  track: '#f4f4f5',
  grid: '#efefef',
  label: '#8a8a8a',
  good: '#16a34a',
  bad: '#dc2626',
} as const;

const n = (value: number) => value.toLocaleString('en-IN');
const AXIS = { fontSize: 11, fill: INK.label, fontFamily: 'var(--font-geist-mono)' };

type Point = { day: string; value: number };

/**
 * The main chart: one count per day as a smooth line in the accent, with a soft
 * fill. Hover or tap any day to read it.
 */
export function TrendChart({
  points,
  unit,
  height = 300,
}: {
  points: Point[];
  unit: string;
  height?: number;
}) {
  const gradient = useId().replace(/:/g, '');
  return (
    <div style={{ height }} role="img" aria-label={`${unit} per day`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={INK.accent} stopOpacity={0.14} />
              <stop offset="100%" stopColor={INK.accent} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={INK.grid} />
          <XAxis
            dataKey="day"
            tickFormatter={(day: string) => formatDay(day)}
            tick={AXIS}
            tickLine={false}
            axisLine={false}
            minTickGap={32}
            tickMargin={8}
          />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
          <Tooltip
            cursor={{ stroke: '#d4d4d4' }}
            animationDuration={160}
            content={({
              active,
              payload,
              label,
            }: TooltipContentProps<TooltipValueType, string | number>) =>
              active && payload?.[0] ? (
                <div className="bg-card ring-line rounded-lg px-3 py-2 text-xs shadow-[0_8px_24px_rgb(0_0_0/0.08)] ring-1">
                  <p className="text-ink-3">{formatDay(String(label))}</p>
                  <p className="text-ink mt-0.5 text-sm font-medium tabular-nums">
                    {n(Number(payload[0].value))}{' '}
                    <span className="text-ink-2 font-sans">{unit}</span>
                  </p>
                </div>
              ) : null
            }
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={INK.accent}
            strokeWidth={2}
            fill={`url(#${gradient})`}
            activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2, fill: INK.accent }}
            animationDuration={500}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export type BarRow = { label: string; value: number; extra?: number; lead?: boolean };

/**
 * A ranked list with thin bars against one shared maximum. Bars are neutral; a
 * `lead` row takes the accent. With `extra`, a second part (such as failures)
 * is drawn after the first in the bad colour.
 */
export function BarList({
  rows,
  unit,
  extraLabel,
}: {
  rows: BarRow[];
  unit: string;
  extraLabel?: string;
}) {
  const max = Math.max(1, ...rows.map((row) => row.value + (row.extra ?? 0)));
  return (
    <ul className="space-y-4" aria-label={unit}>
      {rows.map((row) => {
        const width = (value: number) => `${(value / max) * 100}%`;
        return (
          <li key={row.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-ink-2 min-w-0 truncate">{row.label}</span>
              <span className="text-ink shrink-0 font-medium tabular-nums">
                {n(row.value)}
                {extraLabel && (row.extra ?? 0) > 0 && (
                  <span className="text-bad ml-2">
                    {n(row.extra ?? 0)} {extraLabel}
                  </span>
                )}
              </span>
            </div>
            <div
              className="bg-raised mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full"
              aria-hidden
            >
              <span
                className="h-full rounded-full"
                style={{
                  width: width(row.value),
                  backgroundColor: row.lead ? INK.accent : extraLabel ? INK.good : INK.neutral,
                }}
              />
              {(row.extra ?? 0) > 0 && (
                <span
                  className="h-full rounded-full"
                  style={{ width: width(row.extra ?? 0), backgroundColor: INK.bad }}
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export type Part = { label: string; value: number; color: string };

/** One bar split into the parts of a whole, each part named and counted below it. */
export function SplitBar({ parts }: { parts: Part[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const shown = parts.filter((part) => part.value > 0);
  return (
    <div>
      <div className="bg-raised flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {shown.map((part) => (
          <span
            key={part.label}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(part.value / total) * 100}%`, backgroundColor: part.color }}
          />
        ))}
      </div>
      <ul className="mt-3 space-y-2 text-sm">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center gap-2">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: part.color }}
            />
            <span className="text-ink-2 min-w-0 flex-1 truncate">{part.label}</span>
            <span className="text-ink font-medium tabular-nums">{n(part.value)}</span>
            <span className="text-ink-3 w-10 text-right text-xs tabular-nums">
              {total > 0 ? `${Math.round((part.value / total) * 100)}%` : '–'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
