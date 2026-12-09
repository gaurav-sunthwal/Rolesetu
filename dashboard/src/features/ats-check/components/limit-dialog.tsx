'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FREE_CHECKS_PER_DAY, PRO_CHECKS_PER_DAY } from '@/features/ats-check/api';
import { UpgradeButton } from '@/features/billing/components/upgrade-button';
import { rememberSignupVia, trackEvent } from '@/features/feature-usage/track';

const PRO_GETS = [
  `${PRO_CHECKS_PER_DAY} ATS checks a day instead of ${FREE_CHECKS_PER_DAY}`,
  '400 AI credits a month for tailoring and “Fix all with AI” (Free has 30)',
  '30 days for ₹199',
];

/**
 * Shown when the day's free ATS checks are used up. Signed out: sign up free for
 * 5 more a day (or go Pro after). Signed in on Free: upgrade to Pro, here and now.
 */
export function AtsLimitDialog({
  open,
  onOpenChange,
  signedIn,
  message,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  signedIn: boolean;
  /** The API's reason, when it gave one: a resume's own limit isn't reset by signing up. */
  message?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>You&apos;ve used today&apos;s {FREE_CHECKS_PER_DAY} free checks</DialogTitle>
          <DialogDescription>
            {message ??
              (signedIn
                ? `Go Pro to keep checking today, or come back tomorrow for ${FREE_CHECKS_PER_DAY} more.`
                : `Sign up free for ${FREE_CHECKS_PER_DAY} more checks every day, or go Pro for ${PRO_CHECKS_PER_DAY} a day.`)}
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-2 text-sm">
          {PRO_GETS.map((line) => (
            <li key={line} className="flex gap-2">
              <Check aria-hidden className="text-success mt-0.5 size-4 shrink-0" />
              {line}
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2 pt-2">
          {signedIn ? (
            <UpgradeButton size="lg" className="w-full" label="Go Pro · ₹199 for 30 days" />
          ) : (
            <Button
              size="lg"
              className="w-full"
              nativeButton={false}
              render={
                <Link
                  href="/login"
                  onClick={() => {
                    trackEvent('ats.signup_click');
                    rememberSignupVia('ats-checker');
                  }}
                />
              }
            >
              Sign up free
            </Button>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {signedIn ? 'Come back tomorrow' : 'Not now'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
