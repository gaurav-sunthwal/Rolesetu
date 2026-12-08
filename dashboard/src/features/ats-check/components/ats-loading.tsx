'use client';

import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';

import { cn } from '@/lib/utils';

// The arch from ScoreArch, so the loader turns into the real score in place.
const ARCH = 'M 14 86 A 66 66 0 0 1 146 86';
// Fast enough that a quick check ends near the last step, slow enough to read.
const STEP_MS = 650;

// The report's groups, in the order the check runs them.
const STEPS = [
  { label: 'Impact', note: 'Numbers and results in your bullets' },
  { label: 'Brevity', note: 'Bullet and resume length' },
  { label: 'Style', note: 'Action verbs and repeated words' },
  { label: 'ATS essentials', note: 'Contact details and section headings' },
  { label: 'Skills', note: 'Skills an ATS can find' },
];

// The resume sketch: each line's width, and the step whose mark lands on it.
const LINES: { width: string; kind: 'title' | 'heading' | 'text'; step?: number }[] = [
  { width: '45%', kind: 'title', step: 3 },
  { width: '70%', kind: 'text' },
  { width: '28%', kind: 'heading', step: 3 },
  { width: '92%', kind: 'text', step: 0 },
  { width: '84%', kind: 'text', step: 2 },
  { width: '76%', kind: 'text', step: 1 },
  { width: '30%', kind: 'heading' },
  { width: '88%', kind: 'text', step: 0 },
  { width: '70%', kind: 'text' },
  { width: '95%', kind: 'text', step: 1 },
  { width: '24%', kind: 'heading' },
  { width: '62%', kind: 'text', step: 4 },
  { width: '54%', kind: 'text', step: 4 },
];

const LINE_CLASS = {
  title: 'bg-primary/70 h-2.5',
  heading: 'bg-primary/30 mt-3 h-2',
  text: 'bg-muted-foreground/15 h-1.5',
};

/**
 * Shown while a resume is checked: the score arch searching, the report's groups
 * ticking off and the page being marked up. The steps follow a timer, not the
 * server (the check is one request); the last one waits until the result is in.
 */
export function AtsLoading({ name, className }: { name: string; className?: string }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setStep((current) => Math.min(current + 1, STEPS.length - 1)),
      STEP_MS,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <p className="text-muted-foreground text-sm">
        Reading <span className="text-foreground font-medium">{name}</span> the way an ATS would…
      </p>
      <div className="mt-6 grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="bg-card text-card-foreground rounded-2xl border p-6">
          <div className="relative mx-auto w-44">
            <svg viewBox="0 0 160 100" className="w-full overflow-visible" aria-hidden>
              <path d={ARCH} fill="none" strokeWidth="12" className="stroke-secondary" />
              <path
                d={ARCH}
                fill="none"
                strokeWidth="12"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="18 100"
                className="ats-arch-search stroke-primary"
              />
            </svg>
            <p className="absolute inset-x-0 bottom-1 text-center">
              <span className="text-muted-foreground block text-xs">Scoring</span>
              <span className="text-2xl font-semibold tabular-nums">
                {step + 1}
                <span className="text-muted-foreground text-base font-normal">/{STEPS.length}</span>
              </span>
            </p>
          </div>

          <ol className="mt-6 space-y-3">
            {STEPS.map((item, index) => {
              const done = index < step;
              const active = index === step;
              return (
                <li key={item.label} className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-300',
                      done && 'bg-primary border-primary text-primary-foreground',
                      active && 'border-primary',
                    )}
                  >
                    {done ? (
                      <Check className="pop-in size-3" />
                    ) : active ? (
                      <span className="bg-primary size-2 animate-pulse rounded-full motion-reduce:animate-none" />
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      'text-sm transition-colors duration-300',
                      done || active ? 'text-foreground' : 'text-muted-foreground/60',
                    )}
                  >
                    <span className={active ? 'font-medium' : undefined}>{item.label}</span>
                    {active && (
                      <span className="text-muted-foreground pop-in block text-xs">
                        {item.note}
                      </span>
                    )}
                  </span>
                  <span className="sr-only">
                    {done ? '(done)' : active ? '(checking)' : '(waiting)'}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="bg-card text-card-foreground rounded-2xl border p-6" aria-hidden>
          <div className="relative isolate mx-auto max-w-md overflow-hidden rounded-xl border bg-white p-6 shadow-sm dark:bg-zinc-900">
            <div className="flex flex-col gap-2.5">
              {LINES.map((line, index) => {
                const marked = line.step !== undefined && line.step <= step;
                return (
                  <div key={index} className="flex items-center gap-2">
                    <span
                      className={cn(
                        'rounded-full transition-colors duration-500',
                        marked && line.kind === 'text' ? 'bg-primary/35' : LINE_CLASS[line.kind],
                        marked && line.kind === 'text' && 'h-1.5',
                      )}
                      style={{ width: line.width }}
                    />
                    {marked && (
                      <span className="pop-in bg-primary text-primary-foreground flex size-3.5 shrink-0 items-center justify-center rounded-full">
                        <Check className="size-2.5" strokeWidth={3} />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="resume-scan from-primary/0 via-primary/20 to-primary/0 absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b">
              <div className="bg-primary shadow-primary/60 absolute inset-x-0 bottom-1/2 h-0.5 shadow-[0_0_12px_2px]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
