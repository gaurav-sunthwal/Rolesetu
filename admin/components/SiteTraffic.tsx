'use client';

import { useQuery } from '@tanstack/react-query';

import { Card, ErrorNote, Skeleton } from '@/components/ui';
import { api, errorMessage, LIVE_REFRESH_MS } from '@/lib/api';
import type { SiteTraffic as Traffic } from '@/lib/types';

const DAYS = 30;

const CHANNELS: { key: string | null; label: string }[] = [
  { key: 'search', label: 'Search engines' },
  { key: 'ai', label: 'AI assistants' },
  { key: 'referral', label: 'Other sites & links' },
  { key: null, label: 'Direct' },
];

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
};

const KIND: Record<string, string> = { search: 'Search', ai: 'AI', referral: 'Site' };

const n = (value: number) => value.toLocaleString('en-IN');

function List({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: [string, string, number][];
  empty: string;
}) {
  return (
    <div>
      <h3 className="text-ink-2 mb-2 text-sm font-medium">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-ink-3 text-sm">{empty}</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {rows.map(([label, note, count]) => (
            <li key={`${note}-${label}`} className="flex justify-between gap-3">
              <span className="text-ink min-w-0 truncate">
                {label}
                {note && <span className="text-ink-3"> · {note}</span>}
              </span>
              <span className="text-ink tabular-nums">{n(count)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Website visitors by where they came from, with search engines and AI assistants first. */
export function SiteTraffic() {
  const traffic = useQuery({
    queryKey: ['admin', 'traffic', DAYS],
    queryFn: () => api<Traffic>('/admin/traffic', { params: { days: String(DAYS) } }),
    refetchInterval: LIVE_REFRESH_MS,
  });
  const data = traffic.data;
  const count = (key: string | null) =>
    data?.channels.find((row) => row.channel === key)?.visitors ?? 0;

  return (
    <Card className="p-5">
      <h2 className="text-ink mb-4 text-[15px] font-medium">
        Where visitors came from · last {DAYS} days
        {data && <span className="text-ink-3 font-normal"> · {n(data.visitors)} visitors</span>}
      </h2>
      {traffic.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : traffic.isError ? (
        <ErrorNote message={errorMessage(traffic.error)} onRetry={() => void traffic.refetch()} />
      ) : !data || data.visitors === 0 ? (
        <p className="text-ink-3 text-sm">No visitors in the last {DAYS} days.</p>
      ) : (
        <div className="space-y-6">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CHANNELS.map(({ key, label }) => (
              <div key={label} className="ring-line rounded-xl p-3 ring-1">
                <dt className="text-ink-2 text-xs">{label}</dt>
                <dd className="text-ink mt-1 text-xl font-medium tabular-nums">
                  {n(count(key))}
                  <span className="text-ink-3 ml-1.5 text-xs font-normal">
                    {Math.round((count(key) / data.visitors) * 100)}%
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-6 sm:grid-cols-2">
            <List
              title="Top sources"
              empty="Every visit was direct."
              rows={data.sources.map((row) => [
                NAMES[row.source ?? ''] ?? row.source ?? '',
                KIND[row.channel ?? ''] ?? '',
                row.visitors,
              ])}
            />
            <List
              title="Pages search and AI sent people to"
              empty="No visits from search or AI assistants yet."
              rows={data.landings.map((row) => [row.landing ?? '', '', row.visitors])}
            />
          </div>
          <p className="text-ink-3 text-xs">
            Counted once per browser a day, from the first page opened. Since 5 December 2026;
            earlier visits show as direct.
          </p>
        </div>
      )}
    </Card>
  );
}
