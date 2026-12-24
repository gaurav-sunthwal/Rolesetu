'use client';

import { useQuery } from '@tanstack/react-query';

import { TopFive } from '@/components/TopFive';
import { Card, ErrorNote, Skeleton } from '@/components/ui';
import { api, errorMessage, LIVE_REFRESH_MS } from '@/lib/api';
import type { SignupSources as Sources } from '@/lib/types';

const DAYS = 30;

type Count = Sources['heard_about'][number];

const ANSWERS: Record<string, string> = {
  reddit: 'Reddit',
  linkedin: 'LinkedIn',
  product_hunt: 'Product Hunt',
  google: 'Google search',
  youtube: 'YouTube',
  instagram: 'Instagram',
  chrome_web_store: 'Chrome Web Store',
  friend: 'A friend',
  other: 'Other',
  skipped: 'Skipped the question',
};

function Column({
  title,
  rows,
  name,
}: {
  title: string;
  rows: Count[];
  name?: Record<string, string>;
}) {
  return (
    <div>
      <h3 className="text-ink-2 mb-2 text-sm font-medium">{title}</h3>
      <TopFive>
        <ul className="space-y-1 text-sm">
          {rows.map((row) => (
            <li key={row.label ?? ''} className="flex justify-between gap-3">
              <span className={row.label ? 'text-ink truncate' : 'text-ink-3'}>
                {row.label ? (name?.[row.label] ?? row.label) : 'Not known'}
              </span>
              <span className="text-ink tabular-nums">{row.users.toLocaleString('en-IN')}</span>
            </li>
          ))}
        </ul>
      </TopFive>
    </div>
  );
}

/** How the people who signed up lately found Rolesetu: their answer, UTM tag and referring site. */
export function SignupSources() {
  const sources = useQuery({
    queryKey: ['admin', 'signup-sources', DAYS],
    queryFn: () => api<Sources>('/admin/signup-sources', { params: { days: String(DAYS) } }),
    refetchInterval: LIVE_REFRESH_MS,
  });
  const data = sources.data;
  return (
    <Card className="p-5">
      <h2 className="text-ink mb-4 text-[15px] font-medium">
        Where sign-ups came from · last {DAYS} days
        {data && (
          <span className="text-ink-3 font-normal">
            {' '}
            · {data.signups.toLocaleString('en-IN')} people
          </span>
        )}
      </h2>
      {sources.isPending ? (
        <Skeleton className="h-32 w-full rounded-xl" />
      ) : sources.isError ? (
        <ErrorNote message={errorMessage(sources.error)} onRetry={() => void sources.refetch()} />
      ) : !data || data.signups === 0 ? (
        <p className="text-ink-3 text-sm">No sign-ups in the last {DAYS} days.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-3">
          <Column title="Their answer" rows={data.heard_about} name={ANSWERS} />
          <Column title="UTM source" rows={data.utm_source} />
          <Column title="Referring site" rows={data.referrer} />
        </div>
      )}
    </Card>
  );
}
