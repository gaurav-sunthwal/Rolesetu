'use client';

import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Lock, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { InlineError } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCreateApplication } from '@/features/applications/hooks';
import { getJobFit } from '@/features/career-jobs/api';
import { FIT_META } from '@/features/career-jobs/components/job-card';
import { ScoreBoosts } from '@/features/career-jobs/components/score-boosts';
import { SkillGroup } from '@/features/matches/components/match-result';
import { ScoreArch } from '@/features/matches/components/score-arch';
import { ApiError, errorMessage } from '@/lib/api/client';
import { rememberSignupVia, trackEvent } from '@/features/feature-usage/track';
import { useAuth } from '@/lib/auth-context';
import { SITE } from '@/lib/site';
import { cn } from '@/lib/utils';

/** What the job page knows about the job, from the public API. */
export type PageJob = {
  key: string;
  path: string;
  url: string;
  title: string;
  company: string;
  location: string;
  skills: string[];
};

/** Sign in (or sign up with a resume), then come straight back to this job. */
const loginPath = (path: string) => `/login?next=${encodeURIComponent(path)}`;

/** Counted for admin → Features, and the sign-up that follows is credited to job pages. */
function signInClicked() {
  trackEvent('job_page.signin_click');
  rememberSignupVia('job-page');
}

function useJobFit(key: string) {
  const { user } = useAuth();
  return useQuery({
    // Per user: a sign-out and a different sign-in must not show the last person's score.
    queryKey: ['job-fit', user?.uid, key],
    queryFn: () => getJobFit(key),
    enabled: Boolean(user),
    // No resume yet (409) or the job just left the site (404) will not change on a retry.
    retry: (count, error) =>
      !(error instanceof ApiError && (error.status === 409 || error.status === 404)) && count < 2,
  });
}

/**
 * Signed out: Apply leads to sign-in, which brings the visitor back here with
 * their score. Signed in: opens the company's page and adds the job to their
 * applications (once, however often it is clicked).
 */
export function ApplyButton({ job, className }: { job: PageJob; className?: string }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const fit = useJobFit(job.key);
  const track = useCreateApplication();

  // Crawlers and the first paint get the sign-in link; it is right for most visitors.
  if (loading || !user) {
    return (
      <Button
        size="lg"
        className={className}
        nativeButton={false}
        render={<Link href={loginPath(job.path)} onClick={signInClicked} />}
      >
        Apply
      </Button>
    );
  }

  function recordApply() {
    trackEvent('job_page.apply');
    track.mutate(
      {
        body: {
          role: job.title.slice(0, 160),
          company: job.company.slice(0, 160),
          url: job.url,
          location: job.location.slice(0, 160),
          status: 'applied',
        },
        // The same key as Fresh jobs, so applying from both places adds it once.
        idempotencyKey: `career-job:${fit.data?.id ?? job.key}`,
      },
      {
        onSuccess: () =>
          toast.success('Added to your applications.', {
            action: { label: 'View', onClick: () => router.push('/app/applications') },
          }),
        onError: (error) =>
          toast.error(`The company page opened, but we couldn't track it: ${errorMessage(error)}`),
      },
    );
  }

  return (
    <Button
      size="lg"
      className={className}
      nativeButton={false}
      render={<a href={job.url} target="_blank" rel="noopener nofollow" />}
      onClick={recordApply}
    >
      Apply on company site
      <ExternalLink aria-hidden className="size-4" />
      <span className="sr-only">(opens {job.company}’s careers site)</span>
    </Button>
  );
}

/**
 * Shares the job's public page: the phone's share sheet where there is one,
 * else the link is copied. Whoever opens it sees the job and can sign in for
 * their own score.
 */
export function ShareButton({ job, className }: { job: PageJob; className?: string }) {
  async function share() {
    trackEvent('job_page.share');
    // Chat apps send no referrer, so the tag is what lets admin → Traffic count shared visits.
    const url = `${SITE.url}${job.path}?utm_source=share&utm_medium=job`;
    const title = `${job.title} at ${job.company}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: title, url });
        return;
      } catch (error) {
        // Closing the share sheet is a choice, not a failure.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied. Anyone who opens it sees this job.');
    } catch {
      toast.error(`Couldn't copy the link. Here it is: ${url}`);
    }
  }
  return (
    <Button size="lg" variant="outline" className={className} onClick={() => void share()}>
      <Share2 aria-hidden className="size-4" />
      Share
    </Button>
  );
}

// Kept short, so the card beside the job never needs its own scrollbar.
const CARD = 'bg-card rounded-2xl border p-6 shadow-sm';

/**
 * The visitor's match for this job, beside the job: blurred until they sign in,
 * then their real score. Signing in here is how a visitor becomes a user.
 */
export function JobFitPanel({ job }: { job: PageJob }) {
  const { user, loading } = useAuth();
  if (loading) return <Skeleton className="h-96 rounded-2xl" />;
  if (!user) return <LockedFit job={job} />;
  return <SignedInFit job={job} />;
}

function CardTitle() {
  return <h2 className="text-muted-foreground text-sm font-medium">Your match for this job</h2>;
}

function LockedFit({ job }: { job: PageJob }) {
  const shown = job.skills.length ? job.skills.slice(0, 4) : ['Skill', 'Skill', 'Skill'];
  return (
    <div className={CARD}>
      <CardTitle />
      {/* A stand-in, blurred: only the shape of the result, never a real score. */}
      <div aria-hidden className="pointer-events-none relative mt-4 select-none">
        <div className="blur-[6px]">
          <ScoreArch score={68} className="mx-auto" />
          <ul className="mt-4 divide-y">
            {shown.map((skill, index) => (
              <li key={`${skill}-${index}`} className="flex items-center justify-between py-2">
                <span className="truncate text-sm font-medium">{skill}</span>
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs',
                    ['bg-success/10', 'bg-warning/15', 'bg-destructive/10'][index % 3],
                  )}
                >
                  {['Strong', 'Partial', 'Missing'][index % 3]}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="bg-background/90 flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium shadow-sm">
            <Lock className="size-3.5" />
            Hidden until you sign in
          </span>
        </div>
      </div>
      <p className="mt-5 font-semibold text-balance">See how well your resume matches</p>
      <p className="text-muted-foreground mt-1 text-sm text-pretty">
        Each skill {job.company} asks for, marked strong, partial or missing, with the line from
        your resume that proves it.
      </p>
      <Button
        size="lg"
        className="mt-4 w-full"
        nativeButton={false}
        render={<Link href={loginPath(job.path)} onClick={signInClicked} />}
      >
        Sign in to see my score
      </Button>
      <p className="text-muted-foreground mt-2 text-center text-xs">
        Free. No credits used. You come back to this job.
      </p>
    </div>
  );
}

function SignedInFit({ job }: { job: PageJob }) {
  const fit = useJobFit(job.key);

  if (fit.isPending) return <Skeleton className="h-96 rounded-2xl" />;
  if (fit.isError) {
    if (fit.error instanceof ApiError && fit.error.status === 409) {
      return (
        <div className={CARD}>
          <CardTitle />
          <p className="mt-4 font-semibold">Add your resume to see your score</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Your score is worked out from your resume. Upload it once, then come back to this job.
          </p>
          <Button
            size="lg"
            className="mt-4 w-full"
            nativeButton={false}
            render={<Link href="/app/resume" />}
          >
            Add your resume
          </Button>
        </div>
      );
    }
    return (
      <div className={cn(CARD, 'space-y-3')}>
        <CardTitle />
        <InlineError>Your score didn&apos;t load. {errorMessage(fit.error)}</InlineError>
        <Button variant="outline" onClick={() => void fit.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const scored = fit.data;
  const meta = FIT_META[scored.fit];
  const required = scored.skill_results.filter((s) => s.required);
  const have = required.filter((s) => s.verdict !== 'missing').length;
  return (
    <div className={CARD}>
      <CardTitle />
      {scored.score === null ? (
        <p className="text-muted-foreground mt-4 text-sm">
          This posting names no skills we recognise, so it has no score. Read it to judge yourself.
        </p>
      ) : (
        <ScoreArch score={scored.score} draw className="mx-auto mt-4" />
      )}
      <span
        className={cn(
          'mt-4 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium',
          meta.className,
        )}
      >
        {meta.label}
      </span>
      <p className="mt-2 text-sm">{scored.fit_note}</p>
      {required.length ? (
        <p className="text-muted-foreground mt-2 text-sm">
          {have} of {required.length} required skills on your resume.{' '}
          <a href="#your-match" className="text-primary underline-offset-4 hover:underline">
            See the breakdown
          </a>
        </p>
      ) : null}
      <ApplyButton job={job} className="mt-4 w-full" />
    </div>
  );
}

/**
 * The full breakdown under the job, once signed in: what would raise the score
 * and every skill with its evidence. Too long for the card beside the job.
 */
export function JobFitBreakdown({ job }: { job: PageJob }) {
  const { user } = useAuth();
  const fit = useJobFit(job.key);
  if (!user || !fit.data || fit.data.skill_results.length === 0) return null;
  const scored = fit.data;
  return (
    <section id="your-match" className="scroll-mt-24 border-t border-dashed py-16 sm:py-20">
      <h2 className="text-2xl font-medium tracking-tight">How your resume matches</h2>
      <div className="mt-8 max-w-3xl space-y-8">
        <ScoreBoosts job={scored} />
        <div>
          <SkillGroup
            label="Required skills"
            skills={scored.skill_results.filter((s) => s.required)}
          />
          <SkillGroup
            label="Nice to have"
            skills={scored.skill_results.filter((s) => !s.required)}
          />
        </div>
      </div>
    </section>
  );
}
