'use client';

import { useQuery } from '@tanstack/react-query';
import { Suspense, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { AiCrawlers } from '@/components/AiCrawlers';
import { BarList, INK, SplitBar } from '@/components/charts';
import { SearchReport } from '@/components/SearchReport';
import { SignupSources } from '@/components/SignupSources';
import {
  Card,
  Empty,
  ErrorNote,
  PageHeader,
  Skeleton,
  StatsLoading,
  pill,
  pillRow,
  td,
  th,
} from '@/components/ui';
import { api, errorMessage, LIVE_REFRESH_MS } from '@/lib/api';
import { formatDate, formatDay } from '@/lib/format';
import type { TrafficReport } from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const PERIODS = [7, 30, 90] as const;

const CHANNELS = [
  { key: 'search', label: 'Search engines', color: INK.accent },
  { key: 'ai', label: 'AI assistants', color: '#8b5cf6' },
  { key: 'referral', label: 'Other sites & links', color: '#f59e0b' },
  { key: 'direct', label: 'Direct', color: '#d4d4d8' },
] as const;
type ChannelKey = (typeof CHANNELS)[number]['key'];

const KIND: Record<string, string> = { search: 'Search', ai: 'AI', referral: 'Link' };

const NAMES: Record<string, string> = {
  google: 'Google',
  bing: 'Bing',
  duckduckgo: 'DuckDuckGo',
  yahoo: 'Yahoo',
  yandex: 'Yandex',
  ecosia: 'Ecosia',
  baidu: 'Baidu',
  brave: 'Brave Search',
  startpage: 'Startpage',
  chatgpt: 'ChatGPT',
  perplexity: 'Perplexity',
  claude: 'Claude',
  gemini: 'Gemini',
  copilot: 'Copilot',
  deepseek: 'DeepSeek',
  grok: 'Grok',
  meta_ai: 'Meta AI',
  you: 'You.com',
  phind: 'Phind',
  x: 'X (Twitter)',
  't.co': 'X (Twitter)',
  'linkedin.com': 'LinkedIn',
  'reddit.com': 'Reddit',
};

const DEVICES: Record<string, string> = { mobile: 'Phone', tablet: 'Tablet', desktop: 'Computer' };

const n = (value: number) => value.toLocaleString('en-IN');
const percent = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : '–';
const sourceName = (source: string | null | undefined) =>
  source ? (NAMES[source] ?? source) : 'Direct or not known';

const countries = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' });
  } catch {
    return null;
  }
})();
const countryName = (code: string | null | undefined) =>
  code ? (countries?.of(code) ?? code) : 'Not known';

/** "+40%" against the period before, or "new" when there was nothing before. */
function Change({ now, before }: { now: number; before: number }) {
  if (before === 0) {
    return now > 0 ? <span className="text-good">new</span> : <span className="text-ink-3">–</span>;
  }
  const change = Math.round(((now - before) / before) * 100);
  const tone = change > 0 ? 'text-good' : change < 0 ? 'text-bad' : 'text-ink-3';
  return (
    <span className={tone}>
      {change > 0 ? '+' : ''}
      {change}%
    </span>
  );
}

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

function Overview({ report }: { report: TrafficReport }) {
  const direct = report.daily
    .filter((row) => !report.day || row.day === report.day)
    .reduce((sum, row) => sum + row.direct, 0);
  const found = report.visitors - direct;
  const items: { label: string; value: string; note: ReactNode }[] = [
    {
      label: report.day
        ? `Visitors · ${formatDate(report.day)}`
        : `Visitors · last ${report.days} days`,
      value: n(report.visitors),
      note: (
        <>
          <Change now={report.visitors} before={report.previous_visitors} /> vs{' '}
          {report.day ? 'the day before' : `the ${report.days} days before`} (
          {n(report.previous_visitors)})
        </>
      ),
    },
    { label: 'Visitors today', value: n(report.today), note: 'Since midnight UTC' },
    {
      label: 'Came from search, AI or a link',
      value: n(found),
      note: `${percent(found, report.visitors)} of visitors; the rest came direct`,
    },
    {
      label: 'Sign-ups',
      value: n(report.signups),
      note: `${percent(report.signups, report.visitors)} of visitors signed up`,
    },
  ];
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

function DailyChart({ report, onPick }: { report: TrafficReport; onPick: (day: string) => void }) {
  return (
    <div className="h-64" role="img" aria-label="Visitors per day by where they came from">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={report.daily}
          margin={{ top: 8, right: 4, bottom: 0, left: -12 }}
          onClick={(state) => {
            if (state.activeLabel != null) onPick(String(state.activeLabel));
          }}
          className="cursor-pointer"
        >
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
              CHANNELS.find((c) => c.key === name)?.label ?? String(name),
            ]}
          />
          {CHANNELS.map((channel, index) => (
            <Bar
              key={channel.key}
              dataKey={channel.key}
              stackId="visits"
              fill={channel.color}
              radius={index === CHANNELS.length - 1 ? [3, 3, 0, 0] : 0}
              isAnimationActive={false}
            >
              {report.daily.map((row) => (
                <Cell key={row.day} fillOpacity={report.day && row.day !== report.day ? 0.3 : 1} />
              ))}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
      <p className="mt-2 flex flex-wrap gap-4 text-xs text-zinc-500">
        {CHANNELS.map((channel) => (
          <span key={channel.key} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: channel.color }} />
            {channel.label}
          </span>
        ))}
      </p>
    </div>
  );
}

function Sources({ report, onPick }: { report: TrafficReport; onPick: (source: string) => void }) {
  if (report.sources.length === 0) return <Empty>No visitors in this period.</Empty>;
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-line border-b">
          <tr>
            <th className={th}>Source</th>
            <th className={`${th} text-right`}>Visitors</th>
            <th className={`${th} text-right`}>Share</th>
            <th className={`${th} text-right`}>vs before</th>
            <th className={`${th} text-right`}>Sign-ups</th>
            <th className={`${th} text-right`}>Sign-up rate</th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {report.sources.map((row) => (
            <tr key={`${row.channel}-${row.source}`}>
              <td className={td}>
                {row.source ? (
                  <button
                    onClick={() => onPick(row.source ?? '')}
                    className="text-ink text-left font-medium hover:underline"
                    title="Show only this source on the whole page"
                  >
                    {sourceName(row.source)}
                  </button>
                ) : (
                  <span className="text-ink-2">{sourceName(null)}</span>
                )}
                {row.channel && <span className="text-ink-3"> · {KIND[row.channel]}</span>}
              </td>
              <td className={`${td} text-right tabular-nums`}>{n(row.visitors)}</td>
              <td className={`${td} text-ink-2 text-right tabular-nums`}>
                {percent(row.visitors, report.visitors)}
              </td>
              <td className={`${td} text-right tabular-nums`}>
                <Change now={row.visitors} before={row.previous} />
              </td>
              <td className={`${td} text-right tabular-nums`}>{n(row.signups)}</td>
              <td className={`${td} text-ink-2 text-right tabular-nums`}>
                {row.visitors > 0 ? percent(row.signups, row.visitors) : '–'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Landings({ report }: { report: TrafficReport }) {
  if (report.landings.length === 0) return <Empty>No landing pages recorded yet.</Empty>;
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-line border-b">
          <tr>
            <th className={th}>Page</th>
            <th className={`${th} text-right`}>Visitors</th>
            {CHANNELS.map((channel) => (
              <th key={channel.key} className={`${th} text-right`}>
                {channel.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {report.landings.map((page) => (
            <tr key={page.landing}>
              <td className={`${td} font-mono text-xs`}>{page.landing}</td>
              <td className={`${td} text-right font-medium tabular-nums`}>{n(page.visitors)}</td>
              {CHANNELS.map((channel) => (
                <td key={channel.key} className={`${td} text-ink-2 text-right tabular-nums`}>
                  {page[channel.key as ChannelKey] || '–'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Campaigns({ report }: { report: TrafficReport }) {
  if (report.campaigns.length === 0) {
    return (
      <Empty>
        No tagged links yet. Add utm_source, utm_medium and utm_campaign to a link, for example
        ?utm_source=x&utm_medium=social&utm_campaign=launch.
      </Empty>
    );
  }
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-line border-b">
          <tr>
            <th className={th}>Source</th>
            <th className={th}>Medium</th>
            <th className={th}>Campaign</th>
            <th className={th}>Content</th>
            <th className={`${th} text-right`}>Visitors</th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {report.campaigns.map((row) => (
            <tr key={`${row.source}-${row.medium}-${row.campaign}-${row.content}`}>
              <td className={`${td} font-medium`}>{sourceName(row.source)}</td>
              <td className={`${td} text-ink-2`}>{row.medium ?? '–'}</td>
              <td className={`${td} text-ink-2`}>{row.campaign ?? '–'}</td>
              <td className={`${td} text-ink-2`}>{row.content ?? '–'}</td>
              <td className={`${td} text-right tabular-nums`}>{n(row.visitors)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Traffic() {
  const [daysParam, setDays] = useUrlFilter('days');
  const [source, setSource] = useUrlFilter('source');
  const [day, setDay] = useUrlFilter('day');
  const days = PERIODS.find((p) => String(p) === daysParam) ?? 30;

  const report = useQuery({
    queryKey: ['admin', 'traffic-report', days, source, day],
    queryFn: () =>
      api<TrafficReport>('/admin/traffic/report', {
        params: { days: String(days), source: source ?? undefined, day: day ?? undefined },
      }),
    refetchInterval: LIVE_REFRESH_MS,
  });
  const data = report.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Traffic"
        subtitle="Who opens the website, where they came from, what they landed on and whether they signed up. One visitor per browser a day; no cookies, no addresses."
      />

      <div className="flex flex-wrap items-center gap-3">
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
        <label className="text-ink-2 flex items-center gap-2 text-sm">
          Day
          <input
            type="date"
            value={data?.day ?? day ?? ''}
            min={data?.daily[0]?.day}
            max={data?.daily.at(-1)?.day}
            onChange={(event) => setDay(event.target.value || null)}
            className="border-line text-ink rounded-lg border bg-transparent px-2 py-1 text-sm"
          />
        </label>
        {data?.day && (
          <p className="text-ink-2 flex items-center gap-2 text-sm">
            Showing only <span className="text-ink font-medium">{formatDate(data.day)}</span>
            <button onClick={() => setDay(null)} className="text-accent hover:underline">
              All days
            </button>
          </p>
        )}
        {source && (
          <p className="text-ink-2 flex items-center gap-2 text-sm">
            Showing only <span className="text-ink font-medium">{sourceName(source)}</span>
            <button onClick={() => setSource(null)} className="text-accent hover:underline">
              Show all
            </button>
          </p>
        )}
      </div>

      {report.isPending ? (
        <>
          <StatsLoading count={4} />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </>
      ) : report.isError || !data ? (
        <Card>
          <ErrorNote message={errorMessage(report.error)} onRetry={() => void report.refetch()} />
        </Card>
      ) : (
        <>
          <Overview report={data} />

          <Section
            title="Visitors per day"
            note="Click a day to see only that day on the whole page; click it again for all days."
          >
            {data.daily.every((row) => !row.search && !row.ai && !row.referral && !row.direct) ? (
              <Empty>No visitors in this period.</Empty>
            ) : (
              <DailyChart
                report={data}
                onPick={(picked) => setDay(picked === day ? null : picked)}
              />
            )}
          </Section>

          <Section
            title="Where visitors came from"
            note="Click a source to see only its visitors on the whole page. Sign-ups are accounts made in this period that arrived from that source."
          >
            <Sources report={data} onPick={setSource} />
          </Section>

          <Section
            title="Pages people landed on"
            note="The first page each visitor opened that day."
          >
            <Landings report={data} />
          </Section>

          <Section
            title="Campaigns"
            note="Links tagged with utm_medium, utm_campaign or utm_content. Recorded since 5 December 2026."
          >
            <Campaigns report={data} />
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Devices" note="Recorded since 5 December 2026.">
              <SplitBar
                parts={data.devices.map((row, index) => ({
                  label: row.label ? (DEVICES[row.label] ?? row.label) : 'Not known',
                  value: row.visitors,
                  color: row.label ? [INK.accent, '#8b5cf6', '#f59e0b'][index % 3] : '#d4d4d8',
                }))}
              />
            </Section>
            <Section title="Countries" note="Recorded since 5 December 2026.">
              <BarList
                unit="visitors by country"
                rows={data.countries.map((row, index) => ({
                  label: countryName(row.label),
                  value: row.visitors,
                  lead: index === 0 && row.label !== null,
                }))}
              />
            </Section>
          </div>
        </>
      )}

      <SearchReport />
      <AiCrawlers />
      <SignupSources />
    </div>
  );
}

export default function TrafficPage() {
  return (
    <Suspense>
      <Traffic />
    </Suspense>
  );
}
