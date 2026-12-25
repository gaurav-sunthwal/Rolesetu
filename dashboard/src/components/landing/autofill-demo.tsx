'use client';

import { Check, RotateCcw, Sparkles, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

const FIELDS = [
  { label: 'Full name', value: 'Priya Sharma' },
  { label: 'Email', value: 'priya@example.com' },
  { label: 'Phone', value: '+91 98765 43210' },
  { label: 'Current company', value: 'Brightloop' },
  { label: 'Notice period', value: '30 days' },
  { label: 'Expected salary', value: '₹12 LPA' },
] as const;

const QUESTION = 'Why do you want to work here?';
const ANSWER =
  'I have spent two years building React apps at Brightloop, and I want to bring that to a product people use every day.';

const FIELD_MS = 130;
const LETTER_MS = 14;
// Long enough to see that the form is empty.
const START_AFTER_MS = 900;

/** Counts up to `total` once `running`, one step every `stepMs`; at once for reduced motion. */
function useCountUp(running: boolean, total: number, stepMs: number): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!running) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setInterval(
      () => setCount((now) => (still ? total : Math.min(total, now + 1))),
      still ? 0 : stepMs,
    );
    return () => window.clearInterval(timer);
  }, [running, total, stepMs]);

  return running ? count : 0;
}

/**
 * A sample application form that fills itself once it is on screen, then again whenever the
 * visitor presses the two buttons the extension adds. Nothing here is a real
 * field and nothing is sent.
 */
export function AutofillDemo() {
  const [round, setRound] = useState(0);
  // A new key starts the form empty again.
  return (
    <DemoForm key={round} playsItself={round === 0} onReset={() => setRound((now) => now + 1)} />
  );
}

function DemoForm({ playsItself, onReset }: { playsItself: boolean; onReset: () => void }) {
  const [filling, setFilling] = useState(false);
  const [writing, setWriting] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const filled = useCountUp(filling, FIELDS.length, FIELD_MS);
  const letters = useCountUp(writing, ANSWER.length, LETTER_MS);
  const formDone = filled === FIELDS.length;
  const answerDone = letters === ANSWER.length;

  useEffect(() => {
    const element = form.current;
    if (!playsItself || !element) return;
    const timers: number[] = [];
    // On a phone the form starts below the screen: it waits to be scrolled to.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        timers.push(
          window.setTimeout(() => setFilling(true), START_AFTER_MS),
          window.setTimeout(
            () => setWriting(true),
            START_AFTER_MS + FIELDS.length * FIELD_MS + 500,
          ),
        );
      },
      { threshold: 0.6 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [playsItself]);

  return (
    <div
      ref={form}
      className="bg-card text-card-foreground overflow-hidden rounded-2xl shadow-2xl shadow-black/30"
    >
      <div className="flex items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <p className="font-medium">Frontend Engineer</p>
          <p className="text-muted-foreground text-sm">Sample application form</p>
        </div>
        {formDone ? (
          <button
            type="button"
            onClick={onReset}
            data-track="demo_restart"
            className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/60 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium outline-none focus-visible:ring-2"
          >
            <RotateCcw aria-hidden className="size-4" />
            Try it yourself
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setFilling(true)}
            data-track="demo_autofill"
            disabled={filling}
            className="bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring/60 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            <Zap aria-hidden className="size-4" />
            Autofill
          </button>
        )}
      </div>

      <div className="p-4 sm:p-6">
        <dl className="grid grid-cols-2 gap-x-3 gap-y-3 sm:gap-x-4">
          {FIELDS.map((field, index) => {
            const done = index < filled;
            return (
              <div key={field.label} className="min-w-0">
                <dt className="text-muted-foreground text-xs">{field.label}</dt>
                <dd
                  className={cn(
                    'mt-1 flex h-10 items-center justify-between gap-1 rounded-lg border px-3 text-sm transition-colors duration-200 motion-reduce:transition-none',
                    done && 'border-primary bg-primary/10',
                  )}
                >
                  <span className="truncate">
                    {done ? <span className="pop-in inline-block">{field.value}</span> : null}
                  </span>
                  {done ? (
                    <Check aria-hidden className="text-primary hidden size-4 shrink-0 sm:block" />
                  ) : null}
                </dd>
              </div>
            );
          })}
        </dl>

        <div className="mt-4">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <p className="text-muted-foreground text-xs">{QUESTION}</p>
            <button
              type="button"
              onClick={() => setWriting(true)}
              data-track="demo_ai"
              disabled={writing}
              className="text-primary focus-visible:ring-ring/60 inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-1 text-sm font-medium outline-none hover:underline focus-visible:ring-2 disabled:no-underline disabled:opacity-60"
            >
              <Sparkles aria-hidden className="size-4" />
              {answerDone ? 'Written' : 'Write with AI'}
            </button>
          </div>
          <p
            className={cn(
              'min-h-28 rounded-lg border p-3 text-sm transition-colors duration-200 motion-reduce:transition-none sm:min-h-24',
              answerDone && 'border-primary bg-primary/10',
            )}
          >
            <span aria-hidden={!answerDone}>{ANSWER.slice(0, letters)}</span>
          </p>
        </div>

        <p role="status" className="text-muted-foreground mt-4 text-sm">
          {formDone
            ? 'Filled in one click. You check it, then press Submit yourself.'
            : 'Press Autofill and watch the form.'}
        </p>
      </div>
    </div>
  );
}
