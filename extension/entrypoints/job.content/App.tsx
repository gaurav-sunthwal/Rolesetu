import { useCallback, useEffect, useRef, useState } from 'react';
import type { ContentScriptContext } from '#imports';

import { hasApplicationForm } from '@/lib/autofill/fields';
import {
  asTemplate,
  contextOf,
  fill,
  type JobNames,
  planAutofill,
  type Suggestion,
  unansweredQuestions,
  writtenQuestions,
} from '@/lib/autofill/fill';
import { type Learned, watchAnswers } from '@/lib/autofill/learn';
import { getSiteProfile, mergeSiteAnswers, saveSiteProfile } from '@/lib/autofill/site-profiles';
import { type AiRequest, type AiResult, attachSaveButtons } from '@/lib/autofill/save-button';
import { track, track as trackUsage, trackOnce } from '@/lib/analytics';
import { detectJob } from '@/lib/job-detect';
import { projectedScore } from '@/lib/projected-score';
import { sameJob } from '@/lib/same-job';
import { whenSettled } from '@/lib/settled';
import { SETUP_PATH, shareLink } from '@/lib/config';
import { accessKey } from '@/lib/storage';
import { Mark } from '@/lib/mark';
import {
  ask,
  type AutofillData,
  type DetectedJob,
  type JobPreview,
  type KeywordCheck,
  type LearnedAnswerRead,
  type Match,
  type PendingApply,
  type SkillResult,
  type Tailored,
  type TailorRequest,
  type TrackedJob,
} from '@/lib/messages';

import { type PillState, removeApplyPills, setPillText, showApplyPills } from './apply-pill';
import { applyActionOf, PENDING_FOR_MS, watchForConfirmation } from './apply-tracking';
import { ReviewAsk } from './ReviewAsk';

type Phase =
  | { name: 'looking' }
  | { name: 'no-job' }
  | { name: 'disconnected' }
  | { name: 'previewing'; job: DetectedJob }
  | { name: 'preview'; job: DetectedJob; preview: JobPreview }
  | { name: 'scoring'; job: DetectedJob; startedAt: number }
  | { name: 'ready'; job: DetectedJob; match: Match }
  | { name: 'error'; message: string };

const DETECT_ATTEMPTS = 6;
const DETECT_EVERY_MS = 700;
const VERDICT = {
  strong: { label: 'Strong', color: 'var(--good)' },
  partial: { label: 'Partial', color: 'var(--warn)' },
  missing: { label: 'Missing', color: 'var(--bad)' },
} as const;

function bandOf(score: number) {
  if (score >= 75) return { label: 'Strong fit', color: 'var(--good)' };
  if (score >= 50) return { label: 'Worth a shot', color: 'var(--brand)' };
  return { label: 'A stretch', color: 'var(--warn)' };
}

function bandColor(score: number): string {
  // The pill sits in the host page, outside our styles, so it needs real colours.
  if (score >= 75) return '#1f9d55';
  if (score >= 50) return '#2f5fe0';
  return '#d98a00';
}

const TICK_MS = 100;

function checkingLabel(startedAt: number): string {
  const seconds = Math.max(Date.now() - startedAt, 0) / 1000;
  return `Checking your fit… ${seconds.toFixed(1)}s`;
}

/** "Checking your fit… 1.4s", counting up while the score is worked out. */
function CheckingFit({ startedAt }: { startedAt: number }) {
  const [label, setLabel] = useState(() => checkingLabel(startedAt));
  useEffect(() => {
    const timer = window.setInterval(() => setLabel(checkingLabel(startedAt)), TICK_MS);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  return <>{label}</>;
}

function pillFor(phase: Phase): PillState {
  if (phase.name === 'scoring') return { text: checkingLabel(phase.startedAt), color: '#9aa0ac' };
  if (phase.name === 'preview') return { text: 'See your match score', color: '#2f5fe0' };
  if (phase.name !== 'ready') return null;
  const score = phase.match.score ?? 0;
  // Falling short on experience is said on the button itself: it matters more
  // than the band, and it is the thing most easily overlooked.
  const short = experienceGap(phase.match);
  return {
    text: short ? `${score}% match · ${short}` : `${score}% match · ${bandOf(score).label}`,
    color: short ? '#d98a00' : bandColor(score),
  };
}

function yearsLabel(value: number, orMore = false): string {
  const plus = orMore ? '+' : '';
  if (value > 0 && value < 1) return `${Math.round(value * 12)}${plus} mo`;
  return `${value}${plus} yr${value === 1 ? '' : 's'}`;
}

/** "Needs 5+ yrs" when the job asks for more experience than the profile shows. */
function experienceGap(match: Match): string | null {
  const experience = match.experience;
  if (!experience || experience.required_min === null) return null;
  if (experience.status !== 'short' && experience.status !== 'well_short') return null;
  return `Needs ${yearsLabel(experience.required_min, true)}`;
}

const EXPERIENCE_TITLE = {
  meets: 'Experience: you meet it',
  open_to_freshers: 'Experience: open to freshers',
  short: 'Experience: slightly short',
  well_short: 'Experience: well short',
  not_stated: 'Experience: not stated',
} as const;

const LIMIT_TITLE: Record<Match['limits'][number]['kind'], string> = {
  experience: 'Not enough experience',
  field: 'Not your role',
  must_have: 'Missing a must-have',
  thin: 'Too little to be sure',
};

// After a click in a results list, the new job is read once the page has been
// still this long, and at most this long after the click however busy the page
// stays (LinkedIn keeps changing small things, so the limit is what usually decides).
const SETTLE_MS = 400;
const LOOK_EVERY_MS = 1200;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Pages often fill in after load, so look a few times before giving up. */
async function findJob(strict: boolean): Promise<DetectedJob | null> {
  for (let attempt = 0; attempt < DETECT_ATTEMPTS; attempt += 1) {
    const job = detectJob(document, window.location.href, strict);
    if (job) return job;
    // Career pages often embed their job board in a frame (slice uses Kula): the
    // job is there, not on this page, so the frames are asked for it.
    const framed = await jobInFrames(strict);
    if (framed) return framed;
    await wait(DETECT_EVERY_MS);
  }
  return null;
}

/**
 * The job this page's form is for, read from somewhere else: the page around this
 * frame when the form is embedded (Greenhouse, Lever), or a frame of this page.
 */
function jobAroundForm(): Promise<DetectedJob | null> {
  // Asked once per address: the scan runs again as the form changes.
  if (aroundForm?.url !== window.location.href) {
    const asking =
      window === window.top
        ? jobInFrames(false)
        : ask({ type: 'frame-job', strict: false }).then((answer) => (answer.ok ? answer.data : null));
    aroundForm = { url: window.location.href, job: asking.catch(() => null) };
  }
  return aroundForm.job;
}
let aroundForm: { url: string; job: Promise<DetectedJob | null> } | null = null;

/** The job shown in an embedded frame on this page, if there is one. */
async function jobInFrames(strict: boolean): Promise<DetectedJob | null> {
  if (!document.querySelector('iframe')) return null;
  const answer = await ask({ type: 'frame-job', strict });
  return answer.ok ? answer.data : null;
}

function trackedJobOf(job: DetectedJob, match: Match): TrackedJob {
  return {
    matchId: match.id,
    // What the page itself calls the job wins over a title the server worked out.
    role: job.title ?? match.role ?? 'Untitled role',
    company: job.company ?? match.company ?? 'Company not stated',
    url: job.url,
  };
}

type Notice =
  | { kind: 'applied'; job: TrackedJob }
  | { kind: 'ask'; job: TrackedJob }
  | { kind: 'failed'; job: TrackedJob; message: string };

/**
 * Keeps the application tracker in step with what the user does on the page:
 * saved on the Apply click, applied once the site confirms it, and a question
 * when they went elsewhere to apply and came back.
 */
function useApplyTracking(current: TrackedJob | null) {
  const [notice, setNotice] = useState<Notice | null>(null);
  // True while the tracker is being updated, so the button that was pressed can say so.
  const [saving, setSaving] = useState(false);
  const pending = useRef<PendingApply | null>(null);
  const stopWatching = useRef<() => void>(() => {});
  const leftAt = useRef<number | null>(null);
  const job = useRef(current);
  job.current = current;

  const markApplied = useCallback(async (applied: TrackedJob) => {
    stopWatching.current();
    pending.current = null;
    void ask({ type: 'pending-apply', action: 'clear' });
    setSaving(true);
    const result = await ask({ type: 'record-application', job: applied, status: 'applied' });
    if (result.ok) track('application_tracked', { props: { status: 'applied' } });
    setSaving(false);
    setNotice(
      result.ok
        ? { kind: 'applied', job: applied }
        : { kind: 'failed', job: applied, message: result.message },
    );
  }, []);

  const dismiss = useCallback(() => {
    pending.current = null;
    stopWatching.current();
    void ask({ type: 'pending-apply', action: 'clear' });
    setNotice(null);
  }, []);

  useEffect(() => {
    // An application started on an earlier page of this site may finish here.
    void ask({ type: 'pending-apply', action: 'get' }).then((result) => {
      const stored = result.ok ? result.data : null;
      if (!stored || Date.now() - stored.startedAt > PENDING_FOR_MS) return;
      pending.current = stored;
      stopWatching.current = watchForConfirmation(() => void markApplied(stored), false);
    });

    const onClick = (event: MouseEvent) => {
      const action = applyActionOf(event.target);
      if (action === null) return;
      const started = job.current ? { ...job.current, startedAt: Date.now() } : pending.current;
      if (!started) return; // a button on a page where no job was scored
      if (action === 'apply' && job.current) {
        track('apply_clicked');
        pending.current = started;
        void ask({ type: 'pending-apply', action: 'set', value: started });
        // In the tracker straight away, so it is not lost if they never finish.
        void ask({ type: 'record-application', job: started, status: 'saved' });
      }
      stopWatching.current();
      stopWatching.current = watchForConfirmation(() => void markApplied(started), true);
    };

    const onVisibility = () => {
      if (document.hidden) {
        leftAt.current = Date.now();
        return;
      }
      // Back after a while with an application still open: they probably
      // applied on another site, which cannot be seen from here. Ask.
      const away = leftAt.current ? Date.now() - leftAt.current : 0;
      leftAt.current = null;
      if (pending.current && away > 8000) setNotice({ kind: 'ask', job: pending.current });
    };

    document.addEventListener('click', onClick, true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('visibilitychange', onVisibility);
      stopWatching.current();
    };
  }, [markApplied]);

  // Stable, so the notice's auto-dismiss timer is not restarted on every render.
  const clearNotice = useCallback(() => setNotice(null), []);
  return { notice, saving, markApplied, dismiss, clearNotice };
}

type Autofill =
  | { name: 'none' }
  // `drafts`: how many come from answers to similar questions, for the user to check.
  | { name: 'offer'; count: number; drafts: number }
  | { name: 'connect' }
  | { name: 'filled'; count: number; drafts: number }
  | { name: 'learned'; names: string[]; changes: LearnedAnswerRead[] }
  | { name: 'failed'; message: string };

/**
 * The company's name as a person writes it in a message: without a listing's
 * suffix ("Candid Health · W20", "Acme (S23)" become "Candid Health", "Acme").
 */
function companyName(raw: string | null | undefined): string | null {
  const name = (raw ?? '')
    .split(/\s+[·•|]\s+/)[0]
    ?.replace(/\s*\((?:[WSFX]\d{2}|YC [WSFX]\d{2})\)\s*$/i, '')
    .trim();
  return name ? name : null;
}

const RESCAN_AFTER_MS = 800;
const RESCAN_AT_MOST_MS = 3000;

/**
 * Offers to fill an application form from the user's profile. The form is
 * looked for again whenever the page changes, because the next step of an
 * application usually appears without a reload. What the user types into a
 * question we could not answer is remembered for the next form.
 */
function useAutofill(ctx: ContentScriptContext) {
  const [state, setState] = useState<Autofill>({ name: 'none' });
  const data = useRef<AutofillData | null>(null);
  const dismissed = useRef(false);
  // A "filled" or "failed" message stays until it is closed or times out.
  const holding = useRef(false);
  // Answers for this page's questions no answer is saved under, by the asked key:
  // the user's answer to a reworded question, or one written for this company.
  const suggestions = useRef(new Map<string, Suggestion>());
  // The job being applied to, whose names go into answers saved with {company} and {role}.
  const job = useRef<JobNames & { text: string }>({ company: null, role: null, text: '' });
  // Keys already asked about, so a page that keeps changing is not asked again.
  const asked = useRef(new Set<string>());
  // The user asked to fill this page from the popup: it counts as a form, whatever it looks like.
  const forced = useRef(false);

  const ensureData = useCallback(async (): Promise<AutofillData | 'not-connected' | null> => {
    if (data.current !== null) return data.current;
    const result = await ask({ type: 'autofill-data' });
    if (!result.ok) return result.status === 401 ? 'not-connected' : null;
    let loaded = result.data;
    const siteAnswers = await getSiteProfile(document.location.hostname);
    if (Object.keys(siteAnswers).length > 0) {
      loaded = {
        ...loaded,
        saved_answers: mergeSiteAnswers(loaded.saved_answers, siteAnswers),
      };
    }
    data.current = loaded;
    return loaded;
  }, []);

  /**
   * Asks once about this page's questions no answer is saved under. One may be a
   * rewording of a question answered before; a "Why this company?" one gets an
   * answer made for this company. Both requests go out together.
   */
  const findSuggestions = useCallback(async (loaded: AutofillData) => {
    const detected =
      detectJob(document, window.location.href) ?? (job.current.company === null ? await jobAroundForm() : null);
    job.current = {
      company: companyName(detected?.company) ?? job.current.company,
      role: detected?.title ?? job.current.role,
      text: detected?.description ?? job.current.text,
    };
    const isNew = (question: { key: string }) => !asked.current.has(question.key);
    const questions = unansweredQuestions(document, loaded).filter(isNew);
    const written = writtenQuestions(document).filter(isNew);
    if (questions.length === 0 && written.length === 0) return;
    for (const { key } of [...questions, ...written]) asked.current.add(key);

    const { company, role, text } = job.current;
    const nothing = { ok: false } as const;
    const [reused, pitched] = await Promise.all([
      questions.length > 0 ? ask({ type: 'answer-matches', questions: questions.slice(0, 80) }) : nothing,
      written.length > 0
        ? ask({
            type: 'pitch-answers',
            request: { questions: written, company, role, job_text: text.slice(0, 20000) },
          })
        : nothing,
    ]);
    // Without them, the form is still filled from what is saved under the same words.
    if (reused.ok) {
      for (const match of reused.data) {
        suggestions.current.set(match.key, {
          answer: match.answer,
          label: `Your answer to “${match.matched_question}”`,
          draft: match.confidence !== 'high',
          source: 'similar',
        });
      }
    }
    // A reused essay may name the last company; one made for this company wins.
    if (pitched.ok) {
      for (const answer of pitched.data) {
        const named = answer.company ?? company;
        // The pop-up named the company the page did not: saved answers get it as {company}.
        if (job.current.company === null && named) job.current = { ...job.current, company: named };
        suggestions.current.set(answer.key, {
          answer: answer.text,
          label:
            answer.source === 'your_answer'
              ? `Your answer, for ${named ?? 'this company'}`
              : `Written for ${named ?? 'this job'} from your profile`,
          draft: true,
          preferred: true,
          source: answer.source,
        });
      }
    }
  }, []);

  const scan = useCallback(async () => {
    if (ctx.isInvalid || dismissed.current || holding.current) return;
    if (!forced.current && !hasApplicationForm(document)) return setState({ name: 'none' });

    const loaded = await ensureData();
    if (loaded === 'not-connected') return setState({ name: 'connect' });
    if (loaded === null) return setState({ name: 'none' });
    await findSuggestions(loaded);
    if (dismissed.current || holding.current) return;

    const plan = planAutofill(document, loaded, suggestions.current, job.current);
    const drafts = plan.filter((item) => item.draft).length;
    setState(plan.length > 0 ? { name: 'offer', count: plan.length, drafts } : { name: 'none' });
    // Worked out again whenever the page changes, but offered once per page.
    if (plan.length > 0) trackOnce('offer', 'autofill_offered', { count: plan.length, props: { drafts } });
  }, [ctx, ensureData, findSuggestions]);

  useEffect(() => {
    void scan();
    const rescan = whenSettled(() => void scan(), RESCAN_AFTER_MS, RESCAN_AT_MOST_MS);
    const observer = new MutationObserver(rescan);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      rescan.cancel();
    };
  }, [scan]);

  const run = useCallback(() => {
    if (data.current === null) return;
    const { filled: count, drafts } = fill(planAutofill(document, data.current, suggestions.current, job.current));
    holding.current = true;
    if (count > 0) {
      track('autofill_filled', { count, props: { drafts } });
      setState({ name: 'filled', count, drafts });
    } else {
      track('autofill_failed');
      setState({ name: 'failed', message: 'This form did not accept the values. Please fill it by hand.' });
    }
  }, []);

  /** The job's names, read from the page now if the scan has not found them yet. */
  const jobNames = useCallback((): JobNames => {
    if (job.current.company === null) {
      const detected = detectJob(document, window.location.href);
      if (detected) {
        job.current = {
          company: companyName(detected.company),
          role: job.current.role ?? detected.title,
          text: job.current.text || detected.description,
        };
      }
    }
    return job.current;
  }, []);

  const remember = useCallback(
    /** Resolves to whether the server kept the answers. */
    async (learned: Learned[]): Promise<boolean> => {
      if (ctx.isInvalid) return false;
      // A written answer is kept with {company} and {role} in place of this job's
      // names, so the next company's names go in when it is reused.
      learned = learned.map((item) => ({
        ...item,
        answer: { ...item.answer, answer: asTemplate(item.answer.answer, jobNames()) },
      }));
      const result = await ask({ type: 'learn-answers', answers: learned.map((item) => item.answer) });
      // Auto-learning stays quiet on failure (the next change tries again); "Save answer" says so.
      if (!result.ok) return false;

      if (data.current !== null) {
        for (const { answer } of learned) {
          data.current.saved_answers[answer.question_key] = answer.answer;
        }
      } else {
        void ensureData();
      }

      if (result.data.length === 0) return true;

      const changed = new Set(result.data.map((change) => change.question_key));
      const names = learned.filter((item) => changed.has(item.answer.question_key)).map((item) => item.name);
      if (names.length === 0) return true;

      track('autofill_learned', { count: names.length });
      holding.current = true;
      setState((shown) => {
        if (shown.name !== 'learned') return { name: 'learned', names, changes: result.data };
        // Undo goes back to what was saved before the first of these changes.
        const before = new Set(shown.changes.map((change) => change.question_key));
        return {
          name: 'learned',
          names: [...new Set([...shown.names, ...names])],
          changes: [...shown.changes, ...result.data.filter((change) => !before.has(change.question_key))],
        };
      });
      return true;
    },
    [ctx, ensureData, jobNames],
  );

  useEffect(
    () =>
      watchAnswers(
        document,
        () => data.current?.saved_answers ?? null,
        (learned) => void remember(learned),
        (answers) => void saveSiteProfile(document.location.hostname, answers),
      ),
    [remember],
  );

  /** "Fill a form on this page": reads the page as a form and fills it now. */
  const fillAnyway = useCallback(async () => {
    forced.current = true;
    dismissed.current = false;
    holding.current = false;
    await scan();
    // Not connected: the scan already asks the user to connect.
    if (data.current === null) return;
    if (planAutofill(document, data.current, suggestions.current, job.current).length > 0) return run();
    holding.current = true;
    setState({
      name: 'failed',
      message:
        'Nothing on this page matches your profile yet. For a written question, click into the box and use ✨ Write with AI.',
    });
  }, [scan, run]);

  useEffect(() => {
    if (window.__rolesetuFill) {
      window.__rolesetuFill = false;
      void fillAnyway();
    }
    const onFill = () => void fillAnyway();
    window.addEventListener('rolesetu:fill', onFill);
    return () => window.removeEventListener('rolesetu:fill', onFill);
  }, [fillAnyway]);

  const undo = useCallback(async (changes: LearnedAnswerRead[]) => {
    track('autofill_undone', { count: changes.length });
    setState({ name: 'none' });
    holding.current = false;
    const results = await Promise.all(
      changes.map(async ({ question_key: key, previous }) => {
        const result =
          previous === null
            ? await ask({ type: 'forget-answer', key })
            : await ask({ type: 'learn-answers', answers: [{ question_key: key, answer: previous }] });
        if (result.ok && data.current !== null) {
          if (previous === null) delete data.current.saved_answers[key];
          else data.current.saved_answers[key] = previous;
        }
        return result.ok;
      }),
    );
    if (results.every(Boolean)) return;
    holding.current = true;
    setState({
      name: 'failed',
      message: 'We could not undo that. You can remove it under Saved answers on your Profile.',
    });
  }, []);

  const close = useCallback(() => {
    // Closing the offer means "not on this page"; closing a result just clears it.
    if (!holding.current) dismissed.current = true;
    holding.current = false;
    setState({ name: 'none' });
    void scan();
  }, [scan]);

  const suggestionFor = useCallback((key: string) => suggestions.current.get(key), []);

  /** One answer written or improved by the model, for this job. Only on the user's click. */
  const writeWithAi = useCallback(async (request: AiRequest): Promise<AiResult> => {
    if (job.current.text === '' && job.current.company === null) {
      const detected = detectJob(document, window.location.href) ?? (await jobAroundForm());
      if (detected) {
        job.current = { company: companyName(detected.company), role: detected.title, text: detected.description };
      }
    }
    const { company, role, text } = job.current;
    track('ai_requested', { props: { mode: request.mode } });
    const result = await ask({
      type: 'ai-answer',
      request: {
        mode: request.mode,
        question: request.question.slice(0, 500),
        context: request.context,
        company,
        role,
        job_text: text.slice(0, 20000),
        current: request.current.slice(0, 5000),
        max_length: Math.min(5000, Math.max(20, request.maxLength)),
        offer_choices: true,
      },
    });
    if (!result.ok) {
      const reason =
        result.status === 429 || result.status === 402
          ? 'limit'
          : result.status === 422
            ? 'no_answer'
            : result.status === 401
              ? 'not_connected'
              : 'error';
      track('ai_failed', { props: { mode: request.mode, reason } });
      return {
        ok: false,
        message: result.status === 401 ? 'Connect Rolesetu to your account in Settings to use AI.' : result.message,
      };
    }
    track('ai_succeeded', { count: result.data.removed.length, props: { mode: request.mode } });
    return {
      ok: true,
      text: result.data.text,
      left: result.data.usage.left ?? null,
      removed: result.data.removed,
      choices: result.data.choices ?? [],
      ask: result.data.ask ?? '',
    };
  }, []);

  return { state, run, undo, close, data, remember, suggestionFor, writeWithAi, jobNames, forced };
}

export function App({ ctx, manual }: { ctx: ContentScriptContext; manual: boolean }) {
  const [phase, setPhase] = useState<Phase>({ name: 'looking' });
  const [open, setOpen] = useState(manual);
  // How many of the page's Apply buttons carry the score. When none do, the
  // floating badge is shown instead.
  const [pills, setPills] = useState(0);
  const run = useRef(0);
  // The job on screen when it was last read: the way to tell that the page is
  // now showing a different one.
  const shown = useRef<DetectedJob | null>(null);
  const busy = useRef(false);
  // Kept here, above the panel, so closing and reopening the panel does not lose
  // an updated resume the user has not downloaded or saved yet.
  const [tailoring, setTailoring] = useState<Tailoring>({ name: 'idle' });
  // The sign-in prompt, shown when someone not yet connected asks for their score.
  const [asking, setAsking] = useState(false);
  const askToSignIn = useCallback(() => {
    track('panel_opened', { props: { view: 'sign_in_ask' } });
    setAsking(true);
  }, []);

  // Not connected yet: show what the job asks for, free, so the first job page
  // already gives something. If even that fails, fall back to asking to connect.
  const showPreview = useCallback(async (job: DetectedJob, stale: () => boolean) => {
    setPhase({ name: 'previewing', job });
    const result = await ask({ type: 'preview-job', job });
    if (stale()) return;
    if (!result.ok) return setPhase({ name: 'disconnected' });
    track('job_previewed', { count: result.data.required_skills.length });
    setPhase({ name: 'preview', job, preview: result.data });
  }, []);

  const check = useCallback(
    async (forceUrl = false) => {
      const id = (run.current += 1);
      const stale = () => id !== run.current || ctx.isInvalid;
      busy.current = true;
      setPhase({ name: 'looking' });

      // Asked for by the user: take the page's word. Found by ourselves: be sure.
      let job = forceUrl ? null : await findJob(!manual);
      if (stale()) return;

      // If local detection found nothing, but this is a manual check or forceUrl was requested,
      // fall back to checking the URL via the server's reader (Context.dev).
      if (!job && (manual || forceUrl) && /^https?:\/\//i.test(window.location.href)) {
        job = {
          title: null,
          company: null,
          description: '',
          url: window.location.href,
        };
      }

      shown.current = job;
      busy.current = false;
      if (!job) return setPhase({ name: 'no-job' });

      const connection = await ask({ type: 'connection' });
      if (stale()) return;
      if (!connection.ok || !connection.data.connected) return showPreview(job, stale);

      setPhase({ name: 'scoring', job, startedAt: Date.now() });
      const result = await ask({ type: 'check-job', job });
      if (stale()) return;
      if (result.ok) {
        track('job_scored', { count: result.data.score ?? 0 });
        setPhase({ name: 'ready', job, match: result.data });
      } else if (result.status === 401) setPhase({ name: 'disconnected' });
      else setPhase({ name: 'error', message: result.message });
    },
    [ctx, manual, showPreview],
  );

  // Signed in from the prompt in another tab: score the job on this one, so the
  // score is waiting when they come back.
  useEffect(
    () =>
      accessKey.watch((key, before) => {
        if (key === null || before !== null) return;
        setAsking(false);
        void check();
      }),
    [check],
  );

  // The page text failed. A pasted link is read by the server through Context.dev,
  // which loads the listing in a browser and sends back the job description.
  const readFromUrl = useCallback(
    async (url: string) => {
      const id = (run.current += 1);
      const stale = () => id !== run.current || ctx.isInvalid;
      const job: DetectedJob = { title: null, company: null, description: '', url };
      shown.current = job;
      const connection = await ask({ type: 'connection' });
      if (stale()) return;
      if (!connection.ok || !connection.data.connected) return showPreview(job, stale);
      setPhase({ name: 'scoring', job, startedAt: Date.now() });
      const result = await ask({ type: 'check-job', job });
      if (stale()) return;
      if (result.ok) setPhase({ name: 'ready', job, match: result.data });
      else if (result.status === 401) setPhase({ name: 'disconnected' });
      else setPhase({ name: 'error', message: result.message });
    },
    [ctx, showPreview],
  );

  // The profile changed (skills were added), so the same job is scored again
  // in the background. The panel stays as it is until the new score arrives.
  const rescore = useCallback(async (job: DetectedJob) => {
    // A save that finishes after the page moved on must not put the old job back.
    if (shown.current !== job) return;
    const id = run.current;
    const result = await ask({ type: 'check-job', job });
    if (result.ok && id === run.current) setPhase({ name: 'ready', job, match: result.data });
  }, []);

  // An update takes a few seconds, and the page can move on to another job
  // meanwhile. The finished resume is then dropped: it is not that job's.
  const setTailoringFor = useCallback((job: DetectedJob, next: Tailoring) => {
    if (shown.current === job) setTailoring(next);
  }, []);

  useEffect(() => {
    void check();

    // Job sites swap the listing on screen without loading a new page: a click
    // in a results list replaces the job beside it, sometimes without even
    // changing the address. So the page itself is watched. Whenever it settles,
    // the job on it is read again, and if it is not the one already scored,
    // everything starts over for the new one.
    let lastLook = 0;
    const look = () => {
      if (ctx.isInvalid || document.hidden) return;
      // Still reading the page, or read it a moment ago: come back, so a job
      // that changed in the meantime is not missed.
      if (busy.current || Date.now() - lastLook < LOOK_EVERY_MS) return lookSoon();
      lastLook = Date.now();
      const job = detectJob(document, window.location.href, !manual);
      if (sameJob(shown.current, job)) return;
      // The job on show came from an embedded job board's frame, and this page
      // itself still has none: nothing changed that this page can see.
      if (job === null && shown.current !== null && shown.current.url !== window.location.href) {
        return;
      }
      // An updated resume was for the previous job: it does not carry over,
      // and neither does one still being made for it.
      shown.current = job;
      setTailoring({ name: 'idle' });
      void check();
    };
    // Wait for the page to finish redrawing, but not forever: a page that never
    // stops changing is still read every two seconds.
    const lookSoon = whenSettled(look, SETTLE_MS, LOOK_EVERY_MS);
    const observer = new MutationObserver(lookSoon);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    // A change of address is the same signal, usually arriving before the page has redrawn.
    ctx.addEventListener(window, 'wxt:locationchange', lookSoon);
    const onVisible = () => !document.hidden && lookSoon();
    document.addEventListener('visibilitychange', onVisible);

    const reopen = () => {
      track('panel_opened');
      setOpen(true);
      if (shown.current === null || shown.current.description === '') {
        void check(true);
      }
    };
    window.addEventListener('rolesetu:open', reopen);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      observer.disconnect();
      lookSoon.cancel();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('rolesetu:open', reopen);
      window.removeEventListener('keydown', onKey);
    };
  }, [check, ctx, manual]);

  const tracking = useApplyTracking(
    phase.name === 'ready' ? trackedJobOf(phase.job, phase.match) : null,
  );

  // Show the score beside the page's own Apply button, and keep it there while
  // the page re-renders (job sites redraw these buttons often).
  useEffect(() => {
    const state = pillFor(phase);
    if (state === null) {
      removeApplyPills();
      setPills(0);
      return;
    }
    const onPill = phase.name === 'preview' ? askToSignIn : () => setOpen(true);
    const place = () => setPills(showApplyPills(state, onPill));
    place();

    // While scoring, the pill counts the seconds without being rebuilt.
    const ticking =
      phase.name === 'scoring'
        ? window.setInterval(() => setPillText(checkingLabel(phase.startedAt)), TICK_MS)
        : undefined;

    const replace = whenSettled(
      () => {
        if (document.querySelector('[data-rolesetu-pill]') === null) place();
      },
      400,
      1500,
    );
    const observer = new MutationObserver((changes) => {
      // Our own pills being added or removed must not trigger another pass.
      const external = changes.some((change) =>
        [...change.addedNodes, ...change.removedNodes].some(
          (node) => !(node instanceof Element && node.hasAttribute('data-rolesetu-pill')),
        ),
      );
      if (external) replace();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      window.clearInterval(ticking);
      observer.disconnect();
      replace.cancel();
      removeApplyPills();
    };
  }, [phase, askToSignIn]);

  const autofill = useAutofill(ctx);

  // "Save answer" for questions autofill cannot learn by itself (extra-question
  // pop-ups, assessment steps), and "Use your answer" for reworded questions.
  // Runs on any page, not only full application forms: those pop-ups are not one.
  const { data: autofillData, remember, suggestionFor, writeWithAi, jobNames, forced } = autofill;
  useEffect(
    () =>
      attachSaveButtons(
        () => autofillData.current?.saved_answers ?? null,
        remember,
        suggestionFor,
        writeWithAi,
        contextOf,
        jobNames,
        () => forced.current,
      ),
    [autofillData, remember, suggestionFor, writeWithAi, jobNames, forced],
  );

  const autofillCard =
    autofill.state.name === 'none' ? null : (
      <AutofillCard
        state={autofill.state}
        onFill={autofill.run}
        onUndo={(changes) => void autofill.undo(changes)}
        onClose={autofill.close}
      />
    );

  const notice = tracking.notice ? (
    <NoticeCard
      notice={tracking.notice}
      saving={tracking.saving}
      onYes={(job) => void tracking.markApplied(job)}
      onNo={tracking.dismiss}
      onClose={tracking.clearNotice}
    />
  ) : null;

  // On a page that is not a job, stay out of the way unless the user asked.
  if ((phase.name === 'no-job' || phase.name === 'looking') && !open) {
    return notice || autofillCard ? (
      <div className="aa">
        {notice}
        {autofillCard}
      </div>
    ) : null;
  }

  return (
    <div className="aa">
      {notice}
      {autofillCard}
      {open ? (
        <Panel
          phase={phase}
          tailoring={tailoring}
          setTailoring={setTailoringFor}
          onClose={() => setOpen(false)}
          onRetry={check}
          onReadUrl={(url) => void readFromUrl(url)}
          onRescore={rescore}
        />
      ) : pills > 0 ? null : (
        // No Apply button to attach to (or nothing to show there): float instead.
        <Badge
          phase={phase}
          onOpen={phase.name === 'preview' ? askToSignIn : () => setOpen(true)}
        />
      )}
      {asking && phase.name === 'preview' ? (
        <SignInAsk
          preview={phase.preview}
          onClose={() => setAsking(false)}
          onSkills={() => {
            setAsking(false);
            setOpen(true);
          }}
        />
      ) : null}
    </div>
  );
}

function Ring({ score, big }: { score: number; big?: boolean }) {
  const radius = 15;
  const length = 2 * Math.PI * radius;
  return (
    <div className={big ? 'ring big' : 'ring'} role="img" aria-label={`Match score ${score} out of 100`}>
      <svg viewBox="0 0 36 36">
        <circle cx="18" cy="18" r={radius} fill="none" stroke="var(--line)" strokeWidth="3.5" />
        <circle
          cx="18"
          cy="18"
          r={radius}
          fill="none"
          stroke={bandOf(score).color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - score / 100)}
        />
      </svg>
      <span>{score}</span>
    </div>
  );
}

/**
 * Before the browser is connected: what the job asks for, read from the page,
 * and the one step that turns it into a score for this person.
 */
function Preview({ preview }: { preview: JobPreview }) {
  const required = preview.required_skills;
  const nice = preview.nice_to_have_skills;
  const years = preview.min_years_experience;
  return (
    <div className="body">
      {preview.title ? <h2 className="preview-title">{preview.title}</h2> : null}
      {preview.company ? <p className="muted small preview-company">{preview.company}</p> : null}
      {years !== null && years !== undefined && years > 0 ? (
        <p className="small">
          Asks for {years}+ year{years === 1 ? '' : 's'} of experience
        </p>
      ) : null}
      {required.length > 0 ? (
        <>
          <p className="group">Skills this job asks for</p>
          <ul className="gaps">
            {required.map((skill) => (
              <li key={skill} className="chip static">
                {skill}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="muted small">No specific skills listed on this page.</p>
      )}
      {nice.length > 0 ? (
        <>
          <p className="group">Nice to have</p>
          <ul className="gaps">
            {nice.map((skill) => (
              <li key={skill} className="chip static">
                {skill}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="note preview-cta">
        <strong>Which of these do you already have?</strong>
        <p>
          Add your resume once (free) and Rolesetu shows your match score, the skills you are
          missing, and fills in application forms for you, on every job page.
        </p>
      </div>
      <button
        type="button"
        className="btn primary wide"
        onClick={() => void ask({ type: 'open-dashboard', path: SETUP_PATH, from: 'job_preview' })}
      >
        See my match score
      </button>
    </div>
  );
}

/**
 * Asked for a score without an account: the one step between this person and
 * their score, said plainly, with the way back to just the skills.
 */
function SignInAsk({
  preview,
  onClose,
  onSkills,
}: {
  preview: JobPreview;
  onClose: () => void;
  onSkills: () => void;
}) {
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primary.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const asked = preview.required_skills.length;
  const job = [preview.title, preview.company].filter(Boolean).join(' · ');
  return (
    <div className="ask-backdrop" onClick={onClose}>
      <section
        className="ask"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rolesetu-ask-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="icon ask-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
        <div className="ask-lock" aria-hidden>
          ?%
        </div>
        <h2 id="rolesetu-ask-title">See how well you fit this job</h2>
        {job ? <p className="muted small ask-job">{job}</p> : null}
        <p className="ask-lead">
          {asked > 0
            ? `This job asks for ${asked} skill${asked === 1 ? '' : 's'}. Sign in to see which ones you already have.`
            : 'Sign in to see your match score for this job.'}
        </p>
        <ul className="ask-points">
          <li>Your match score on every job page</li>
          <li>The skills you are missing, and how to add them</li>
          <li>Application forms filled in for you</li>
        </ul>
        <button
          ref={primary}
          type="button"
          className="btn primary wide"
          onClick={() => {
            onClose();
            void ask({ type: 'open-dashboard', path: SETUP_PATH, from: 'sign_in_ask' });
          }}
        >
          Sign in free
        </button>
        <p className="muted small ask-note">
          Takes about a minute. Come back to this tab and your score will be waiting.
        </p>
        <button type="button" className="ask-skip" onClick={onSkills}>
          Just show me the skills
        </button>
      </section>
    </div>
  );
}

function Badge({ phase, onOpen }: { phase: Phase; onOpen: () => void }) {
  if (phase.name === 'ready') {
    const score = phase.match.score ?? 0;
    return (
      <button type="button" className="badge" onClick={onOpen}>
        <Ring score={score} />
        <span>
          <span className="label">{experienceGap(phase.match) ?? bandOf(score).label}</span>
          <br />
          <span className="sub">See why</span>
        </span>
      </button>
    );
  }
  if (phase.name === 'preview') {
    const asked = phase.preview.required_skills.length;
    return (
      <button type="button" className="badge" onClick={onOpen}>
        <Mark />
        <span>
          <span className="label">
            {asked > 0 ? `${asked} skill${asked === 1 ? '' : 's'} asked` : 'What this job asks'}
          </span>
          <br />
          <span className="sub">See your match</span>
        </span>
      </button>
    );
  }
  const label =
    phase.name === 'scoring' ? (
      <CheckingFit startedAt={phase.startedAt} />
    ) : phase.name === 'previewing' ? (
      'Reading this job…'
    ) : phase.name === 'disconnected' ? (
      'Connect Rolesetu'
    ) : (
      'Could not score this job'
    );
  return (
    <button type="button" className="badge" onClick={onOpen}>
      {phase.name === 'scoring' || phase.name === 'previewing' ? <span className="spin" /> : <Mark />}
      <span className="label">{label}</span>
    </button>
  );
}

function Panel({
  phase,
  tailoring,
  setTailoring,
  onClose,
  onRetry,
  onReadUrl,
  onRescore,
}: {
  phase: Phase;
  tailoring: Tailoring;
  setTailoring: (job: DetectedJob, next: Tailoring) => void;
  onClose: () => void;
  onRetry: () => void;
  onReadUrl: (url: string) => void;
  onRescore: (job: DetectedJob) => void;
}) {
  return (
    <section className="panel" role="dialog" aria-label="Rolesetu match score">
      <header className="head">
        <Mark style={{ marginLeft: 0 }} />
        <strong>Rolesetu</strong>
        <button type="button" className="icon" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>

      {phase.name === 'preview' ? (
        <Preview preview={phase.preview} />
      ) : phase.name === 'ready' ? (
        <Result
          job={phase.job}
          match={phase.match}
          tailoring={tailoring}
          setTailoring={(next) => setTailoring(phase.job, next)}
          onRescore={() => onRescore(phase.job)}
        />
      ) : (
        <div className="body">
          <div className="center">
            {phase.name === 'looking' ||
            phase.name === 'scoring' ||
            phase.name === 'previewing' ? (
              <>
                <span className="spin" />
                <strong>
                  {phase.name === 'looking' || phase.name === 'previewing' ? (
                    'Reading this page…'
                  ) : (
                    <CheckingFit startedAt={phase.startedAt} />
                  )}
                </strong>
              </>
            ) : phase.name === 'disconnected' ? (
              <>
                <strong>See how well you fit this job</strong>
                <span className="muted">
                  Sign in to Rolesetu (free) and add your resume once. Every job page then shows
                  your match score.
                </span>
                <button
                  type="button"
                  className="btn primary"
                  style={{ flex: 'none', padding: '0 20px' }}
                  onClick={() =>
                    void ask({ type: 'open-dashboard', path: SETUP_PATH, from: 'job_panel' })
                  }
                >
                  Set up Rolesetu
                </button>
              </>
            ) : phase.name === 'no-job' ? (
              <>
                <strong>No job found on this page</strong>
                <span className="muted">
                  Paste the job link. Rolesetu opens it with Context.dev and reads the description.
                </span>
                <ReadFromLink
                  suggested={window.location.href}
                  onRead={onReadUrl}
                />
              </>
            ) : (
              <>
                <strong>This page could not be read</strong>
                <span className="muted">{phase.message}</span>
                <span className="muted">
                  Paste the job link. Rolesetu opens it with Context.dev and scores that description.
                </span>
                <ReadFromLink
                  suggested={window.location.href}
                  onRead={onReadUrl}
                />
                <button
                  type="button"
                  className="btn"
                  style={{ flex: 'none', padding: '0 20px' }}
                  onClick={onRetry}
                >
                  Try this page again
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function ReadFromLink({
  suggested,
  onRead,
}: {
  suggested: string;
  onRead: (url: string) => void;
}) {
  const initial = /^https?:\/\//i.test(suggested) ? suggested : '';
  const [url, setUrl] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const usable = /^https?:\/\/\S+$/i.test(url.trim());

  return (
    <form
      className="linkbox"
      onSubmit={(event) => {
        event.preventDefault();
        const next = url.trim();
        if (!/^https?:\/\/\S+$/i.test(next)) {
          setProblem('Paste a full job link, starting with https://');
          return;
        }
        setProblem(null);
        onRead(next);
      }}
    >
      <label className="muted small" htmlFor="rolesetu-job-url">
        Job link
      </label>
      <input
        id="rolesetu-job-url"
        type="url"
        inputMode="url"
        placeholder="https://…"
        value={url}
        onChange={(event) => setUrl(event.target.value)}
      />
      {problem ? <p className="problem">{problem}</p> : null}
      <button type="submit" className="btn primary" disabled={!usable}>
        Read with Context.dev
      </button>
    </form>
  );
}

const MAX_SKILLS = 12;

type Tailoring =
  | { name: 'idle' }
  | { name: 'working' }
  | { name: 'done'; result: Tailored; changes: TailorRequest }
  | { name: 'failed'; message: string };

type Keywords =
  | { name: 'loading' }
  | { name: 'ready'; check: KeywordCheck }
  | { name: 'failed'; message: string; noResume: boolean };

function downloadPdf(tailored: Tailored) {
  const bytes = Uint8Array.from(atob(tailored.pdf), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = tailored.filename;
  link.click();
  URL.revokeObjectURL(url);
}

function toggled(list: string[], name: string): string[] {
  if (list.includes(name)) return list.filter((item) => item !== name);
  return list.length < MAX_SKILLS ? [...list, name] : list;
}

function Result({
  job,
  match,
  tailoring,
  setTailoring,
  onRescore,
}: {
  job: DetectedJob;
  match: Match;
  tailoring: Tailoring;
  setTailoring: (next: Tailoring) => void;
  onRescore: () => void;
}) {
  const [tracking, setTracking] = useState<'idle' | 'saving' | 'done' | 'failed'>('idle');
  // Skills ticked below. The ring shows where the score would land with them.
  const [ticked, setTicked] = useState<string[]>([]);
  const current = match.score ?? 0;
  const { score, heldBack } = projectedScore(match, ticked);
  const band = bandOf(score);
  // What the page itself calls the job always wins; a title worked out by the
  // server is only a stand-in for when the page gave none.
  const role = job.title ?? match.role ?? 'Untitled role';
  const company = job.company ?? match.company ?? 'Company not stated';
  const required = match.skill_results.filter((skill) => skill.required);
  const niceToHave = match.skill_results.filter((skill) => !skill.required);

  async function track() {
    setTracking('saving');
    const result = await ask({
      type: 'record-application',
      job: trackedJobOf(job, match),
      status: 'saved',
    });
    if (result.ok) trackUsage('application_tracked', { props: { status: 'saved' } });
    setTracking(result.ok ? 'done' : 'failed');
  }

  return (
    <>
      <div className="body">
        <div className="summary">
          <Ring score={score} big />
          <div>
            <span className="band" style={{ color: band.color }}>
              {band.label}
            </span>
            <h2>{role}</h2>
            <span className="muted small">{company}</span>
          </div>
        </div>
        {match.summary ? <p className="why">{match.summary}</p> : null}
        <ShareScore />
        {score > current ? (
          <p className="gain" role="status">
            <b>
              {current} → {score}
            </b>
            <span className="up">+{score - current}</span>
            <span className="muted">with the skills you ticked, once saved</span>
          </p>
        ) : heldBack ? (
          <p className="muted small">
            The skills you ticked will not raise this score: it is held at {match.score_cap} for the
            reasons below.
          </p>
        ) : null}
        <ReviewAsk />
        {/* An older server sends no limits. */}
        {(match.limits ?? [])
          .filter((limit) => limit.kind !== 'experience')
          .map((limit) => (
            <section
              key={limit.kind}
              className={`note ${limit.kind === 'thin' ? 'short' : 'well_short'}`}
              aria-label="Why this score is limited"
            >
              <strong>
                {LIMIT_TITLE[limit.kind]} · held at {limit.limit}
              </strong>
              <p>{limit.reason}</p>
            </section>
          ))}
        {match.field_fit?.status === 'related' ? <p className="note">{match.field_fit.summary}</p> : null}
        {match.experience ? (
          <section className={`note ${match.experience.status}`} aria-label="Experience">
            <strong>{EXPERIENCE_TITLE[match.experience.status]}</strong>
            <div className="facts">
              <span>
                Job asks{' '}
                <b>
                  {match.experience.required_min === null
                    ? 'not stated'
                    : match.experience.required_min === 0
                      ? 'none'
                      : yearsLabel(match.experience.required_min, true)}
                </b>
              </span>
              <span>
                You have <b>{yearsLabel(match.experience.candidate_years)}</b>
                {match.experience.total_years ? ' in this field' : ''}
              </span>
            </div>
            <p>{match.experience.summary}</p>
          </section>
        ) : match.seniority_note ? (
          <p className="note">{match.seniority_note}</p>
        ) : null}

        {match.field_fit?.status === 'different' ? null : (
          <ResumeMatcher
            matchId={match.id}
            tailoring={tailoring}
            setTailoring={setTailoring}
            onTicked={setTicked}
            onChanged={onRescore}
          />
        )}

        <Skills title="Required" skills={required} />
        <Skills title="Nice to have" skills={niceToHave} />
      </div>
      <footer className="foot">
        <button
          type="button"
          className="btn"
          onClick={() => void ask({ type: 'open-dashboard', path: '/app/applications' })}
        >
          Open dashboard
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={tracking === 'saving' || tracking === 'done'}
          onClick={() => void track()}
        >
          {tracking === 'saving' ? <Spinner /> : null}
          {tracking === 'done'
            ? 'Tracked'
            : tracking === 'saving'
              ? 'Saving…'
              : tracking === 'failed'
                ? 'Try again'
                : 'Track this job'}
        </button>
      </footer>
    </>
  );
}

/** Copies a link to Rolesetu carrying the user's invite code (none if it cannot be read). */
function ShareScore() {
  const [state, setState] = useState<'idle' | 'copied' | { failed: string }>('idle');

  async function share() {
    const code = await ask({ type: 'referral-code' });
    const link = shareLink(code.ok ? code.data : null);
    try {
      await navigator.clipboard.writeText(link);
      setState('copied');
    } catch {
      // Some pages block the clipboard: show the link so it can be copied by hand.
      setState({ failed: link });
    }
  }

  return (
    <p className="share small" role="status">
      <button type="button" onClick={() => void share()}>
        Share my match score
      </button>
      {state === 'copied' ? (
        <span className="muted"> Link copied</span>
      ) : typeof state === 'object' ? (
        <span className="muted"> Copy this link: {state.failed}</span>
      ) : null}
    </p>
  );
}

/**
 * The job's own words (its title and skills) checked against the user's
 * resume. Anything missing can be ticked, and one button returns a copy of the
 * resume with those words changed, in the same style.
 */
function ResumeMatcher({
  matchId,
  tailoring,
  setTailoring,
  onTicked,
  onChanged,
}: {
  matchId: string;
  tailoring: Tailoring;
  setTailoring: (next: Tailoring) => void;
  /** Told which skills are ticked, so the score above can show where it would land. */
  onTicked: (skills: string[]) => void;
  onChanged: () => void;
}) {
  const [keywords, setKeywords] = useState<Keywords>({ name: 'loading' });
  const [skills, setSkills] = useState<string[]>([]);
  useEffect(() => onTicked(skills), [skills, onTicked]);
  const [respell, setRespell] = useState<string[]>([]);
  const [useHeadline, setUseHeadline] = useState(false);
  const [headline, setHeadline] = useState('');
  // Bumped when the saved resume changes, so the comparison is made again.
  const [resumeVersion, setResumeVersion] = useState(0);

  useEffect(() => {
    let current = true;
    setKeywords({ name: 'loading' });
    setSkills([]);
    setRespell([]);
    setUseHeadline(false);
    void ask({ type: 'keyword-check', matchId }).then((result) => {
      if (!current) return;
      if (!result.ok) {
        return setKeywords({
          name: 'failed',
          message: result.message,
          // "Not found" is also what a missing job check says: only this one means no resume.
          noResume: result.status === 404 && result.message.startsWith('Upload your resume'),
        });
      }
      setKeywords({ name: 'ready', check: result.data });
      setHeadline(result.data.title?.suggested ?? '');
    });
    return () => {
      current = false;
    };
  }, [matchId, resumeVersion]);

  // Where the progress and the finished resume appear. The button that starts
  // an update sits further down, so this is scrolled into view each time:
  // otherwise the result arrives above the part of the panel being looked at.
  const resultTop = useRef<HTMLDivElement>(null);
  const showing = tailoring.name === 'working' || tailoring.name === 'done';
  useEffect(() => {
    if (!showing) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    resultTop.current?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  }, [showing, tailoring]);

  const resumeBlock =
    tailoring.name === 'working' ? (
      <UpdateProgress />
    ) : tailoring.name === 'done' ? (
      <TailoredCard
        tailored={tailoring.result}
        changes={tailoring.changes}
        onSaved={() => {
          // The resume and profile now include these changes: compare and score again.
          setResumeVersion((version) => version + 1);
          onChanged();
        }}
        onClose={() => setTailoring({ name: 'idle' })}
      />
    ) : null;
  const card = (
    <>
      <div ref={resultTop} className="anchor" />
      {resumeBlock}
    </>
  );
  // Once a copy exists, the checklist below is for changing it further.
  const heading = tailoring.name === 'done' ? 'Change something else' : 'Match your resume to this job';

  if (keywords.name === 'loading') {
    return (
      <>
        {card}
        <h3>{heading}</h3>
        <p className="muted small">Comparing this job with your resume…</p>
      </>
    );
  }
  if (keywords.name === 'failed') {
    return (
      <>
        {card}
        <h3>{heading}</h3>
        <p className="muted small hint">{keywords.message}</p>
        {keywords.noResume ? (
          <button
            type="button"
            className="btn wide"
            onClick={() => void ask({ type: 'open-dashboard', path: '/app/profile' })}
          >
            Upload my resume
          </button>
        ) : (
          <button
            type="button"
            className="btn wide"
            onClick={() => setResumeVersion((version) => version + 1)}
          >
            Try again
          </button>
        )}
      </>
    );
  }

  const { title, skills: all } = keywords.check;
  const missing = all.filter((skill) => skill.status === 'missing');
  const respellable = all.filter((skill) => skill.status === 'different_spelling');
  const canRetitle = !!title && !title.present && !!title.current && !!title.suggested;
  const headlineChosen = canRetitle && useHeadline && headline.trim().length >= 3;
  const count = skills.length + respell.length + (headlineChosen ? 1 : 0);

  async function update() {
    const changes: TailorRequest = {
      skills: skills.map((name) => ({ name, row: null })),
      respell: respellable
        .filter((skill) => respell.includes(skill.name))
        .map((skill) => ({ written_as: skill.written_as ?? skill.name, wanted: skill.name })),
      headline: headlineChosen ? headline.trim() : null,
    };
    setTailoring({ name: 'working' });
    const result = await ask({ type: 'tailor-resume', changes });
    if (!result.ok) return setTailoring({ name: 'failed', message: result.message });
    // A preview only: the saved resume, the profile and the score are unchanged
    // until the user saves it.
    setTailoring({ name: 'done', result: result.data, changes });
  }

  // A requirement the job lets you meet with any one of several skills is
  // shown as that choice, under the job's own wording.
  const plain = missing.filter((skill) => !skill.one_of);
  const choices = [...new Set(missing.map((skill) => skill.one_of ?? ''))]
    .filter(Boolean)
    .map((wording) => [wording, missing.filter((skill) => skill.one_of === wording)] as const);
  const chip = (skill: (typeof missing)[number]) => {
    const on = skills.includes(skill.name);
    return (
      <li key={`${skill.one_of ?? ''}-${skill.name}`}>
        <button
          type="button"
          className={on ? 'chip on' : 'chip'}
          aria-pressed={on}
          disabled={tailoring.name === 'working'}
          onClick={() => setSkills(toggled(skills, skill.name))}
        >
          {on ? '✓' : '+'} {skill.name}
        </button>
      </li>
    );
  };

  if (missing.length === 0 && respellable.length === 0 && !canRetitle) {
    return (
      <>
        {card}
        <h3>{heading}</h3>
        <p className="muted small">
          {title?.present
            ? `Your resume already uses this job's wording, including the title “${title.wanted}”.`
            : title && title.current === null
              ? `Your resume has the job's skills. It has no role line under your name for the title “${title.wanted}”.`
              : title
                ? `Your resume has the job's skills. “${title.wanted}” is a different kind of role from your “${title.current}”, so no title change is suggested.`
                : "Your resume already uses this job's wording."}
        </p>
      </>
    );
  }

  return (
    <>
      {card}
      <h3>{heading}</h3>
      <p className="muted small hint">
        {tailoring.name === 'done'
          ? 'Tick more or untick some, then update again. You get a fresh copy with everything ticked.'
          : 'Tick what to change. You get a copy in the same style.'}
      </p>

      {canRetitle && title ? (
        <div className="retitle">
          <label>
            <input
              type="checkbox"
              checked={useHeadline}
              onChange={(event) => setUseHeadline(event.target.checked)}
            />
            <span>Job title: change “{title.current}” under my name to</span>
          </label>
          <input
            type="text"
            aria-label="New headline"
            value={headline}
            maxLength={80}
            disabled={!useHeadline}
            // Job sites bind single-key shortcuts; typing here must not trigger them.
            onKeyDown={(event) => event.stopPropagation()}
            onChange={(event) => setHeadline(event.target.value)}
          />
        </div>
      ) : title ? (
        // Always say where the title stands, so a missing option is explained.
        <p className="muted small titlenote">
          {title.present
            ? `✓ Job title: your resume already says “${title.wanted}”.`
            : title.current === null
              ? `Job title: “${title.wanted}”. Your resume has no role line under your name to put it in.`
              : `Job title: “${title.wanted}” is a different kind of role from your “${title.current}”, so no change is suggested.`}
        </p>
      ) : null}

      {missing.length > 0 ? (
        <>
          <p className="group">Not in your resume (tick only what you really have)</p>
          {plain.length > 0 ? <ul className="gaps">{plain.map(chip)}</ul> : null}
          {choices.map(([wording, options]) => (
            <div key={wording} className="choice">
              <p className="muted small">The job accepts any one of these:</p>
              <ul className="gaps">{options.map(chip)}</ul>
            </div>
          ))}
        </>
      ) : null}

      {respellable.length > 0 ? (
        <>
          <p className="group">Written differently from the job</p>
          <ul className="gaps">
            {respellable.map((skill) => {
              const on = respell.includes(skill.name);
              return (
                <li key={skill.name}>
                  <button
                    type="button"
                    className={on ? 'chip on' : 'chip'}
                    aria-pressed={on}
                    onClick={() => setRespell(toggled(respell, skill.name))}
                  >
                    {on ? '✓ ' : ''}
                    {skill.written_as} → {skill.name}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {count > 0 || tailoring.name === 'working' ? (
        <button
          type="button"
          className="btn primary wide"
          disabled={tailoring.name === 'working'}
          onClick={() => void update()}
        >
          {tailoring.name === 'working' ? <Spinner /> : null}
          {tailoring.name === 'working'
            ? 'Updating your resume…'
            : `${tailoring.name === 'done' ? 'Update again' : 'Update my resume'} (${count} ${count === 1 ? 'change' : 'changes'})`}
        </button>
      ) : null}
      {tailoring.name === 'failed' ? (
        <p className="problem" role="alert">
          {tailoring.message} Your ticks are kept: press the button to try again.
        </p>
      ) : null}
    </>
  );
}

type Keeping =
  | { name: 'idle' }
  | { name: 'asking' }
  | { name: 'saving' }
  | { name: 'saved' }
  | { name: 'failed'; message: string };

/**
 * Shown while the resume is being updated. The server does this in one step
 * and reports nothing along the way, so the bar is an estimate from how long
 * the work usually takes: quick at first, slowing down, and never reaching the
 * end until the result is really in.
 */
function UpdateProgress() {
  const [percent, setPercent] = useState(5);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      const seconds = (Date.now() - started) / 1000;
      setPercent(Math.min(95, Math.round(5 + 90 * (1 - Math.exp(-seconds / 2.2)))));
    }, 150);
    return () => clearInterval(timer);
  }, []);
  const step =
    percent < 35
      ? 'Reading your resume'
      : percent < 65
        ? 'Making your changes'
        : percent < 88
          ? 'Checking a job site can still read it'
          : 'Preparing the preview';

  return (
    <section className="tailored" aria-live="polite">
      <strong>Updating your resume</strong>
      <div
        className="bar"
        role="progressbar"
        aria-label="Updating your resume"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className="muted small">
        {step}… {percent}%
      </p>
    </section>
  );
}

function openImage(base64: string) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  window.open(url, '_blank', 'noopener');
  // Long enough for the new tab to load it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function TailoredCard({
  tailored,
  changes,
  onSaved,
  onClose,
}: {
  tailored: Tailored;
  changes: TailorRequest;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [keeping, setKeeping] = useState<Keeping>({ name: 'idle' });
  const [view, setView] = useState<'after' | 'before'>('after');
  const count = tailored.added.length + tailored.changes.filter((change) => change.applied).length;
  const pages = view === 'after' ? tailored.after : tailored.before;
  const page = pages[0];

  async function save() {
    setKeeping({ name: 'saving' });
    const result = await ask({ type: 'keep-resume', changes });
    if (!result.ok) return setKeeping({ name: 'failed', message: result.message });
    setKeeping({ name: 'saved' });
    onSaved();
  }

  return (
    <section className="tailored done" aria-label="Your updated resume">
      <button type="button" className="icon close" aria-label="Dismiss" onClick={onClose}>
        ×
      </button>
      <strong className="ok">
        ✓ Your resume is updated ({count} {count === 1 ? 'change' : 'changes'})
      </strong>
      <p className="muted small">
        Look it over, then download it or save it. Nothing is kept until you do.
      </p>

      {/* The resume first: seeing it is how the user knows it really changed. */}
      <div className="tabs" role="tablist" aria-label="Which version to show">
        {(['after', 'before'] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={view === option}
            className={view === option ? 'tab on' : 'tab'}
            onClick={() => setView(option)}
          >
            {option === 'after' ? 'Updated' : 'Original'}
          </button>
        ))}
      </div>
      {page ? (
        <button
          type="button"
          className="previewbtn"
          title="Open full size in a new tab"
          onClick={() => openImage(page)}
        >
          <img
            className="preview"
            src={`data:image/png;base64,${page}`}
            alt={`${view === 'after' ? 'Updated' : 'Original'} resume, page 1`}
          />
          <span className="zoom">Open full size</span>
        </button>
      ) : null}
      {pages.length > 1 ? (
        <p className="muted small">Page 1 of {pages.length} is shown. The download has them all.</p>
      ) : null}

      <p className="group">What changed</p>
      <ul className="added">
        {tailored.changes.map((change) => (
          <li key={`${change.kind}-${change.after}`} className={change.applied ? '' : 'muted'}>
            {change.applied ? '✓ ' : '✕ '}
            {change.kind === 'headline' ? 'Headline: ' : 'Respelled: '}
            {change.before ? `${change.before} → ` : ''}
            <b>{change.after}</b>
            {change.applied ? null : ` was not changed. ${change.message ?? ''}`}
          </li>
        ))}
        {tailored.added.map((item) => (
          <li key={item.skill}>
            ✓ Added <b>{item.skill}</b>
            {item.row ? <span className="muted"> in {item.row}</span> : null}
            {item.exact_font ? null : <span className="muted"> (look-alike font, check it)</span>}
          </li>
        ))}
        {tailored.skipped.map((item) => (
          <li key={item.skill} className="muted">
            ✕ <b>{item.skill}</b> not added. {item.message}
          </li>
        ))}
      </ul>

      {/* Kept in view while the card is on screen, so the next step is never below the fold. */}
      <div className="actions">
        <button type="button" className="btn primary wide" onClick={() => downloadPdf(tailored)}>
          Download PDF
        </button>

        {keeping.name === 'saved' ? (
          <p className="saved" role="status">
            ✓ Saved as your resume. Every job check now counts these skills.
          </p>
        ) : keeping.name === 'asking' || keeping.name === 'saving' ? (
          <div className="confirm">
            <p className="small">
              Replace the resume saved in Rolesetu with this one? New skills are added to your
              profile too.
            </p>
            <div className="row">
              <button
                type="button"
                className="btn"
                disabled={keeping.name === 'saving'}
                onClick={() => setKeeping({ name: 'idle' })}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={keeping.name === 'saving'}
                onClick={() => void save()}
              >
                {keeping.name === 'saving' ? <Spinner /> : null}
                {keeping.name === 'saving' ? 'Saving…' : 'Replace'}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn wide" onClick={() => setKeeping({ name: 'asking' })}>
            Save as my resume
          </button>
        )}
      </div>
      {keeping.name === 'failed' ? (
        <p className="problem" role="alert">
          {keeping.message}
        </p>
      ) : null}

      <p className="muted small">
        Download it to use for this job only. Save it and these skills count in every job check
        from now on.
      </p>
    </section>
  );
}

function Skills({ title, skills }: { title: string; skills: SkillResult[] }) {
  if (skills.length === 0) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul>
        {skills.map((skill) => {
          const verdict = VERDICT[skill.verdict];
          return (
            <li key={skill.name} className="skill">
              <div>
                <p className="name">{skill.name}</p>
                {skill.reason ? <p className="muted small">{skill.reason}</p> : null}
              </div>
              <span className="verdict">
                <i style={{ background: verdict.color }} />
                {verdict.label}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function AutofillCard({
  state,
  onFill,
  onUndo,
  onClose,
}: {
  state: Exclude<Autofill, { name: 'none' }>;
  onFill: () => void;
  onUndo: (changes: LearnedAnswerRead[]) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (state.name !== 'filled' && state.name !== 'learned' && state.name !== 'failed') return;
    const timer = setTimeout(onClose, 9000);
    return () => clearTimeout(timer);
  }, [state.name, onClose]);

  const fields = (count: number) => `${count} ${count === 1 ? 'field' : 'fields'}`;

  return (
    <div className="notice autofill" role="status" aria-live="polite">
      {state.name === 'offer' ? (
        <>
          <strong>Fill this form from your profile?</strong>
          <span className="muted small">
            We can fill {fields(state.count)}
            {state.drafts > 0
              ? `, ${state.drafts} of them as drafts made from your saved answers and profile`
              : ''}
            . Nothing is sent: you check it and press Submit.
          </span>
          <div className="row">
            <button type="button" className="btn primary" onClick={onFill}>
              Autofill {fields(state.count)}
            </button>
          </div>
        </>
      ) : state.name === 'connect' ? (
        <>
          <strong>Autofill this form</strong>
          <span className="muted small">
            Connect Rolesetu to your account and we can fill this in from your profile.
          </span>
          <div className="row">
            <button
              type="button"
              className="btn primary"
              onClick={() => void ask({ type: 'open-dashboard', path: '/app/settings' })}
            >
              Open Settings
            </button>
          </div>
        </>
      ) : state.name === 'filled' ? (
        <>
          <strong>Filled {fields(state.count)}</strong>
          <span className="muted small">
            {state.drafts > 0
              ? `${state.drafts} are drafts made for this job, outlined in dashed amber: read them and make them yours. `
              : 'They are outlined in blue. '}
            Check them, add anything missing, then submit it yourself.
          </span>
        </>
      ) : state.name === 'learned' ? (
        <>
          <strong>Remembered for next time</strong>
          <span className="muted small">
            {state.names.join(', ')}. The next form that asks gets it filled in.
          </span>
          <div className="row">
            <button type="button" className="btn" onClick={() => onUndo(state.changes)}>
              Undo
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void ask({ type: 'open-dashboard', path: '/app/profile' })}
            >
              Manage answers
            </button>
          </div>
        </>
      ) : (
        <>
          <strong>Could not fill this form</strong>
          <span className="muted small">{state.message}</span>
        </>
      )}
      <button type="button" className="icon close" aria-label="Dismiss" onClick={onClose}>
        ×
      </button>
    </div>
  );
}

/** Sits inside a button while its action is running. The label beside it says what is happening. */
function Spinner() {
  return <span className="spin" aria-hidden />;
}

function NoticeCard({
  notice,
  saving,
  onYes,
  onNo,
  onClose,
}: {
  notice: Notice;
  /** The tracker is being updated after "Yes, I applied" or "Try again". */
  saving: boolean;
  onYes: (job: TrackedJob) => void;
  onNo: () => void;
  onClose: () => void;
}) {
  // A confirmation goes away by itself; a question or a failure waits for an answer.
  useEffect(() => {
    if (notice.kind !== 'applied') return;
    const timer = setTimeout(onClose, 9000);
    return () => clearTimeout(timer);
  }, [notice, onClose]);

  return (
    <div className="notice" role="status" aria-live="polite" aria-busy={saving}>
      {notice.kind === 'ask' ? (
        <>
          <strong>Did you apply for {notice.job.role}?</strong>
          <span className="muted small">
            We could not see the application from this page. It is saved either way.
          </span>
          <div className="row">
            <button type="button" className="btn" disabled={saving} onClick={onNo}>
              Not yet
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={saving}
              onClick={() => onYes(notice.job)}
            >
              {saving ? <Spinner /> : null}
              {saving ? 'Saving…' : 'Yes, I applied'}
            </button>
          </div>
        </>
      ) : notice.kind === 'applied' ? (
        <>
          <strong>Marked as applied</strong>
          <span className="muted small">
            {notice.job.role} at {notice.job.company} is in your applications.
          </span>
          <div className="row">
            <button
              type="button"
              className="btn"
              onClick={() => void ask({ type: 'open-dashboard', path: '/app/applications' })}
            >
              Open dashboard
            </button>
          </div>
        </>
      ) : (
        <>
          <strong>Could not update your tracker</strong>
          <span className="muted small">{notice.message}</span>
          <div className="row">
            <button
              type="button"
              className="btn primary"
              disabled={saving}
              onClick={() => onYes(notice.job)}
            >
              {saving ? <Spinner /> : null}
              {saving ? 'Saving…' : 'Try again'}
            </button>
          </div>
        </>
      )}
      <button type="button" className="icon close" aria-label="Dismiss" onClick={onClose}>
        ×
      </button>
    </div>
  );
}
