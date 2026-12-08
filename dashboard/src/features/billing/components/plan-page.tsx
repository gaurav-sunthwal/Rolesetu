'use client';

import { Crown, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/app/confirm-dialog';

import { PlanComparison } from '@/components/pricing/plan-comparison';
import { SectionCard } from '@/components/app/section-card';
import { ErrorState } from '@/components/app/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { PRICE } from '@/content/pricing';
import { ReferralPanel } from '@/features/billing/components/referral-panel';
import { money, UpgradeButton } from '@/features/billing/components/upgrade-button';
import { CreditsMeter } from '@/features/billing/credits';
import { useCancelAutopay, usePlan } from '@/features/billing/hooks';
import { track } from '@/features/billing/api';
import type { Autopay, Plan } from '@/lib/api/types';
import { errorMessage } from '@/lib/api/client';
import { formatDate } from '@/lib/format';

export function PlanPage() {
  const plan = usePlan();
  // Once per visit: someone reached the plan page.
  useEffect(() => {
    track('plan_viewed');
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.75rem] leading-tight font-semibold">Plan & invites</h1>
        <p className="text-muted-foreground max-w-2xl text-sm">
          Rolesetu is free to use. Pro adds far more AI for an active job hunt, and inviting a
          friend makes your first Pro month cheaper.
        </p>
      </header>

      {plan.isPending ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-40 rounded-lg" />
          <Skeleton className="h-40 rounded-lg" />
        </div>
      ) : plan.isError ? (
        <SectionCard>
          <ErrorState error={plan.error} onRetry={() => void plan.refetch()} />
        </SectionCard>
      ) : (
        <PlanBody plan={plan.data} />
      )}
    </div>
  );
}

/** Autopay as it stands, with a way to stop it. */
function AutopayStatus({ autopay, paidUntil }: { autopay: Autopay; paidUntil: string | null }) {
  const cancel = useCancelAutopay();
  const [confirming, setConfirming] = useState(false);
  const amount = money(autopay.amount, autopay.currency);

  const line = autopay.on
    ? autopay.next_charge_at
      ? `Autopay is on. Next charge ${amount} on ${formatDate(autopay.next_charge_at)}.`
      : `Autopay is on: ${amount} every month.`
    : autopay.status === 'pending'
      ? 'Your last autopay payment did not go through. Razorpay is trying again.'
      : autopay.status === 'halted'
        ? 'Autopay stopped after payments failed. Start it again to keep Pro.'
        : autopay.cancel_at_cycle_end && paidUntil
          ? `Autopay is cancelled. Pro runs until ${formatDate(paidUntil)}.`
          : 'Autopay is off.';

  return (
    <div className="mt-4 rounded-lg border px-4 py-3 text-sm">
      <p
        className={
          autopay.status === 'pending' || autopay.status === 'halted'
            ? 'text-destructive'
            : undefined
        }
      >
        {line}
      </p>
      {autopay.on ? (
        <>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="text-muted-foreground hover:text-foreground mt-2 text-xs underline underline-offset-4"
          >
            Cancel autopay
          </button>
          <ConfirmDialog
            open={confirming}
            onOpenChange={setConfirming}
            title="Cancel autopay?"
            description={
              paidUntil
                ? `You won't be charged again. Pro keeps running until ${formatDate(paidUntil)}, then you're back on Free.`
                : "You won't be charged again."
            }
            confirmLabel="Cancel autopay"
            pending={cancel.isPending}
            onConfirm={() =>
              cancel.mutate(undefined, {
                onSuccess: () => {
                  setConfirming(false);
                  toast.success('Autopay cancelled. You will not be charged again.');
                },
                onError: (error) => toast.error(errorMessage(error)),
              })
            }
          />
        </>
      ) : null}
    </div>
  );
}

function PlanBody({ plan }: { plan: Plan }) {
  const isPro = plan.plan === 'pro';
  const price = money(plan.price.amount, plan.price.currency);
  const wasPrice = plan.referral_price ? `${PRICE.currency}${PRICE.pro}` : undefined;
  const autopay = plan.autopay;
  const autopayOn = Boolean(autopay?.on);

  const upgrade = plan.payments_enabled ? (
    autopayOn ? null : (
      <UpgradeButton
        size="lg"
        oneTimeLink={!plan.renew_from}
        label={isPro ? `Turn on autopay · ${price}/month` : `Start autopay · ${price}/month`}
      />
    )
  ) : (
    <Button size="lg" disabled>
      Payments open soon
    </Button>
  );

  return (
    <>
      <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
        <SectionCard>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-muted-foreground text-sm">Your plan</p>
              <p className="mt-1 flex items-center gap-2 text-2xl font-semibold">
                {isPro ? <Crown className="text-primary size-6" aria-hidden /> : null}
                {isPro ? 'Pro' : 'Free'}
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                {isPro && plan.pro_until
                  ? autopayOn
                    ? `Renews automatically. Paid until ${formatDate(plan.pro_until)}.`
                    : `Active until ${formatDate(plan.pro_until)}. It does not renew by itself.`
                  : 'Free forever. Upgrade any time for more AI.'}
              </p>
            </div>
            <Badge variant={isPro ? 'default' : 'secondary'}>{isPro ? 'Pro' : 'Free'}</Badge>
          </div>
          <div className="mt-5">
            <CreditsMeter />
          </div>
        </SectionCard>

        <SectionCard
          className={
            plan.referral_price ? 'border-success/40 bg-success/5 rounded-xl border p-5' : undefined
          }
        >
          <p className="text-muted-foreground text-sm">
            {isPro ? 'Your next month' : 'Pro costs you'}
          </p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums">{price}</span>
            {wasPrice ? (
              <span className="text-muted-foreground line-through">{wasPrice}</span>
            ) : null}
            <span className="text-muted-foreground text-sm">/ month</span>
          </p>
          {isPro ? null : (
            <p className="text-muted-foreground mt-1 text-sm">
              {plan.referral_price
                ? `A friend you invited unlocked ${price} for your first month.`
                : `Your first month is ${PRICE.currency}${PRICE.referral} when you bring a friend.`}
            </p>
          )}
          {autopay ? <AutopayStatus autopay={autopay} paidUntil={plan.pro_until} /> : null}
          {upgrade ? (
            <div className="mt-5 flex flex-col gap-2 [&>button:first-child]:w-full">{upgrade}</div>
          ) : null}
          <p className="text-muted-foreground mt-3 flex items-center gap-1.5 text-xs">
            <ShieldCheck className="size-3.5" aria-hidden />
            Autopay with UPI or card, by Razorpay. Cancel any time; your paid month keeps running.
          </p>
        </SectionCard>
      </div>

      <section aria-labelledby="compare-plans" className="flex flex-col gap-4">
        <h2 id="compare-plans" className="text-lg font-semibold">
          Free and Pro
        </h2>
        <PlanComparison
          currentPlan={isPro ? 'pro' : 'free'}
          proPrice={price}
          proWasPrice={wasPrice}
          freeAction={
            <Button variant="outline" size="lg" disabled>
              {isPro ? 'Included in Pro' : 'Your plan'}
            </Button>
          }
          proAction={upgrade}
        />
      </section>

      <ReferralPanel />

      {plan.payments.length > 0 ? (
        <SectionCard title="Payments">
          <ul className="divide-y rounded-lg border text-sm">
            {plan.payments.map((payment) => (
              <li
                key={payment.paid_at}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <span className="font-medium">{money(payment.amount, payment.currency)}</span>
                <span className="text-muted-foreground">
                  Paid {formatDate(payment.paid_at)} · Pro {formatDate(payment.pro_starts_at)} to{' '}
                  {formatDate(payment.pro_ends_at)}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </>
  );
}
