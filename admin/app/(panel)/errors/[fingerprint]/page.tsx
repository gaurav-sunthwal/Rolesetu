'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';

import { Badge, Card, ErrorNote, Loading, PageHeader, button } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { sourceLabel } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import type { ErrorEvent } from '@/lib/types';

export default function ErrorPage() {
  const { fingerprint } = useParams<{ fingerprint: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const events = useQuery({
    queryKey: ['admin', 'error', fingerprint],
    queryFn: () => api<ErrorEvent[]>(`/admin/errors/${fingerprint}`),
  });
  const clear = useMutation({
    mutationFn: () => api<void>(`/admin/errors/${fingerprint}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
      router.replace('/errors');
    },
  });

  const back = (
    <Link href="/errors" className="text-ink-3 hover:text-ink text-sm font-medium">
      ← Errors
    </Link>
  );
  if (events.isPending) {
    return (
      <>
        {back}
        <Card className="mt-4">
          <Loading rows={8} />
        </Card>
      </>
    );
  }
  if (events.isError) {
    return (
      <>
        {back}
        <Card className="mt-4">
          <ErrorNote message={errorMessage(events.error)} onRetry={() => events.refetch()} />
        </Card>
      </>
    );
  }
  const latest = events.data[0];

  return (
    <div className="space-y-6">
      <div>
        {back}
        <PageHeader
          title={latest.code ?? 'Problem'}
          subtitle={`${sourceLabel(latest.source)}${latest.route ? ` · ${latest.method ? `${latest.method} ` : ''}${latest.route}` : ''}`}
        >
          <div className="text-right">
            <button onClick={() => clear.mutate()} disabled={clear.isPending} className={button}>
              {clear.isPending ? 'Clearing…' : 'Mark as dealt with'}
            </button>
            <p className="text-ink-3 mt-1 text-xs">Removes these events.</p>
          </div>
        </PageHeader>
        {clear.isError && (
          <p role="alert" className="text-bad text-sm font-medium">
            {errorMessage(clear.error)}
          </p>
        )}
      </div>

      <Card className="p-4">
        <p className="text-ink-3 text-xs font-medium">What it said</p>
        <p className="mt-1.5 font-medium break-words">{latest.message}</p>
        {latest.stack ? (
          <>
            <p className="text-ink-3 mt-5 text-xs font-medium">Where it broke (most recent)</p>
            <pre className="bg-ink mt-1.5 max-h-96 overflow-auto rounded-lg p-4 font-mono text-xs leading-relaxed text-white">
              {latest.stack}
            </pre>
          </>
        ) : (
          <p className="text-ink-3 mt-3 text-sm">
            A failure we handled and told the person about, so there is no crash trace.
          </p>
        )}
      </Card>

      <Card>
        <h2 className="border-line text-ink border-b px-4 py-3 text-[15px] font-medium">
          {events.data.length === 50
            ? 'Latest 50 times it happened'
            : `Each time it happened (${events.data.length})`}
        </h2>
        <ul className="divide-line divide-y text-sm">
          {events.data.map((event) => (
            <li key={event.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <span className="text-ink-2 whitespace-nowrap">
                {formatDateTime(event.created_at)}
              </span>
              {event.status && (
                <Badge tone={event.status >= 500 ? 'red' : 'amber'}>{event.status}</Badge>
              )}
              <span className="min-w-0 flex-1 truncate">{event.message}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
