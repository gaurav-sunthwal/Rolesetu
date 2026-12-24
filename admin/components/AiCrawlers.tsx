'use client';

import { useQuery } from '@tanstack/react-query';

import { TopFive } from '@/components/TopFive';
import { Card, ErrorNote, Skeleton } from '@/components/ui';
import { api, errorMessage, LIVE_REFRESH_MS } from '@/lib/api';
import { formatDay } from '@/lib/format';
import type { CrawlerTraffic } from '@/lib/types';

const DAYS = 30;

const BOTS: Record<string, string> = {
  gptbot: 'GPTBot (OpenAI training)',
  oai_searchbot: 'OAI-SearchBot (ChatGPT search)',
  chatgpt_user: 'ChatGPT-User (a ChatGPT user asked)',
  claudebot: 'ClaudeBot (Anthropic)',
  claude_searchbot: 'Claude-SearchBot (Claude search)',
  claude_user: 'Claude-User (a Claude user asked)',
  perplexitybot: 'PerplexityBot',
  perplexity_user: 'Perplexity-User (a Perplexity user asked)',
  mistral: 'MistralAI-User',
  duckassistbot: 'DuckAssistBot',
  meta_ai: 'Meta AI',
  bytespider: 'Bytespider (ByteDance)',
  ccbot: 'CCBot (Common Crawl)',
  cohere: 'Cohere',
  youbot: 'YouBot',
  amazonbot: 'Amazonbot',
  applebot: 'Applebot (Siri, Apple Intelligence)',
  googlebot: 'Googlebot (Google search, Gemini)',
  bingbot: 'Bingbot (Bing, Copilot)',
  duckduckbot: 'DuckDuckBot',
  yandexbot: 'YandexBot',
};

const n = (value: number) => value.toLocaleString('en-IN');

/** How often AI assistants' and search engines' crawlers read llms.txt and the public pages. */
export function AiCrawlers() {
  const crawlers = useQuery({
    queryKey: ['admin', 'crawlers', DAYS],
    queryFn: () => api<CrawlerTraffic>('/admin/crawlers', { params: { days: String(DAYS) } }),
    refetchInterval: LIVE_REFRESH_MS,
  });
  const data = crawlers.data;
  const ai = data?.bots.filter((bot) => bot.kind === 'ai').reduce((sum, bot) => sum + bot.hits, 0);

  return (
    <Card className="p-5">
      <h2 className="text-ink mb-4 text-[15px] font-medium">
        AI and search crawlers · last {DAYS} days
      </h2>
      {crawlers.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : crawlers.isError ? (
        <ErrorNote message={errorMessage(crawlers.error)} onRetry={() => void crawlers.refetch()} />
      ) : !data || data.hits === 0 ? (
        <p className="text-ink-3 text-sm">
          No crawler has read the site since counting started on 5 December 2026.
        </p>
      ) : (
        <div className="space-y-6">
          <dl className="grid grid-cols-3 gap-3">
            {[
              ['llms.txt reads', data.llms_txt_hits],
              ['AI crawler reads', ai ?? 0],
              ['All crawler reads', data.hits],
            ].map(([label, value]) => (
              <div key={label} className="ring-line rounded-xl p-3 ring-1">
                <dt className="text-ink-2 text-xs">{label}</dt>
                <dd className="text-ink mt-1 text-xl font-medium tabular-nums">
                  {n(Number(value))}
                </dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="text-ink-2 mb-2 text-sm font-medium">By crawler</h3>
              <TopFive>
                <ul className="space-y-1 text-sm">
                  {data.bots.map((bot) => (
                    <li key={bot.bot} className="flex justify-between gap-3">
                      <span className="text-ink min-w-0 truncate">
                        {BOTS[bot.bot ?? ''] ?? bot.bot}
                        {bot.last_day && (
                          <span className="text-ink-3"> · last {formatDay(bot.last_day)}</span>
                        )}
                      </span>
                      <span className="text-ink tabular-nums">{n(bot.hits)}</span>
                    </li>
                  ))}
                </ul>
              </TopFive>
            </div>
            <div>
              <h3 className="text-ink-2 mb-2 text-sm font-medium">Pages read</h3>
              <TopFive>
                <ul className="space-y-1 text-sm">
                  {data.paths.map((page) => (
                    <li key={page.path} className="flex justify-between gap-3">
                      <span className="text-ink min-w-0 truncate font-mono text-xs leading-5">
                        {page.path}
                      </span>
                      <span className="text-ink tabular-nums">{n(page.hits)}</span>
                    </li>
                  ))}
                </ul>
              </TopFive>
            </div>
          </div>
          <p className="text-ink-3 text-xs">
            Each fetch counts. “User” crawlers fetch a page because someone asked that assistant a
            question just then.
          </p>
        </div>
      )}
    </Card>
  );
}
