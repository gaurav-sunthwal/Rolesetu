'use client';

import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, errorMessage } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type Reason = NonNullable<components['schemas']['UnsubscribeWrite']['reason']>;

const REASONS: { value: Reason; label: string }[] = [
  { value: 'too_many', label: 'I don’t want an email every day' },
  { value: 'not_relevant', label: 'The jobs didn’t fit me' },
  { value: 'low_scores', label: 'The match scores were too low' },
  { value: 'found_job', label: 'I found a job' },
];

// The API keeps notes up to 200 characters.
const NOTE_MAX = 200;

function unsubscribe(token: string, reason?: Reason, note?: string) {
  return api.post('/public/job-alerts/unsubscribe', { token, reason, note });
}

export function UnsubscribeReasons() {
  const token = useSearchParams().get('t') ?? '';
  const stop = useMutation({ mutationFn: () => unsubscribe(token) });
  const why = useMutation({
    mutationFn: ({ reason, note }: { reason: Reason; note?: string }) =>
      unsubscribe(token, reason, note),
  });
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');

  const { mutate } = stop;
  // Unsubscribing happens on open; the reason below is optional.
  useEffect(() => {
    if (token) mutate();
  }, [token, mutate]);

  if (!token || stop.isError) {
    return (
      <div role="alert">
        <h1 className="text-2xl font-medium tracking-[-0.03em]">That link didn’t work</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          {token ? errorMessage(stop.error) : 'This unsubscribe link is not valid.'} Open the link
          from the email again, or reply to the email and we’ll stop it for you.
        </p>
        {token && (
          <Button className="mt-4" onClick={() => stop.mutate()}>
            Try again
          </Button>
        )}
      </div>
    );
  }

  if (!stop.isSuccess) {
    return (
      <p className="text-muted-foreground text-sm" role="status">
        Stopping the daily job email…
      </p>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-medium tracking-[-0.03em]">You won’t get the job email again</h1>
      {why.isSuccess ? (
        <div className="mt-6 text-sm" role="status">
          <p className="font-medium">Thank you. That helps us make it better.</p>
          <p className="text-muted-foreground mt-2">
            Your fresh jobs are still on{' '}
            <Link
              href="/app/jobs"
              className="text-primary font-medium underline-offset-4 hover:underline"
            >
              Rolesetu
            </Link>
            .
          </p>
        </div>
      ) : (
        <>
          <p className="text-muted-foreground mt-1 text-sm">
            Your account is untouched. One click tells us why:
          </p>
          <div className="mt-6 flex flex-col gap-2">
            {REASONS.map((reason) => (
              <Button
                key={reason.value}
                variant="outline"
                className="h-auto justify-start py-2.5 text-left whitespace-normal"
                disabled={why.isPending}
                onClick={() => why.mutate({ reason: reason.value })}
              >
                {reason.label}
              </Button>
            ))}
            {writing ? (
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  why.mutate({ reason: 'other', note: note.trim() || undefined });
                }}
              >
                <Label htmlFor="unsubscribe-note">What should we change? (optional)</Label>
                <Input
                  id="unsubscribe-note"
                  value={note}
                  maxLength={NOTE_MAX}
                  autoFocus
                  onChange={(event) => setNote(event.target.value)}
                />
                <Button type="submit" disabled={why.isPending}>
                  Send
                </Button>
              </form>
            ) : (
              <Button
                variant="outline"
                className="h-auto justify-start py-2.5 text-left whitespace-normal"
                onClick={() => setWriting(true)}
              >
                Something else
              </Button>
            )}
            {why.isError && (
              <p className="text-destructive text-sm" role="alert">
                {errorMessage(why.error)}
              </p>
            )}
          </div>
        </>
      )}
    </>
  );
}
