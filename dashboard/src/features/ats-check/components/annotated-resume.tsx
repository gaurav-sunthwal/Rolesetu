import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

type Tone = 'good' | 'fix' | 'warn';

const DOT: Record<Tone, string> = {
  good: 'bg-success',
  fix: 'bg-destructive',
  warn: 'bg-warning',
};
const MARK: Record<Tone, string> = {
  good: '',
  fix: 'underline decoration-[#d4483f] decoration-wavy decoration-1 underline-offset-[3px]',
  warn: 'underline decoration-[#c98a12] decoration-wavy decoration-1 underline-offset-[3px]',
};

/** A margin note with a hairline leader to the line it is about. Hidden on phones. */
function Note({
  tone,
  side,
  delay,
  children,
}: {
  tone: Tone;
  side: 'left' | 'right';
  delay: number;
  children: ReactNode;
}) {
  return (
    <span
      aria-hidden
      style={{ animationDelay: `${delay}ms` }}
      className={cn(
        'animate-in fade-in fill-mode-both absolute top-1/2 hidden -translate-y-1/2 items-center duration-500 motion-reduce:animate-none sm:flex',
        side === 'right'
          ? 'left-[calc(100%-0.5rem)]'
          : 'right-[calc(100%-0.5rem)] flex-row-reverse',
      )}
    >
      <span className="size-1.5 shrink-0 rounded-[2px] bg-[#1f1b16]/70" />
      <span className="h-px w-12 shrink-0 bg-white/50" />
      <span className="bg-card text-card-foreground flex items-center gap-2 rounded-md border px-2.5 py-1 font-mono text-xs whitespace-nowrap shadow-lg shadow-black/30">
        <span className={cn('size-1.5 shrink-0 rounded-full', DOT[tone])} />
        {children}
      </span>
    </span>
  );
}

function Line({
  tone,
  note,
  side = 'right',
  delay = 0,
  children,
}: {
  tone?: Tone;
  note?: string;
  side?: 'left' | 'right';
  delay?: number;
  children: ReactNode;
}) {
  return (
    <li className="relative flex gap-2">
      <span className="text-[#7b7266]">•</span>
      <span className={tone ? MARK[tone] : undefined}>{children}</span>
      {tone && note ? (
        <Note tone={tone} side={side} delay={delay}>
          {note}
        </Note>
      ) : null}
    </li>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-5 border-b border-[#1f1b16]/15 pb-1 text-[13px] font-semibold">{children}</h3>
  );
}

/**
 * The hero's picture of the product: a resume page marked up the way the
 * report marks it, with the score resting on its corner. Plausible content,
 * and every note is a check the real report makes.
 */
export function AnnotatedResume({
  notesRight = false,
  className,
}: {
  /** Every note on the right, for layouts with something to the page's left. */
  notesRight?: boolean;
  className?: string;
}) {
  return (
    <figure className={cn('relative mx-auto w-full max-w-[440px]', className)}>
      <figcaption className="sr-only">
        An example resume marked up by the ATS check: a bullet without a number, a strong verb, a
        skill that is only listed, and a score of 68 out of 100.
      </figcaption>

      <div className="rounded-md bg-[#f7f4ee] px-7 pt-7 pb-8 text-[12px] leading-[1.55] text-[#1f1b16] shadow-[0_32px_64px_-16px_rgba(0,0,0,0.55)] sm:px-8">
        <p className="text-xl font-semibold tracking-tight">Priya Sharma</p>
        <p className="text-[13px] text-[#5e554a]">Backend Developer</p>
        <p className="mt-1 text-[#7b7266]">priya.sharma@mail.com · +91 98765 43210 · Pune</p>

        <Heading>Experience</Heading>
        <p className="mt-2 flex justify-between gap-3 font-medium">
          <span>Backend Developer, Northwind Logistics</span>
          <span className="shrink-0 font-normal text-[#7b7266]">Jun 2023 – Present</span>
        </p>
        <ul className="mt-1 space-y-1">
          <Line
            tone="good"
            note="Strong verb, real number"
            side={notesRight ? 'right' : 'left'}
            delay={500}
          >
            Built the billing service in Python and FastAPI for 40,000 invoices a month
          </Line>
          <Line tone="fix" note="No number, weak opener" delay={650}>
            Helped with various backend projects and reporting tasks
          </Line>
          <Line>Cut report time from 9s to 1s by indexing orders in PostgreSQL</Line>
        </ul>

        <Heading>Projects</Heading>
        <p className="mt-2 font-medium">Shiplog, a delivery tracker</p>
        <ul className="mt-1">
          <Line>Published 14 REST APIs with public docs and 200 weekly users</Line>
        </ul>

        <Heading>Skills</Heading>
        <p className="relative mt-2">
          Python, FastAPI, PostgreSQL, <span className={MARK.warn}>Docker</span>, Redis
          <Note tone="warn" side="right" delay={800}>
            Docker is only listed
          </Note>
        </p>

        <Heading>Education</Heading>
        <p className="mt-2">B.E. Computer Engineering, 2023</p>
      </div>

      <div className="bg-card text-card-foreground absolute -right-3 -bottom-8 rounded-xl border px-4 py-3 shadow-xl shadow-black/30 sm:-right-10">
        <p className="text-muted-foreground text-xs">ATS score</p>
        <p className="mt-0.5 text-3xl font-medium tabular-nums">
          68<span className="text-muted-foreground text-base">/100</span>
        </p>
        <div className="bg-muted mt-2 h-1 w-28 overflow-hidden rounded-full">
          <div className="bg-primary h-full w-[68%] rounded-full" />
        </div>
        <p className="text-muted-foreground mt-2 text-xs">3 lines to fix</p>
      </div>
    </figure>
  );
}
