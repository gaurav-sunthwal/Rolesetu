'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { TopFive } from '@/components/TopFive';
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
  dangerButton,
  field,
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
          <TopFive>
            <table className="stack w-full text-sm">
              <thead className="border-line border-b">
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
              <tbody className="divide-line divide-y">
                {activity.data.rows.map((row) => (
                  <Row key={row.user_id} row={row} />
                ))}
              </tbody>
            </table>
          </TopFive>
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
      <td data-lead className={td}>
        <Link href={`/users/${row.user_id}`} className="font-medium hover:underline">
          {row.email}
        </Link>
      </td>
      <td data-label="Busiest minute" className={`${td} font-medium tabular-nums`}>
        {row.busiest_minute}
      </td>
      <td data-label="Changes, 7 days" className={`${td} tabular-nums`}>
        {row.writes_7d.toLocaleString('en-IN')}
      </td>
      <td data-label="Last active" className={`${td} text-ink-2 whitespace-nowrap`}>
        {row.last_active ? timeAgo(row.last_active) : '—'}
      </td>
      <td data-label="Status" className={td}>
        {paused ? (
          <span title={row.suspended_at ? formatDateTime(row.suspended_at) : undefined}>
            <Badge tone="red">Paused</Badge>
            {row.suspended_reason && (
              <span className="text-ink-3 mt-1 block max-w-xs text-xs">{row.suspended_reason}</span>
            )}
          </span>
        ) : (
          <Badge tone="amber">Active</Badge>
        )}
      </td>
      <td data-wide className={`${td} min-w-56`}>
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
            <label className="text-ink-2 block text-xs font-medium">
              Reason (shown only here)
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                required
                className={`mt-1 block w-full ${field}`}
              />
            </label>
            <p className="text-ink-3 text-xs">
              They can&apos;t use Rolesetu until you lift it. Nothing is deleted.
            </p>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={change.isPending || !reason.trim()}
                className={dangerButton}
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
          <p role="alert" className="text-bad mt-2 text-xs">
            {errorMessage(change.error)}
          </p>
        )}
      </td>
    </tr>
  );
}
