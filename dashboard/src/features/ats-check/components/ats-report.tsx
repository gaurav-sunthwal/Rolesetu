'use client';

import { useMutation } from '@tanstack/react-query';
import { ArrowRight, CircleAlert, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ATS_CHECKER_PATH } from '@/content/marketing';
import {
  type AtsCheck,
  type AtsInput,
  type AtsItem,
  runAtsCheck,
  verdictOf,
} from '@/features/ats-check/api';
import { AtsForm, Pill, STATUS } from '@/features/ats-check/components/ats-checker';
import {
  clearPendingResume,
  FIX_ATS_PATH,
  keepForSignup,
  peekPendingResume,
} from '@/features/ats-check/pending';
import { AtsLimitDialog } from '@/features/ats-check/components/limit-dialog';
import { rememberSignupVia, trackEvent } from '@/features/feature-usage/track';
import { ScoreArch } from '@/features/matches/components/score-arch';
import { bandOf } from '@/features/matches/score';
import { ApiError, errorMessage } from '@/lib/api/client';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/utils';

const PANEL = 'bg-card text-card-foreground rounded-2xl border';
const GROUPS: { key: AtsItem['group']; label: string }[] = [
  { key: 'impact', label: 'Impact' },
  { key: 'brevity', label: 'Brevity' },
  { key: 'style', label: 'Style' },
  { key: 'essentials', label: 'ATS essentials' },
  { key: 'skills', label: 'Skills' },
];

function nameOf(input: AtsInput | undefined): string {
  return input && 'file' in input ? input.file.name : 'Your pasted resume';
}

/**
 * The report page: checks the resume handed over from the upload, then shows
 * the score beside the selected check. Opened directly (or reloaded, which
 * forgets the file), it asks for a resume.
 */
export function AtsReportPage() {
  const { user, loading } = useAuth();
  const [limitOpen, setLimitOpen] = useState(false);
  const check = useMutation({
    // Signed in, the check counts against the account (Free 5 a day, Pro 50).
    mutationFn: (input: AtsInput) => runAtsCheck(input, Boolean(user)),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 402) setLimitOpen(true);
    },
  });
  const started = useRef(false);

  useEffect(() => {
    // Once only, even when React runs effects twice in development, and only once
    // we know whether the visitor is signed in, which decides whose check it is.
    if (started.current || loading) return;
    started.current = true;
    const pending = peekPendingResume();
    clearPendingResume();
    if (pending) check.mutate(pending);
  }, [check, loading]);

  const name = nameOf(check.variables);

  if (check.isPending) {
    return (
      <div role="status" aria-busy="true">
        <p className="text-muted-foreground text-sm">Reading {name}…</p>
        <div className="mt-6 grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <div className={cn(PANEL, 'space-y-4 p-6')}>
            <Skeleton className="mx-auto size-32 rounded-full" />
            {['80%', '66%', '74%', '58%', '70%', '62%'].map((width) => (
              <Skeleton key={width} className="h-5" style={{ width }} />
            ))}
          </div>
          <div className={cn(PANEL, 'space-y-4 p-6')}>
            <Skeleton className="h-7 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-16 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (check.data) {
    const input = check.variables;
    const file = input && 'file' in input ? input.file : null;
    return <Report result={check.data} name={name} file={file} />;
  }

  return (
    <div className="mx-auto max-w-xl">
      {check.isError ? (
        <div role="alert" className={cn(PANEL, 'mb-6 flex gap-3 p-5')}>
          <CircleAlert className="text-destructive mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-medium">We couldn&apos;t check that resume</p>
            <p className="text-muted-foreground mt-1 text-sm">{errorMessage(check.error)}</p>
          </div>
        </div>
      ) : (
        <p className="text-muted-foreground mb-6 text-center text-sm">
          Upload your resume to see its ATS score.
        </p>
      )}
      <AtsForm idPrefix="report" onPick={(input) => check.mutate(input)} />
      <AtsLimitDialog open={limitOpen} onOpenChange={setLimitOpen} signedIn={Boolean(user)} />
    </div>
  );
}

function Report({ result, name, file }: { result: AtsCheck; name: string; file: File | null }) {
  const { user } = useAuth();
  // Signed in: the editor fixes the saved resume. Otherwise sign-up keeps this
  // file as their resume and then opens the editor on it.
  const fixHref = user ? FIX_ATS_PATH : '/login';
  const keep = () => {
    if (user) return;
    keepForSignup(file);
    trackEvent('ats.signup_click');
    rememberSignupVia('ats-checker');
  };
  const band = bandOf(result.score);
  const problems = result.checks.filter((item) => item.status !== 'pass');
  const [selected, setSelected] = useState(problems[0]?.key ?? result.checks[0]?.key);
  const open = result.checks.find((item) => item.key === selected);
  const detail = useRef<HTMLElement>(null);

  function choose(key: string) {
    setSelected(key);
    // On one column the details sit below the list, so bring them into view.
    if (window.matchMedia('(max-width: 1023px)').matches) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      detail.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
    }
  }
  const proven = result.skills.filter((skill) => skill.proven);
  const listed = result.skills.filter((skill) => !skill.proven);

  return (
    <div className="animate-in fade-in duration-300 motion-reduce:animate-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground min-w-0 truncate text-sm">{name}</p>
        <Button variant="outline" nativeButton={false} render={<Link href={ATS_CHECKER_PATH} />}>
          Check another resume
        </Button>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <aside className={cn(PANEL, 'lg:sticky lg:top-20')}>
          <div className="flex flex-col items-center px-6 pt-8 pb-6 text-center">
            <ScoreArch score={result.score} draw />
            <p className={cn('mt-4 text-xl font-semibold tracking-tight', band.text)}>
              {verdictOf(result.score)}
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              {problems.length === 0
                ? 'Every check passed'
                : `${problems.length} of ${result.checks.length} checks to fix`}
            </p>
            {problems.length > 0 ? (
              <Button
                nativeButton={false}
                render={<Link href={fixHref} onClick={keep} />}
                className="mt-5 h-auto min-h-11 w-full px-5 py-2.5 whitespace-normal"
              >
                <Sparkles />
                {user ? 'Fix my saved resume with AI' : `Fix all ${problems.length} in one click`}
              </Button>
            ) : null}
            {problems.length > 0 && !user ? (
              <p className="text-muted-foreground mt-2 text-xs">
                Free account. Your fixes keep your PDF&apos;s own layout
              </p>
            ) : null}
          </div>
          <div className="border-t p-2">
            {GROUPS.map((group) => {
              const items = result.checks.filter((item) => item.group === group.key);
              if (!items.length) return null;
              const earned = items.reduce((sum, item) => sum + item.points, 0);
              const worth = items.reduce((sum, item) => sum + item.max_points, 0);
              return (
                <section key={group.key} aria-labelledby={`ats-group-${group.key}`}>
                  <h3
                    id={`ats-group-${group.key}`}
                    className="text-muted-foreground flex items-baseline justify-between px-3 pt-4 pb-1 text-xs"
                  >
                    {group.label}
                    <span className="font-mono tabular-nums">
                      {earned}/{worth}
                    </span>
                  </h3>
                  <ul>
                    {items.map((item) => {
                      const { Icon, icon } = STATUS[item.status];
                      const active = item.key === selected;
                      return (
                        <li key={item.key}>
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() => choose(item.key)}
                            className={cn(
                              'focus-visible:ring-ring/60 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-2',
                              active ? 'bg-muted' : 'hover:bg-muted/60',
                            )}
                          >
                            <Icon className={cn('size-4 shrink-0', icon)} aria-hidden />
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            <Pill item={item} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </aside>

        <div className="min-w-0 space-y-6">
          {open ? (
            <section
              ref={detail}
              className={cn(PANEL, 'scroll-mt-20 p-6')}
              aria-live="polite"
              aria-labelledby="ats-open"
            >
              <div className="flex items-start justify-between gap-4">
                <h2 id="ats-open" className="text-lg font-medium tracking-tight">
                  {open.label}
                </h2>
                <Pill item={open} />
              </div>
              <p className="text-muted-foreground mt-2 text-sm">{open.detail}</p>
              {open.fix ? (
                <div className="mt-5">
                  <h3 className="text-sm font-medium">How to fix it</h3>
                  <p className="mt-1 text-sm text-pretty">{open.fix}</p>
                  <Link
                    href={fixHref}
                    onClick={keep}
                    className="text-primary mt-3 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
                  >
                    <Sparkles className="size-4" />
                    Fix this with AI
                  </Link>
                </div>
              ) : (
                <p className="text-success mt-5 text-sm">Nothing to change here.</p>
              )}
              {open.examples.length ? (
                <div className="mt-5">
                  <h3 className="text-sm font-medium">On your resume</h3>
                  <ul className="mt-2 space-y-2">
                    {open.examples.map((line) => (
                      <li
                        key={line}
                        className="rounded-md bg-[#f7f4ee] px-4 py-2.5 text-sm text-[#1f1b16]"
                      >
                        <span className="underline decoration-[#d4483f] decoration-wavy decoration-1 underline-offset-[3px]">
                          {line}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="bg-primary/5 border-primary/20 rounded-2xl border p-6">
            <p className="font-medium">
              {problems.length > 0
                ? 'Our AI editor rewrites the weak lines in seconds'
                : 'Your resume reads well. Now see how it matches real jobs'}
            </p>
            <p className="text-muted-foreground mt-1 text-sm text-pretty">
              {problems.length > 0
                ? 'It fixes verbs, duties, long bullets and filler in your own PDF, asks you for the numbers only you know, and never makes any up. Then every job you open gets a match score against the fixed resume.'
                : 'Fresh jobs matched to your resume every day, a resume tailored to each one, and one-click autofill on LinkedIn, Naukri and Indeed.'}
            </p>
            <Button
              nativeButton={false}
              render={
                <Link href={problems.length ? fixHref : user ? '/app' : '/login'} onClick={keep} />
              }
              className="mt-4 h-auto min-h-11 w-full px-5 py-2.5 whitespace-normal sm:w-auto"
            >
              {user
                ? problems.length
                  ? 'Open the editor'
                  : 'Open my dashboard'
                : 'Sign up free and fix it'}
              <ArrowRight />
            </Button>
          </section>

          {result.skills.length ? (
            <section className={cn(PANEL, 'p-6')}>
              <h2 className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-medium">
                Skills an ATS will find
                <span className="text-muted-foreground font-mono text-xs font-normal tabular-nums">
                  {proven.length} shown in use · {listed.length} only listed
                </span>
              </h2>
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {[...proven, ...listed].map((skill) => (
                  <li
                    key={skill.name}
                    title={
                      skill.proven
                        ? `${skill.evidence_label}: ${skill.evidence_text}`
                        : 'Only in your skills list'
                    }
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-xs',
                      skill.proven ? 'border-success/30' : 'text-muted-foreground border-dashed',
                    )}
                  >
                    {skill.name}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
