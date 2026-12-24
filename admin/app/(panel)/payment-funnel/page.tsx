'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { BarList } from '@/components/charts';
import { TopFive } from '@/components/TopFive';
import {
  Badge,
  Card,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  pill,
  pillRow,
  td,
  th,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime, timeAgo } from '@/lib/format';
import type { DroppedUser, FunnelEvent, PaymentFunnel } from '@/lib/types';

const PERIODS = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
] as const;

// What each recorded step means, in words.
const STEP_NAMES: Record<string, string> = {
  plan_viewed: 'Saw the plan page',
  upgrade_clicked: 'Clicked start autopay',
  one_time_chosen: 'Chose to pay one month',
  checkout_opened: 'Opened the payment window',
  checkout_closed: 'Closed the payment window',
  payment_failed: 'Payment failed',
  payment_succeeded: 'Paid in the window',
  verify_failed: 'Could not confirm payment',
  start_failed: 'Could not start (Razorpay down)',
  order_created: 'One-month order made',
  autopay_created: 'Autopay mandate made',
  autopay_verified: 'Autopay approved',
  charge_recorded: 'Pro turned on (charged)',
  autopay_charged: 'Autopay charged (Razorpay)',
  autopay_pending: 'Autopay retrying a failed charge',
  autopay_halted: 'Autopay stopped after failures',
  autopay_cancelled: 'Autopay cancelled (Razorpay)',
  autopay_completed: 'Autopay finished',
  autopay_cancel_asked: 'User cancelled autopay',
  autopay_stopped: 'Autopay stopped by admin or deletion',
};
const nameOf = (step: string) => STEP_NAMES[step] ?? step;
const n = (value: number) => value.toLocaleString();
const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part * 100) / whole)}%` : '–';

export default function PaymentFunnelPage() {
  const [days, setDays] = useState(30);
  const query = useQuery({
    queryKey: ['payment-funnel', days],
    queryFn: () => api<PaymentFunnel>(`/admin/billing/funnel?days=${days}`),
  });

  return (
    <>
      <PageHeader
        title="Payment funnel"
        subtitle="Every step people take toward paying, why payments fail, and who left halfway."
      >
        <div className={pillRow} role="group" aria-label="Period">
          {PERIODS.map((period) => (
            <button
              key={period.days}
              className={pill(days === period.days)}
              aria-pressed={days === period.days}
              onClick={() => setDays(period.days)}
            >
              {period.label}
            </button>
          ))}
        </div>
      </PageHeader>
      {query.isPending ? (
        <Card>
          <Loading rows={8} />
        </Card>
      ) : query.isError ? (
        <Card>
          <ErrorNote message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        </Card>
      ) : (
        <Funnel data={query.data} />
      )}
    </>
  );
}

function Funnel({ data }: { data: PaymentFunnel }) {
  const top = data.steps[0]?.users ?? 0;
  return (
    <div className="space-y-6">
      <Card className="p-5">
        <h2 className="text-ink text-[15px] font-medium">Steps</h2>
        <p className="text-ink-3 text-sm">People who reached each step at least once.</p>
        <div className="mt-5">
          <BarList
            unit="people at each step"
            accent
            max={top}
            rows={data.steps.map((step, index) => ({
              label: step.label,
              value: step.users,
              text: (
                <>
                  {n(step.users)}
                  {index > 0 && (
                    <span className="text-ink-3 ml-1.5 font-normal">
                      {pct(step.users, data.steps[index - 1]?.users ?? 0)} of previous
                    </span>
                  )}
                </>
              ),
            }))}
          />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-ink px-4 pt-4 text-[15px] font-medium">Why payments failed</h2>
          <p className="text-ink-3 px-4 pb-3 text-sm">
            Razorpay&rsquo;s own reason where it gave one.
          </p>
          {data.failures.length === 0 ? (
            <Empty>No failed payments in this period.</Empty>
          ) : (
            <TopFive>
              <table className="stack w-full text-sm">
                <thead className="border-line border-t">
                  <tr>
                    <th className={th}>Reason</th>
                    <th className={th}>Where</th>
                    <th className={`${th} text-right`}>Times</th>
                    <th className={`${th} text-right`}>People</th>
                  </tr>
                </thead>
                <tbody className="divide-line divide-y">
                  {data.failures.map((failure) => (
                    <tr key={`${failure.step}-${failure.reason}`}>
                      <td data-lead data-label="Reason" className={`${td} max-w-xs`}>
                        {failure.reason}
                      </td>
                      <td data-label="Where" className={`${td} text-ink-3`}>
                        {nameOf(failure.step)}
                      </td>
                      <td data-label="Times" className={`${td} text-right tabular-nums`}>
                        {n(failure.count)}
                      </td>
                      <td data-label="People" className={`${td} text-right tabular-nums`}>
                        {n(failure.users)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TopFive>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="text-ink text-[15px] font-medium">Autopay</h2>
          <p className="text-ink-3 text-sm">What Razorpay reported, in people.</p>
          <dl className="mt-3 grid grid-cols-2 gap-2">
            {Object.entries(data.autopay).map(([step, count]) => (
              <div key={step} className="bg-raised rounded-lg px-3 py-2">
                <dt className="text-ink-3 text-xs">{nameOf(step)}</dt>
                <dd className="text-lg font-medium tabular-nums">{n(count)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card>
        <h2 className="text-ink px-4 pt-4 text-[15px] font-medium">Left halfway</h2>
        <p className="text-ink-3 px-4 pb-3 text-sm">
          Started paying and never finished. Open a row for the whole story. Each gets one reminder
          email an hour later.
        </p>
        {data.dropped.length === 0 ? (
          <Empty>Nobody left halfway in this period.</Empty>
        ) : (
          <TopFive>
            <ul className="divide-line border-line divide-y border-t">
              {data.dropped.map((user) => (
                <DroppedRow key={user.user_id} user={user} />
              ))}
            </ul>
          </TopFive>
        )}
      </Card>
    </div>
  );
}

function DroppedRow({ user }: { user: DroppedUser }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="hover:bg-raised grid w-full gap-1 px-4 py-3 text-left text-sm md:grid-cols-[2fr_2fr_2fr_1fr] md:items-center"
      >
        <span className="min-w-0">
          <span className="block truncate font-medium">{user.name || user.email}</span>
          <span className="text-ink-3 block truncate text-xs">{user.email}</span>
        </span>
        <span>
          {nameOf(user.last_step)}
          <span className="text-ink-3 block text-xs">{timeAgo(user.last_at)}</span>
        </span>
        <span className={user.last_error ? 'text-bad' : 'text-ink-3'}>
          {user.last_error ?? 'No error: they just left'}
        </span>
        <span>
          {user.reminded_at ? (
            <Badge tone="green">Reminded {timeAgo(user.reminded_at)}</Badge>
          ) : (
            <Badge>Not reminded yet</Badge>
          )}
        </span>
      </button>
      {open ? <Timeline userId={user.user_id} /> : null}
    </li>
  );
}

function Timeline({ userId }: { userId: string }) {
  const query = useQuery({
    queryKey: ['payment-timeline', userId],
    queryFn: () => api<FunnelEvent[]>(`/admin/users/${userId}/billing-funnel`),
  });
  if (query.isPending) return <Loading rows={3} />;
  if (query.isError) return <ErrorNote message={errorMessage(query.error)} />;
  return (
    <div className="bg-raised px-4 py-4 md:pl-8">
      <ol className="border-line space-y-2 border-l pl-4 text-sm">
        {query.data.map((event, index) => {
          const detail = Object.entries(event.detail ?? {})
            .filter(([, value]) => value !== null && value !== '')
            .map(([key, value]) => `${key}: ${String(value)}`)
            .join(' · ');
          return (
            <li key={`${event.created_at}-${index}`}>
              <span className="font-medium">{nameOf(event.step)}</span>{' '}
              <span className="text-ink-3 text-xs">
                {formatDateTime(event.created_at)} · {event.source}
              </span>
              {detail ? <span className="text-ink-2 block text-xs">{detail}</span> : null}
            </li>
          );
        })}
      </ol>
      <Link
        href={`/users/${userId}`}
        className="text-accent-ink mt-3 inline-block text-sm font-medium hover:underline"
      >
        Open profile
      </Link>
    </div>
  );
}
