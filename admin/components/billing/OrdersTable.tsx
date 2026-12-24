'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { ConfirmAction } from '@/components/billing/ConfirmAction';
import { TopFive } from '@/components/TopFive';
import { Badge, Empty, td, th } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import type { BillingOrder } from '@/lib/types';

type Tone = 'green' | 'amber' | 'red' | 'zinc';

/** Where a payment or given month stands, in words. */
export function stateOf(order: BillingOrder, now = Date.now()): { label: string; tone: Tone } {
  if (order.status === 'created') return { label: 'Not paid', tone: 'zinc' };
  if (order.status === 'refunded') return { label: 'Refunded', tone: 'red' };
  if (order.status === 'revoked') return { label: 'Removed', tone: 'red' };
  const starts = order.pro_starts_at ? Date.parse(order.pro_starts_at) : 0;
  const ends = order.pro_ends_at ? Date.parse(order.pro_ends_at) : 0;
  if (ends <= now) return { label: 'Ended', tone: 'zinc' };
  if (starts > now) return { label: 'Upcoming', tone: 'amber' };
  return { label: 'Pro now', tone: 'green' };
}

type Pending = { order: BillingOrder; kind: 'refund' | 'revoke' };

/**
 * Payments and given months, with what can be done to each: a paid payment can be
 * refunded (through Razorpay) or removed; a given month can be removed.
 */
export function OrdersTable({
  orders,
  showUser = true,
}: {
  orders: BillingOrder[];
  showUser?: boolean;
}) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<Pending | null>(null);

  if (orders.length === 0) return <Empty>No payments yet.</Empty>;

  async function act(order: BillingOrder, kind: Pending['kind'], note: string) {
    await api<BillingOrder>(`/admin/billing/orders/${order.id}/${kind}`, {
      method: 'POST',
      body: { note },
    });
    await queryClient.invalidateQueries({ queryKey: ['admin'] });
  }

  return (
    <>
      <TopFive>
        <table className="stack w-full text-sm">
          <thead className="border-line border-y">
            <tr>
              <th className={th}>When</th>
              {showUser && <th className={th}>User</th>}
              <th className={th}>What</th>
              <th className={th}>Amount</th>
              <th className={th}>State</th>
              <th className={th}>Pro from – to</th>
              <th className={th}>Note</th>
              <th className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {orders.map((order) => {
              const state = stateOf(order);
              const live = order.status === 'paid' && state.label !== 'Ended';
              return (
                <tr key={order.id}>
                  <td data-label="When" className={`${td} whitespace-nowrap`}>
                    {formatDateTime(order.paid_at ?? order.created_at)}
                  </td>
                  {showUser && (
                    <td data-lead className={td}>
                      <Link
                        href={`/users/${order.user_id}`}
                        className="font-medium hover:underline"
                      >
                        {order.user_email}
                      </Link>
                    </td>
                  )}
                  <td data-lead={!showUser || undefined} data-label="What" className={td}>
                    {order.kind === 'grant' ? 'Given by an admin' : 'Payment'}
                    {order.razorpay_url && (
                      <a
                        href={order.razorpay_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-accent-ink ml-2 text-xs hover:underline"
                      >
                        Razorpay ↗
                      </a>
                    )}
                  </td>
                  <td data-label="Amount" className={`${td} tabular-nums`}>
                    {order.kind === 'grant' ? 'Free' : formatMoney(order.amount, order.currency)}
                  </td>
                  <td data-label="State" className={td}>
                    <Badge tone={state.tone}>{state.label}</Badge>
                  </td>
                  <td data-label="Pro from – to" className={`${td} text-ink-2 whitespace-nowrap`}>
                    {order.pro_starts_at && order.pro_ends_at
                      ? `${formatDate(order.pro_starts_at)} – ${formatDate(order.pro_ends_at)}`
                      : '–'}
                  </td>
                  <td data-wide data-label="Note" className={`${td} text-ink-2 max-w-56 min-w-44`}>
                    {order.note ?? '–'}
                  </td>
                  <td data-wide className={`${td} text-right whitespace-nowrap empty:hidden`}>
                    {order.status === 'paid' && order.kind === 'payment' && (
                      <button
                        type="button"
                        onClick={() => setPending({ order, kind: 'refund' })}
                        className="text-bad mr-2 h-9 rounded-lg px-3 text-xs font-medium ring-1 ring-red-200 transition-colors hover:bg-red-50 sm:h-7 sm:px-2.5"
                      >
                        Refund
                      </button>
                    )}
                    {live && (
                      <button
                        type="button"
                        onClick={() => setPending({ order, kind: 'revoke' })}
                        className="text-ink-2 ring-line hover:bg-raised h-9 rounded-lg px-3 text-xs font-medium ring-1 transition-colors sm:h-7 sm:px-2.5"
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TopFive>

      {pending?.kind === 'refund' && (
        <ConfirmAction
          title={`Refund ${formatMoney(pending.order.amount, pending.order.currency)}?`}
          confirmLabel="Refund through Razorpay"
          onConfirm={(note) => act(pending.order, 'refund', note)}
          onClose={() => setPending(null)}
        >
          <p>
            Razorpay sends the full amount back to {pending.order.user_email}. This cannot be
            undone.
          </p>
          <p>
            The Pro this payment bought ends now. Months bought after it move up, so they lose
            nothing else.
          </p>
        </ConfirmAction>
      )}
      {pending?.kind === 'revoke' && (
        <ConfirmAction
          title="Remove this month of Pro?"
          confirmLabel="Remove without refund"
          onConfirm={(note) => act(pending.order, 'revoke', note)}
          onClose={() => setPending(null)}
        >
          <p>
            {pending.order.user_email} loses the Pro this{' '}
            {pending.order.kind === 'grant' ? 'given month' : 'payment'} gave.
            {pending.order.kind === 'payment' && (
              <strong> No money is sent back: use Refund for that.</strong>
            )}
          </p>
        </ConfirmAction>
      )}
    </>
  );
}
