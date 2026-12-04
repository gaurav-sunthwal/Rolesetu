'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import {
  Badge,
  Card,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  button,
  td,
  th,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, timeAgo } from '@/lib/format';
import type { Suspension, UnusualActivity, UnusualActivityRow } from '@/lib/types';

const UNUSUAL_ACTIVITY_KEY = ['admin', 'unusual-activity'] as const;

export default function UnusualActivityPage() {
  const activity = useQuery({
    queryKey: UNUSUAL_ACTIVITY_KEY,
    queryFn: () => api<UnusualActivity>('/admin/unusual-activity'),
    refetchInterval: 60_000,
  });

  return (
    <>
      <PageHeader
        title="Unusual activity"
        subtitle={
          activity.data
            ? `Accounts that made ${activity.data.flag_at_writes_per_minute}+ changes in one minute in the last 7 days, and every paused account. Busiest first.`
            : 'Accounts that made changes faster than a person can, and every paused account.'
        }
      />
      <Card>
        {activity.isPending ? (
          <Loading />
        ) : activity.isError ? (
          <ErrorNote message={errorMessage(activity.error)} onRetry={() => activity.refetch()} />
        ) : activity.data.rows.length === 0 ? (
          <Empty>Nothing unusual in the last 7 days, and no account is paused.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-zinc-200">
                <tr>
                  <th className={th}>User</th>
                  <th className={th}>Busiest minute</th>
                  <th className={th}>Changes, 7 days</th>
                  <th className={th}>Last active</th>
                  <th className={th}>Status</th>
                  <th className={th}>
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {activity.data.rows.map((row) => (
                  <Row key={row.user_id} row={row} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function Row({ row }: { row: UnusualActivityRow }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState('Scripted or automated use');
  const [confirming, setConfirming] = useState(false);
  const change = useMutation({
    mutationFn: (pause: boolean) =>
      api<Suspension>(`/admin/users/${row.user_id}/suspension`, {
        method: pause ? 'POST' : 'DELETE',
        body: pause ? { reason } : undefined,
      }),
    onSuccess: async () => {
      setConfirming(false);
      await queryClient.invalidateQueries({ queryKey: UNUSUAL_ACTIVITY_KEY });
    },
  });
  const paused = row.suspended_at !== null;

  return (
    <tr className="align-top">
      <td className={td}>
        <Link href={`/users/${row.user_id}`} className="font-semibold hover:underline">
          {row.email}
        </Link>
      </td>
      <td className={`${td} font-semibold tabular-nums`}>{row.busiest_minute}</td>
      <td className={`${td} tabular-nums`}>{row.writes_7d.toLocaleString('en-IN')}</td>
      <td className={`${td} whitespace-nowrap text-zinc-600`}>
        {row.last_active ? timeAgo(row.last_active) : '—'}
      </td>
      <td className={td}>
        {paused ? (
          <span title={row.suspended_at ? formatDateTime(row.suspended_at) : undefined}>
            <Badge tone="red">Paused</Badge>
            {row.suspended_reason && (
              <span className="mt-1 block max-w-xs text-xs text-zinc-500">
                {row.suspended_reason}
              </span>
            )}
          </span>
        ) : (
          <Badge tone="amber">Active</Badge>
        )}
      </td>
      <td className={`${td} min-w-56`}>
        {paused ? (
          <button
            className={button}
            disabled={change.isPending}
            onClick={() => change.mutate(false)}
          >
            {change.isPending ? 'Lifting…' : 'Lift pause'}
          </button>
        ) : confirming ? (
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              change.mutate(true);
            }}
          >
            <label className="block text-xs font-semibold text-zinc-600">
              Reason (shown only here)
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                required
                className="mt-1 block w-full rounded-lg px-2 py-1.5 text-sm font-normal ring-1 ring-zinc-300"
              />
            </label>
            <p className="text-xs text-zinc-500">
              They can&apos;t use Rolesetu until you lift it. Nothing is deleted.
            </p>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={change.isPending || !reason.trim()}
                className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {change.isPending ? 'Pausing…' : 'Pause account'}
              </button>
              <button type="button" className={button} onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button className={button} onClick={() => setConfirming(true)}>
            Pause…
          </button>
        )}
        {change.isError && (
          <p role="alert" className="mt-2 text-xs text-red-700">
            {errorMessage(change.error)}
          </p>
        )}
      </td>
    </tr>
  );
}
