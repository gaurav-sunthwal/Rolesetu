'use client';

import { useId, type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
  type TooltipValueType,
} from 'recharts';

import { TopFive } from '@/components/TopFive';
import { formatDay } from '@/lib/format';

// Chart colours: the accent leads, everything else is a neutral step.
export const INK = {
  accent: '#2061f5',
  neutral: '#a3a3a3',
  track: '#f4f4f5',
  grid: '#efefef',
  label: '#737373',
  good: '#16a34a',
  bad: '#dc2626',
} as const;

/**
 * For the few charts that must tell groups apart. In this order the hues stay
 * distinct for colour-blind readers; grey is for "unknown" or "the rest".
 */
export const SERIES = [INK.accent, '#e8760c', '#0d9488', '#c4c4c8'] as const;

const n = (value: number) => value.toLocaleString('en-IN');
const short = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

const X_AXIS = {
  dataKey: 'day',
  tickFormatter: (day: string) => formatDay(day),
  tick: { fontSize: 11, fill: INK.label },
  tickLine: false,
  axisLine: false,
  minTickGap: 28,
  tickMargin: 8,
} as const;
const Y_AXIS = {
  tickFormatter: (value: number) => short.format(value),
  tick: { fontSize: 11, fill: INK.label },
  tickLine: false,
  axisLine: false,
  allowDecimals: false,
  width: 36,
} as const;
const CHART_MARGIN = { top: 8, right: 12, bottom: 0, left: -4 } as const;

/** The box that names a day and its numbers while a chart is hovered or touched. */
function ChartTip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-card ring-line rounded-lg px-3 py-2 text-xs shadow-[0_8px_24px_rgb(0_0_0/0.08)] ring-1">
      <p className="text-ink-3">{title}</p>
      {children}
    </div>
  );
}

export type Point = { day: string; value: number };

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
        <AreaChart data={points} margin={CHART_MARGIN}>
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={INK.accent} stopOpacity={0.14} />
              <stop offset="100%" stopColor={INK.accent} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={INK.grid} />
          <XAxis {...X_AXIS} />
          <YAxis {...Y_AXIS} />
          <Tooltip
            cursor={{ stroke: '#d4d4d4' }}
            animationDuration={160}
            content={({
              active,
              payload,
              label,
            }: TooltipContentProps<TooltipValueType, string | number>) =>
              active && payload?.[0] ? (
                <ChartTip title={formatDay(String(label))}>
                  <p className="text-ink mt-0.5 text-sm font-medium tabular-nums">
                    {n(Number(payload[0].value))} <span className="text-ink-2">{unit}</span>
                  </p>
                </ChartTip>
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
            animationDuration={600}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * One bar per day with one day picked out in full colour. Moving over the chart
 * or tapping anywhere in a day's column picks that day.
 */
export function DayBars({
  points,
  unit,
  picked,
  onPick,
}: {
  points: Point[];
  unit: string;
  picked: string | undefined;
  onPick: (day: string) => void;
}) {
  const pick = ({ activeLabel }: { activeLabel?: string | number }) => {
    if (activeLabel != null) onPick(String(activeLabel));
  };
  return (
    <div className="h-52 sm:h-64" role="img" aria-label={`${unit} per day`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={points}
          margin={CHART_MARGIN}
          barCategoryGap={points.length > 60 ? 0 : '18%'}
          onMouseMove={pick}
          onClick={pick}
        >
          <CartesianGrid vertical={false} stroke={INK.grid} />
          <XAxis {...X_AXIS} />
          <YAxis {...Y_AXIS} />
          <Tooltip cursor={{ fill: INK.track }} content={() => null} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={500}>
            {points.map((point) => (
              <Cell
                key={point.day}
                fill={INK.accent}
                fillOpacity={point.day === picked ? 1 : 0.32}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * A chart small enough to sit in a tile: one bar per day, the newest in full
 * colour. With a mouse, the day under the pointer is picked instead; a tap is
 * left to the link around it.
 */
export function MiniBars({
  points,
  picked,
  onPick,
  className = '',
}: {
  points: Point[];
  picked: string | null;
  onPick: (day: string | null) => void;
  className?: string;
}) {
  const max = Math.max(1, ...points.map((point) => point.value));
  const lit = points.some((point) => point.day === picked) ? picked : points.at(-1)?.day;
  return (
    <span
      aria-hidden
      className={`animate-grow-up flex origin-bottom items-end gap-px sm:gap-0.5 ${className}`}
      onPointerLeave={() => onPick(null)}
    >
      {points.map((point) => (
        <span
          key={point.day}
          className="flex h-full min-w-0 flex-1 items-end"
          onPointerEnter={(event) => {
            if (event.pointerType === 'mouse') onPick(point.day);
          }}
        >
          <span
            className={`w-full rounded-t-[2px] transition-opacity duration-150 ${point.value ? 'bg-accent' : 'bg-ink/30'} ${point.day === lit ? '' : 'opacity-30'}`}
            style={{ height: `max(2px, ${(point.value / max) * 100}%)` }}
          />
        </span>
      ))}
    </span>
  );
}

type Group<K extends string> = { key: K; label: string; color: string };

function Swatch({ color }: { color: string }) {
  return (
    <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
  );
}

/**
 * One bar per day, stacked by group, with every group's number on hover or touch.
 * With `onPick`, tapping a day picks it and the other days fade back.
 */
export function StackedDays<K extends string>({
  days,
  groups,
  label,
  picked,
  onPick,
}: {
  days: ({ day: string } & Record<K, number>)[];
  groups: readonly Group<K>[];
  label: string;
  picked?: string | null;
  onPick?: (day: string) => void;
}) {
  return (
    <div>
      <div className="h-60 sm:h-72" role="img" aria-label={label}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={days}
            margin={CHART_MARGIN}
            barCategoryGap={days.length > 60 ? '8%' : '18%'}
            // A tap sends move and click together; a delayed move would pick the previous day.
            throttledEvents={[]}
            onClick={({ activeLabel }) => {
              if (activeLabel != null) onPick?.(String(activeLabel));
            }}
            className={onPick ? 'cursor-pointer' : undefined}
          >
            <CartesianGrid vertical={false} stroke={INK.grid} />
            <XAxis {...X_AXIS} />
            <YAxis {...Y_AXIS} />
            <Tooltip
              cursor={{ fill: INK.track }}
              animationDuration={160}
              content={({ active, payload, label: day }) =>
                active && payload?.length ? (
                  <ChartTip title={formatDay(String(day))}>
                    {groups.map((group) => (
                      <p key={group.key} className="mt-1 flex items-center gap-2">
                        <Swatch color={group.color} />
                        <span className="text-ink-2 mr-3 flex-1">{group.label}</span>
                        <span className="font-medium tabular-nums">
                          {n(
                            Number(payload.find((item) => item.dataKey === group.key)?.value ?? 0),
                          )}
                        </span>
                      </p>
                    ))}
                  </ChartTip>
                ) : null
              }
            />
            {groups.map((group, index) => (
              <Bar
                key={group.key}
                dataKey={group.key}
                stackId="day"
                fill={group.color}
                stroke="var(--color-card)"
                strokeWidth={1}
                maxBarSize={36}
                radius={index === groups.length - 1 ? [4, 4, 0, 0] : 0}
                animationDuration={500}
              >
                {days.map((row) => (
                  <Cell key={row.day} fillOpacity={picked && row.day !== picked ? 0.3 : 1} />
                ))}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-ink-2 mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {groups.map((group) => (
          <span key={group.key} className="flex items-center gap-1.5">
            <Swatch color={group.color} />
            {group.label}
          </span>
        ))}
      </p>
    </div>
  );
}

export type BarRow = {
  label: string;
  value: number;
  extra?: number;
  lead?: boolean;
  /** Said instead of the bare number, such as "40 people, 44% of the step before". */
  text?: ReactNode;
};

/**
 * A ranked list with thin bars against one shared maximum. Bars are neutral; a
 * `lead` row takes the accent. With `extra`, a second part (such as failures)
 * is drawn after the first in the bad colour. `max` sets what a full bar means;
 * `accent` puts every bar in the accent, for the steps of a funnel.
 */
export function BarList({
  rows,
  unit,
  extraLabel,
  max: full,
  accent = false,
}: {
  rows: BarRow[];
  unit: string;
  extraLabel?: string;
  max?: number;
  accent?: boolean;
}) {
  const max = full || Math.max(1, ...rows.map((row) => row.value + (row.extra ?? 0)));
  const list = (
    <ul className="space-y-4" aria-label={unit}>
      {rows.map((row, index) => {
        const width = (value: number) => `${Math.min(100, (value / max) * 100)}%`;
        return (
          <li key={`${row.label}-${index}`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={`min-w-0 break-words ${row.value ? 'text-ink-2' : 'text-ink-3'}`}>
                {row.label}
              </span>
              <span className="text-ink shrink-0 font-medium tabular-nums">
                {row.text ?? n(row.value)}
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
                className="animate-grow h-full origin-left rounded-full"
                style={{
                  width: width(row.value),
                  backgroundColor:
                    row.lead || accent ? INK.accent : extraLabel ? INK.good : INK.neutral,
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
  // The steps of a funnel only mean something together.
  return accent ? list : <TopFive>{list}</TopFive>;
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
            className="animate-grow h-full origin-left first:rounded-l-full last:rounded-r-full"
            style={{ width: `${(part.value / total) * 100}%`, backgroundColor: part.color }}
          />
        ))}
      </div>
      <ul className="mt-3 space-y-2 text-sm">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center gap-2">
            <Swatch color={part.color} />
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
