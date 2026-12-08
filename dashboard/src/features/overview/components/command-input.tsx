'use client';

import { ScanSearch } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { savePendingJob } from '@/features/preview/pending-job';
import { cn } from '@/lib/utils';

const link = z.url();

/** Paste a job link, press Check: the check page picks it up and scores it. */
export function CommandInput({ className }: { className?: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const [error, setError] = useState(false);

  // Cmd/Ctrl+K jumps here from anywhere on the page.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = input.current?.value.trim() ?? '';
    if (!link.safeParse(url).success) {
      setError(true);
      return;
    }
    savePendingJob(url);
    router.push('/app/check');
  }

  return (
    <form onSubmit={submit} className={cn('min-w-0', className)}>
      <div
        className={cn(
          'bg-card ring-border focus-within:ring-ring flex h-11 items-center gap-2 rounded-lg pr-1.5 pl-3 ring-1 transition-shadow duration-150 focus-within:ring-2',
          error && 'ring-destructive',
        )}
      >
        <ScanSearch className="text-muted-foreground size-4 shrink-0" aria-hidden />
        <label htmlFor="command-job-link" className="sr-only">
          Job link
        </label>
        <input
          ref={input}
          id="command-job-link"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="Paste a job link to check your fit"
          aria-invalid={error}
          aria-describedby={error ? errorId : undefined}
          onChange={() => setError(false)}
          className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        <kbd className="text-muted-foreground bg-muted hidden rounded-md px-1.5 py-0.5 font-mono text-xs sm:inline">
          ⌘K
        </kbd>
        <Button type="submit" size="sm">
          Check
        </Button>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-destructive mt-1.5 text-sm">
          Enter the full link, starting with https://
        </p>
      ) : null}
    </form>
  );
}
