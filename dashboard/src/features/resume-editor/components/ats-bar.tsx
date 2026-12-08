'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Sparkles } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { verdictOf } from '@/features/ats-check/api';
import { Pill, STATUS } from '@/features/ats-check/components/ats-checker';
import { getResumeAtsCheck } from '@/features/resume-editor/api';
import { cn } from '@/lib/utils';

export const atsKey = ['resume-editor', 'ats'] as const;

/**
 * The saved resume's ATS score above the editor, with one button that asks the
 * assistant to fix everything it can. Saving refreshes the score.
 */
export function AtsBar({ unsaved, onFixAll }: { unsaved: boolean; onFixAll: () => void }) {
  const ats = useQuery({
    queryKey: atsKey,
    queryFn: getResumeAtsCheck,
    staleTime: Infinity,
    retry: false,
  });
  const [open, setOpen] = useState(false);

  // The editor works without it, so a failed check stays out of the way.
  if (ats.isError) return null;
  if (!ats.data) {
    return (
      <div className="bg-card h-16 animate-pulse rounded-lg border motion-reduce:animate-none" />
    );
  }

  const { score, checks } = ats.data;
  const problems = checks.filter((item) => item.status !== 'pass');

  return (
    <section aria-label="ATS check" className="bg-card rounded-lg border">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        <p className="flex items-baseline gap-2">
          <span className="font-mono text-2xl font-medium tabular-nums">{score}</span>
          <span className="text-muted-foreground font-mono text-xs tabular-nums">/100 ATS</span>
        </p>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{verdictOf(score)}</p>
          <p className="text-muted-foreground text-xs">
            {unsaved
              ? 'Score of your saved resume. Save to update it'
              : problems.length
                ? `${problems.length} of ${checks.length} checks to fix`
                : 'Every check passed'}
          </p>
        </div>
        {problems.length ? (
          <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide checks' : 'See checks'}
            <ChevronDown className={cn('transition-transform', open && 'rotate-180')} />
          </Button>
        ) : null}
        {problems.length ? (
          <Button size="sm" onClick={onFixAll}>
            <Sparkles />
            Fix all with AI
            <span className="text-primary-foreground/70 font-mono text-xs">1 credit</span>
          </Button>
        ) : null}
      </div>
      {open ? (
        <ul className="grid gap-x-6 border-t px-2 py-2 sm:grid-cols-2">
          {problems.map((item) => {
            const { Icon, icon } = STATUS[item.status];
            return (
              <li key={item.key} className="flex gap-3 rounded-lg px-2 py-2 text-sm">
                <Icon className={cn('mt-0.5 size-4 shrink-0', icon)} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="flex items-start justify-between gap-2">
                    {item.label}
                    <Pill item={item} />
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-xs text-pretty">{item.detail}</p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
