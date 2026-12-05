'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { trackSetup } from '@/lib/install-events';

const REASONS = [
  { value: 'did_not_work', label: 'It didn’t work on my job site' },
  { value: 'too_many_permissions', label: 'It asked for too many permissions' },
  { value: 'did_not_understand', label: 'I didn’t understand how to use it' },
  { value: 'just_testing', label: 'I was just testing it' },
] as const;

// The API keeps short labels only (60 characters per value).
const NOTE_MAX = 60;

export function UninstallReasons() {
  const [chosen, setChosen] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');

  function choose(reason: string, props: Record<string, string> = {}) {
    trackSetup('uninstall_reason', { reason, ...props });
    setChosen(reason);
  }

  if (chosen) {
    return (
      <div className="mt-6 text-sm" role="status">
        <p className="font-medium">Thank you. That helps us make it better.</p>
        <p className="text-muted-foreground mt-2">
          Changed your mind?{' '}
          <Link href="/" className="text-primary font-medium underline-offset-4 hover:underline">
            Go back to Rolesetu
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-2">
      {REASONS.map((reason) => (
        <Button
          key={reason.value}
          variant="outline"
          className="h-auto justify-start py-2.5 text-left whitespace-normal"
          onClick={() => choose(reason.value)}
        >
          {reason.label}
        </Button>
      ))}
      {writing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const text = note.trim();
            choose('other', text ? { note: text } : {});
          }}
        >
          <Label htmlFor="uninstall-note">
            What should we fix? (optional, no personal details)
          </Label>
          <Input
            id="uninstall-note"
            value={note}
            maxLength={NOTE_MAX}
            autoFocus
            onChange={(event) => setNote(event.target.value)}
          />
          <Button type="submit">Send</Button>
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
    </div>
  );
}
