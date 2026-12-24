'use client';

import { useQuery } from '@tanstack/react-query';
import { Suspense, type ReactNode } from 'react';

import { AiCrawlers } from '@/components/AiCrawlers';
import { BarList, SERIES, SplitBar, StackedDays } from '@/components/charts';
import { SignupSources } from '@/components/SignupSources';
import { TopFive } from '@/components/TopFive';
import {
  Card,
  Empty,
  ErrorNote,
  Metric,
  MetricRow,
  field,
  PageHeader,
  Skeleton,
  StatsLoading,
  pill,
  pillRow,
  td,
  th,
} from '@/components/ui';
import { api, errorMessage, LIVE_REFRESH_MS } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { TrafficReport } from '@/lib/types';
import { useUrlFilter } from '@/lib/url-filter';

const PERIODS = [7, 30, 90] as const;

const CHANNELS = [
  { key: 'search', label: 'Search engines', color: SERIES[0] },
  { key: 'ai', label: 'AI assistants', color: SERIES[1] },
  { key: 'referral', label: 'Other sites & links', color: SERIES[2] },
  { key: 'direct', label: 'Direct', color: SERIES[3] },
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
    <MetricRow>
      {items.map((item) => (
        <Metric key={item.label} {...item} />
      ))}
    </MetricRow>
  );
}

function Sources({ report, onPick }: { report: TrafficReport; onPick: (source: string) => void }) {
  if (report.sources.length === 0) return <Empty>No visitors in this period.</Empty>;
  return (
    <div className="-mx-5">
      <TopFive>
        <table className="stack stack-3 w-full text-sm">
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
                <td data-lead data-label="Source" className={td}>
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
                <td data-label="Visitors" className={`${td} text-right tabular-nums`}>
                  {n(row.visitors)}
                </td>
                <td data-label="Share" className={`${td} text-ink-2 text-right tabular-nums`}>
                  {percent(row.visitors, report.visitors)}
                </td>
                <td data-label="vs before" className={`${td} text-right tabular-nums`}>
                  <Change now={row.visitors} before={row.previous} />
                </td>
                <td data-label="Sign-ups" className={`${td} text-right tabular-nums`}>
                  {n(row.signups)}
                </td>
                <td
                  data-label="Sign-up rate"
                  className={`${td} text-ink-2 text-right tabular-nums`}
                >
                  {row.visitors > 0 ? percent(row.signups, row.visitors) : '–'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TopFive>
    </div>
  );
}

function Landings({ report }: { report: TrafficReport }) {
  if (report.landings.length === 0) return <Empty>No landing pages recorded yet.</Empty>;
  return (
    <div className="-mx-5">
      <TopFive>
        <table className="stack w-full text-sm">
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
                <td data-lead className={`${td} font-mono text-xs`}>
                  {page.landing}
                </td>
                <td data-label="Visitors" className={`${td} text-right font-medium tabular-nums`}>
                  {n(page.visitors)}
                </td>
                {CHANNELS.map((channel) => (
                  <td
                    key={channel.key}
                    data-label={channel.label}
                    className={`${td} text-ink-2 text-right tabular-nums`}
                  >
                    {page[channel.key as ChannelKey] || '–'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TopFive>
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
    <div className="-mx-5">
      <TopFive>
        <table className="stack w-full text-sm">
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
                <td data-lead data-label="Source" className={`${td} font-medium`}>
                  {sourceName(row.source)}
                </td>
                <td data-label="Medium" className={`${td} text-ink-2`}>
                  {row.medium ?? '–'}
                </td>
                <td data-label="Campaign" className={`${td} text-ink-2`}>
                  {row.campaign ?? '–'}
                </td>
                <td data-label="Content" className={`${td} text-ink-2`}>
                  {row.content ?? '–'}
                </td>
                <td data-label="Visitors" className={`${td} text-right tabular-nums`}>
                  {n(row.visitors)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TopFive>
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
            className={field}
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
            note="Tap a day to see only that day on the whole page; tap it again for all days."
          >
            {data.daily.every((row) => !row.search && !row.ai && !row.referral && !row.direct) ? (
              <Empty>No visitors in this period.</Empty>
            ) : (
              <StackedDays
                days={data.daily}
                groups={CHANNELS}
                label="Visitors per day by where they came from"
                picked={data.day}
                onPick={(picked) => setDay(picked === day ? null : picked)}
              />
            )}
          </Section>

          <Section
            title="Where visitors came from"
            note="Tap a source to see only its visitors on the whole page. Sign-ups are accounts made in this period that arrived from that source."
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
                  color: row.label ? (SERIES[Math.min(index, 2)] ?? SERIES[2]) : SERIES[3],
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
