'use client';

import { useState } from 'react';

import { Badge, Card, button } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import {
  CHANNEL_NAMES,
  isMoving,
  useReelAction,
  videoSrc,
  type ReelJob,
  type ReelStep,
} from '@/lib/marketing';

const field =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900';
const label = 'text-xs font-medium text-zinc-500';

export const STATUS_TEXT: Record<
  ReelJob['status'],
  { text: string; tone: 'zinc' | 'green' | 'amber' | 'red' | 'blue' }
> = {
  queued: { text: 'Waiting', tone: 'zinc' },
  working: { text: 'Making', tone: 'blue' },
  review: { text: 'Needs your OK', tone: 'amber' },
  approved: { text: 'Posting soon', tone: 'blue' },
  posting: { text: 'Posting', tone: 'blue' },
  done: { text: 'Posted', tone: 'green' },
  failed: { text: 'Failed', tone: 'red' },
  cancelled: { text: 'Cancelled', tone: 'zinc' },
};

function seconds(step: ReelStep): string | null {
  if (!step.started_at) return null;
  const end = step.ended_at ? new Date(step.ended_at) : new Date();
  const value = Math.max(
    0,
    Math.round((end.getTime() - new Date(step.started_at).getTime()) / 1000),
  );
  return value >= 60 ? `${Math.floor(value / 60)}m ${value % 60}s` : `${value}s`;
}

function StepIcon({ state }: { state: ReelStep['state'] }) {
  if (state === 'active')
    return (
      <span
        aria-label="In progress"
        className="border-raised border-t-accent mt-0.5 block size-4 shrink-0 animate-spin rounded-full border-2 motion-reduce:animate-none"
      />
    );
  const look = {
    done: ['✓', 'bg-emerald-600 text-white', 'Done'],
    failed: ['✕', 'bg-red-600 text-white', 'Failed'],
    skipped: ['–', 'bg-zinc-200 text-zinc-500', 'Skipped'],
    pending: ['', 'ring-2 ring-inset ring-zinc-200', 'Not started'],
  }[state];
  return (
    <span
      aria-label={look[2]}
      className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold ${look[1]}`}
    >
      {look[0]}
    </span>
  );
}

function Steps({ job }: { job: ReelJob }) {
  return (
    <ol className="space-y-3" aria-label="Steps">
      {job.steps.map((step) => (
        <li key={step.key} className="flex gap-3">
          <StepIcon state={step.state} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p
                className={`text-sm font-semibold ${step.state === 'pending' ? 'text-zinc-400' : 'text-zinc-900'}`}
              >
                {step.label}
              </p>
              <span className="shrink-0 text-xs text-zinc-400 tabular-nums">{seconds(step)}</span>
            </div>
            {step.detail && (
              <p className="mt-0.5 text-xs break-words text-zinc-500">{step.detail}</p>
            )}
            {step.state === 'active' && step.progress !== null && (
              <div
                role="progressbar"
                aria-valuenow={Math.round(step.progress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-1.5 flex items-center gap-2"
              >
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                  <div
                    className="bg-accent h-full transition-[width] duration-500 motion-reduce:transition-none"
                    style={{ width: `${Math.round(step.progress * 100)}%` }}
                  />
                </div>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {Math.round(step.progress * 100)}%
                </span>
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The captions, editable while the reel waits for review. */
function Review({ job }: { job: ReelJob }) {
  const action = useReelAction();
  const [caption, setCaption] = useState(job.caption);
  const [title, setTitle] = useState(job.youtube_title);
  const [description, setDescription] = useState(job.youtube_description);
  const [xPost, setXPost] = useState(job.x_post);
  const editable = job.status === 'review';

  function post() {
    action.mutate({
      id: job.id,
      action: 'approve',
      edits: { caption, youtube_title: title, youtube_description: description, x_post: xPost },
    });
  }

  return (
    <div className="space-y-3">
      {(job.channels.includes('instagram') || job.channels.includes('facebook')) && (
        <div className="space-y-1">
          <p className={label}>Instagram / Facebook caption</p>
          <textarea
            aria-label="Instagram and Facebook caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            readOnly={!editable}
            maxLength={2200}
            rows={8}
            className={field}
          />
        </div>
      )}
      {job.channels.includes('youtube') && (
        <>
          <div className="space-y-1">
            <p className={label}>YouTube title</p>
            <input
              aria-label="YouTube title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              readOnly={!editable}
              maxLength={100}
              className={field}
            />
          </div>
          <div className="space-y-1">
            <p className={label}>YouTube description</p>
            <textarea
              aria-label="YouTube description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              readOnly={!editable}
              rows={5}
              className={field}
            />
          </div>
        </>
      )}
      {job.channels.includes('x') && (
        <div className="space-y-1">
          <p className={label}>X post ({xPost.length}/280, no links)</p>
          <textarea
            aria-label="X post"
            value={xPost}
            onChange={(e) => setXPost(e.target.value)}
            readOnly={!editable}
            maxLength={280}
            rows={3}
            className={field}
          />
        </div>
      )}
      {editable && (
        <button
          onClick={post}
          disabled={action.isPending}
          className={`${button} w-full bg-emerald-600 py-2 text-white ring-emerald-600 hover:bg-emerald-700`}
        >
          {action.isPending
            ? 'Posting…'
            : `Post to ${job.channels.map((c) => CHANNEL_NAMES[c]).join(' + ')}`}
        </button>
      )}
      {action.isError && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {errorMessage(action.error)}
        </p>
      )}
    </div>
  );
}

export function ReelDetail({ job }: { job: ReelJob }) {
  const action = useReelAction();
  const status = STATUS_TEXT[job.status];
  const video = videoSrc(job);
  const canCancel = ['queued', 'working', 'review', 'approved'].includes(job.status);
  const canRedo = ['review', 'failed', 'cancelled', 'done'].includes(job.status);
  const canRetryPost =
    job.status === 'failed' && video !== null && Object.keys(job.results).length > 0;

  function run(kind: 'redo' | 'cancel' | 'approve') {
    if (kind === 'cancel' && !window.confirm('Stop this reel? It will not be posted.')) return;
    if (
      kind === 'redo' &&
      job.status === 'done' &&
      !window.confirm('Make a new version? It can be posted again as a new post.')
    )
      return;
    action.mutate({ id: job.id, action: kind });
  }

  return (
    <Card className="space-y-5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold break-words">
            {job.angle ||
              job.idea ||
              (job.mode === 'repost' ? 'Repost' : 'Reel (AI picks the idea)')}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500">
            {new Date(job.created_at).toLocaleString()} ·{' '}
            {job.channels.map((c) => CHANNEL_NAMES[c]).join(', ')}
            {job.attempt > 1 && ` · version ${job.attempt}`}
            {job.auto_post && ' · posts without asking'}
          </p>
        </div>
        <Badge tone={status.tone}>{status.text}</Badge>
      </div>

      <Steps job={job} />

      {job.error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900 ring-1 ring-red-200"
        >
          {job.error}
        </p>
      )}

      {video && (
        <video
          key={video}
          src={video}
          controls
          playsInline
          preload="metadata"
          className="mx-auto max-h-[70vh] w-full max-w-sm rounded-xl bg-black"
        />
      )}
      {isMoving(job) && !video && job.mode === 'new' && (
        <div className="mx-auto flex aspect-[9/16] w-full max-w-[200px] items-center justify-center rounded-xl bg-zinc-100 text-center text-xs text-zinc-500">
          The video shows here when it is ready
        </div>
      )}

      {Object.keys(job.results).length > 0 && (
        <ul className="space-y-1.5" aria-label="Where it was posted">
          {Object.entries(job.results).map(([channel, result]) => (
            <li key={channel} className="text-sm">
              <span className="font-semibold">
                {CHANNEL_NAMES[channel as keyof typeof CHANNEL_NAMES] ?? channel}:
              </span>{' '}
              {result.url ? (
                <a
                  href={result.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent-ink font-semibold underline"
                >
                  View post ↗
                </a>
              ) : (
                <span className="text-red-700">{result.error}</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {job.script_summary.length > 0 && (
        <details className="rounded-lg bg-zinc-50 px-3 py-2 text-sm">
          <summary className="cursor-pointer font-semibold">Script</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-zinc-700">
            {job.script_summary.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </details>
      )}

      {(job.status === 'review' || job.caption) && (
        <Review key={`${job.id}-${job.attempt}-${job.status === 'review'}`} job={job} />
      )}

      <div className="flex flex-wrap gap-2 border-t border-zinc-100 pt-4">
        {canRetryPost && (
          <button onClick={() => run('approve')} disabled={action.isPending} className={button}>
            Retry posting where it failed
          </button>
        )}
        {canRedo && (
          <button onClick={() => run('redo')} disabled={action.isPending} className={button}>
            ↻ Redo (new version)
          </button>
        )}
        {canCancel && (
          <button
            onClick={() => run('cancel')}
            disabled={action.isPending}
            className={`${button} text-red-700`}
          >
            Cancel
          </button>
        )}
      </div>
      {action.isError && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {errorMessage(action.error)}
        </p>
      )}
    </Card>
  );
}
