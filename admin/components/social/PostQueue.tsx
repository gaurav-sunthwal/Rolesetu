'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { Badge, Card, Empty, ErrorNote, Loading, LoadMore, button } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { formatDateTime, timeAgo } from '@/lib/format';
import {
  PLATFORM_NAMES,
  useDeletePost,
  useUploadNow,
  usePostAction,
  useReorderQueue,
  useSchedulePost,
  useSocialDashboard,
  useSocialOverview,
  useSocialPosts,
} from '@/lib/social';
import type { SocialPlatform, SocialPost, SocialTarget } from '@/lib/types';

const STATUS: Record<
  SocialPost['status'],
  { label: string; tone: 'zinc' | 'blue' | 'amber' | 'green' | 'red' }
> = {
  draft: { label: 'Draft', tone: 'zinc' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  publishing: { label: 'Publishing', tone: 'amber' },
  posted: { label: 'Posted', tone: 'green' },
  partly_posted: { label: 'Partly posted', tone: 'amber' },
  failed: { label: 'Failed', tone: 'red' },
};

const primary =
  'rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-50';

/** A datetime-local value in the admin's own timezone. */
function localInput(date: Date): string {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** The next 8 pm, when Indian job seekers scroll most: the default posting time. */
function nextEvening(): string {
  const date = new Date();
  date.setHours(20, 0, 0, 0);
  if (date.getTime() < Date.now() + 10 * 60_000) date.setDate(date.getDate() + 1);
  return localInput(date);
}

function ApproveControls({ post, onClose }: { post: SocialPost; onClose: () => void }) {
  const timeId = useId();
  const moving = post.status === 'scheduled' && post.scheduled_at !== null;
  const [when, setWhen] = useState(() =>
    moving && post.scheduled_at ? localInput(new Date(post.scheduled_at)) : nextEvening(),
  );
  const [confirmNow, setConfirmNow] = useState(false);
  const schedule = useSchedulePost();

  function approve(at: string | null) {
    schedule.mutate({ id: post.id, at }, { onSuccess: onClose });
  }

  return (
    <div className="mt-3 space-y-3 rounded-lg bg-zinc-50 p-3 ring-1 ring-zinc-200">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor={timeId} className="block text-xs font-semibold text-zinc-500">
            Post at (your time)
          </label>
          <input
            id={timeId}
            type="datetime-local"
            value={when}
            onChange={(event) => setWhen(event.target.value)}
            className="mt-1 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>
        <button
          onClick={() => approve(new Date(when).toISOString())}
          disabled={!when || schedule.isPending}
          className={primary}
        >
          {moving ? 'Save new time' : 'Approve for this time'}
        </button>
        {confirmNow ? (
          <span className="flex items-center gap-2 text-sm">
            Publish to {post.targets.length} {post.targets.length === 1 ? 'account' : 'accounts'}{' '}
            now? It waits if another post went up in the last 3 hours.
            <button onClick={() => approve(null)} disabled={schedule.isPending} className={primary}>
              {schedule.isPending ? 'Approving…' : 'Yes, post now'}
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirmNow(true)} className={button}>
            Post now…
          </button>
        )}
        <button onClick={onClose} className={button}>
          Cancel
        </button>
      </div>
      {schedule.isError && (
        <p role="alert" className="text-sm text-red-700">
          {errorMessage(schedule.error)}
        </p>
      )}
    </div>
  );
}

const NUMBERS: { key: keyof SocialTarget; label: string }[] = [
  { key: 'views', label: 'views' },
  { key: 'reach', label: 'reach' },
  { key: 'likes', label: 'likes' },
  { key: 'comments', label: 'comments' },
  { key: 'shares', label: 'shares' },
  { key: 'saves', label: 'saves' },
];

/** A posted target's numbers, with watch time first: it decides whether a reel spreads. */
function TargetNumbers({ target }: { target: SocialTarget }) {
  if (!target.metrics_at) {
    return <span className="text-xs text-zinc-400">numbers in a few hours</span>;
  }
  const watch = target.avg_watch_ms === null ? null : target.avg_watch_ms / 1000;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
      {watch !== null && (
        <span
          className={`rounded px-1.5 py-0.5 font-semibold ${watch >= 6 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}
          title="Average watch time per view. Above 6 seconds is the goal."
        >
          {watch.toFixed(1)}s watched
        </span>
      )}
      {NUMBERS.map(({ key, label }) => {
        const value = target[key];
        return typeof value === 'number' ? (
          <span key={key}>
            <b className="text-zinc-900">{value.toLocaleString()}</b> {label}
          </span>
        ) : null;
      })}
    </span>
  );
}

/**
 * "Upload to …" buttons: one per platform the reel is not up on yet (failed ones
 * included), plus "Upload to all" when more than one is missing. Each sends straight
 * away, skipping the three-hour wait, after one confirmation, and can be pressed
 * again if it fails. `dark` styles them for the full-screen preview.
 */
const ADDABLE: SocialPlatform[] = ['facebook', 'linkedin'];

export function UploadNow({ post, dark = false }: { post: SocialPost; dark?: boolean }) {
  const [confirming, setConfirming] = useState<SocialPlatform | 'all' | null>(null);
  const upload = useUploadNow();
  const connected = useSocialOverview().data?.accounts ?? [];
  const missing = [
    ...new Set(
      post.targets.filter((target) => target.status !== 'posted').map((target) => target.platform),
    ),
  ];
  // Platforms connected after this post was queued: the API adds them on upload.
  // Only with exactly one account there, as the API refuses to guess between several.
  const addable = ADDABLE.filter(
    (platform) =>
      connected.filter((a) => a.platform === platform && a.status === 'active').length === 1 &&
      !post.targets.some((t) => t.platform === platform),
  );
  if (post.status === 'publishing' || missing.length + addable.length === 0) return null;

  const go = dark
    ? 'rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-black hover:bg-zinc-200 disabled:opacity-60'
    : primary;
  const quiet = dark
    ? 'rounded-lg px-3 py-1.5 text-sm font-semibold text-zinc-300 ring-1 ring-white/30 hover:bg-white/10'
    : button;
  const nameOf = (choice: SocialPlatform | 'all') =>
    choice === 'all'
      ? missing.map((platform) => PLATFORM_NAMES[platform]).join(' and ')
      : PLATFORM_NAMES[choice];
  const choices: (SocialPlatform | 'all')[] = [
    ...missing,
    ...addable,
    ...(missing.length > 1 ? (['all'] as const) : []),
  ];

  return (
    <div className="space-y-2">
      {confirming ? (
        <span className="flex flex-wrap items-center gap-2 text-sm">
          Upload to {nameOf(confirming)} now, without waiting 3 hours?
          <button
            onClick={() =>
              upload.mutate(
                { id: post.id, platform: confirming === 'all' ? undefined : confirming },
                { onSettled: () => setConfirming(null) },
              )
            }
            disabled={upload.isPending}
            className={go}
          >
            {upload.isPending ? 'Starting…' : 'Yes, upload now'}
          </button>
          <button onClick={() => setConfirming(null)} className={quiet}>
            Cancel
          </button>
        </span>
      ) : (
        <div className="flex flex-wrap gap-2">
          {choices.map((choice) => (
            <button key={choice} onClick={() => setConfirming(choice)} className={go}>
              {choice === 'all' ? 'Upload to all' : `Upload to ${PLATFORM_NAMES[choice]}`}
            </button>
          ))}
        </div>
      )}
      {upload.isSuccess && !confirming && (
        <p className={`text-sm ${dark ? 'text-emerald-300' : 'text-emerald-700'}`}>
          Uploading now. This updates in a moment.
        </p>
      )}
      {upload.error && (
        <p role="alert" className={`text-sm ${dark ? 'text-red-300' : 'text-red-700'}`}>
          {errorMessage(upload.error)}
        </p>
      )}
    </div>
  );
}

function PostItem({ post, onEdit }: { post: SocialPost; onEdit: (post: SocialPost) => void }) {
  const [approving, setApproving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const action = usePostAction();
  const remove = useDeletePost();
  const status = STATUS[post.status];
  const error = action.error ?? remove.error;

  return (
    <li className="px-4 py-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <Badge tone={status.tone}>{status.label}</Badge>
        {post.status === 'scheduled' && post.scheduled_at && (
          <span>goes out {formatDateTime(post.scheduled_at)}</span>
        )}
        <span>
          · written by {post.created_by} {formatDateTime(post.created_at)}
          {post.approved_by && `, approved by ${post.approved_by}`}
        </span>
      </div>

      <div className="mt-2 flex gap-3">
        {post.video_url && (
          <video
            src={post.video_url}
            controls
            preload="none"
            className="h-32 w-[72px] shrink-0 rounded-lg bg-black object-cover ring-1 ring-zinc-200"
          />
        )}
        {post.image_url && (
          // eslint-disable-next-line @next/next/no-img-element -- any host, shown as uploaded
          <img
            src={post.image_url}
            alt=""
            className="h-16 w-16 shrink-0 rounded-lg object-cover ring-1 ring-zinc-200"
          />
        )}
        <div className="min-w-0">
          {post.youtube_title && (
            <p className="text-sm font-semibold">YouTube: {post.youtube_title}</p>
          )}
          <p className="line-clamp-4 text-sm whitespace-pre-wrap">{post.text}</p>
        </div>
      </div>

      <ul className="mt-3 space-y-1">
        {post.targets.map((target) => (
          <li key={target.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">{target.account_name}</span>
            <span className="text-zinc-500">{PLATFORM_NAMES[target.platform]}</span>
            {target.status === 'posted' ? (
              <>
                {target.external_url ? (
                  <a
                    href={target.external_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent-ink font-semibold underline-offset-2 hover:underline"
                  >
                    View post
                  </a>
                ) : (
                  <span className="text-emerald-700">Posted</span>
                )}
                <TargetNumbers target={target} />
              </>
            ) : target.status === 'failed' ? (
              <span className="text-red-700">{target.error ?? 'Failed'}</span>
            ) : target.status === 'publishing' ? (
              <span className="text-amber-700">Publishing…</span>
            ) : target.error ? (
              <span className="text-amber-700">Will try again: {target.error}</span>
            ) : null}
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap gap-2">
        <UploadNow post={post} />
        {post.status === 'draft' && !approving && (
          <>
            <button onClick={() => setApproving(true)} className={primary}>
              Approve…
            </button>
            <button onClick={() => onEdit(post)} className={button}>
              Edit
            </button>
          </>
        )}
        {post.status === 'scheduled' && !approving && (
          <>
            <button onClick={() => setApproving(true)} className={button}>
              Change time
            </button>
            <button onClick={() => onEdit(post)} className={button}>
              Edit
            </button>
            <button
              onClick={() => action.mutate({ id: post.id, action: 'unschedule' })}
              disabled={action.isPending}
              className={button}
            >
              Move back to drafts
            </button>
          </>
        )}
        {(post.status === 'failed' || post.status === 'partly_posted') && (
          <button
            onClick={() => action.mutate({ id: post.id, action: 'retry' })}
            disabled={action.isPending}
            className={button}
          >
            Retry where it failed
          </button>
        )}
        {post.status !== 'publishing' &&
          (confirmDelete ? (
            <span className="flex items-center gap-2 text-sm">
              {post.status === 'posted' || post.status === 'partly_posted'
                ? 'Remove from this list? It stays up on the platforms.'
                : 'Delete this post?'}
              <button
                onClick={() => remove.mutate(post.id)}
                disabled={remove.isPending}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {remove.isPending ? 'Deleting…' : 'Delete'}
              </button>
              <button onClick={() => setConfirmDelete(false)} className={button}>
                Keep
              </button>
            </span>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className={button}>
              Delete
            </button>
          ))}
      </div>
      {approving && <ApproveControls post={post} onClose={() => setApproving(false)} />}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {errorMessage(error)}
        </p>
      )}
    </li>
  );
}

const SHORT: Record<SocialPlatform, string> = {
  instagram: 'IG',
  youtube: 'YT',
  facebook: 'FB',
  linkedin: 'IN',
};

export const titleOf = (post: SocialPost) =>
  post.youtube_title ?? (post.text.trim().split('\n')[0] || 'Untitled');

/** Views across platforms, or null before the first reading. */
function viewsOf(post: SocialPost): number | null {
  const measured = post.targets.filter((target) => target.views !== null);
  return measured.length ? measured.reduce((sum, target) => sum + (target.views ?? 0), 0) : null;
}

function whenOf(post: SocialPost): string {
  if (post.status === 'scheduled' && post.scheduled_at) return formatDateTime(post.scheduled_at);
  const posted = post.targets
    .map((target) => target.posted_at)
    .filter((at): at is string => Boolean(at))
    .sort()[0];
  if (posted) return timeAgo(posted);
  return STATUS[post.status].label;
}

export function Chips({ post }: { post: SocialPost }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {post.targets.map((target) => {
        const short = SHORT[target.platform];
        const [tone, text] =
          target.status === 'posted'
            ? ['bg-emerald-50 text-emerald-800', `${short} ✓`]
            : target.status === 'failed'
              ? ['bg-red-50 text-red-700', `${short} failed`]
              : target.status === 'publishing'
                ? ['bg-amber-50 text-amber-800', `${short} …`]
                : ['bg-zinc-100 text-zinc-600', short];
        return (
          <span
            key={target.id}
            className={`rounded-md px-2 py-0.5 text-xs font-semibold ${tone}`}
            title={target.error ?? undefined}
          >
            {text}
          </span>
        );
      })}
    </span>
  );
}

/** One reel in the preview feed: the video, and what will be posted beside it. */
function FeedItem({
  post,
  active,
  near,
  index,
  register,
}: {
  post: SocialPost;
  active: boolean;
  near: boolean;
  index: number;
  register: (index: number, element: HTMLElement | null) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (active) {
      element.currentTime = 0;
      // Autoplay with sound can be refused by the browser; the controls still work.
      void element.play().catch(() => undefined);
    } else {
      element.pause();
    }
  }, [active]);

  return (
    <section
      ref={(element) => register(index, element)}
      data-index={index}
      className="flex h-[100dvh] snap-start snap-always flex-col items-center justify-center gap-4 px-4 py-6 md:flex-row md:gap-8"
      aria-label={titleOf(post)}
    >
      <video
        ref={video}
        src={post.video_url ?? undefined}
        poster={post.thumbnail_url ?? undefined}
        controls
        loop
        playsInline
        preload={near ? 'auto' : 'none'}
        className="aspect-[9/16] h-[70dvh] max-w-full shrink-0 rounded-2xl bg-black object-contain md:h-[90dvh]"
      />
      <div className="w-full max-w-sm space-y-3 text-white md:max-h-[90dvh] md:overflow-y-auto">
        <p className="text-accent-ink text-sm font-semibold">{whenOf(post)}</p>
        {post.youtube_title && (
          <p className="text-lg leading-snug font-semibold">{post.youtube_title}</p>
        )}
        <p className="line-clamp-6 text-sm whitespace-pre-wrap text-zinc-300 md:line-clamp-none">
          {post.text}
        </p>
        <Chips post={post} />
        <UploadNow post={post} dark />
      </div>
    </section>
  );
}

/**
 * Every reel with a video, as a vertical feed like Reels: scroll or swipe from one to the
 * next, or use the arrows. Only the reel in view plays.
 */
export function PreviewFeed({
  posts,
  startId,
  onClose,
}: {
  posts: SocialPost[];
  startId: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const items = useRef<(HTMLElement | null)[]>([]);
  const [active, setActive] = useState(() =>
    Math.max(
      0,
      posts.findIndex((post) => post.id === startId),
    ),
  );

  const go = useCallback(
    (index: number) => {
      const target = Math.min(posts.length - 1, Math.max(0, index));
      items.current[target]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [posts.length],
  );

  useEffect(() => {
    dialog.current?.showModal();
    items.current[active]?.scrollIntoView({ block: 'start' });
    // Opening jumps straight to the chosen reel; later moves scroll smoothly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { threshold: 0.6 },
    );
    for (const element of items.current) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [posts.length]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'ArrowDown' || event.key === 'j') {
        event.preventDefault();
        go(active + 1);
      } else if (event.key === 'ArrowUp' || event.key === 'k') {
        event.preventDefault();
        go(active - 1);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, go]);

  const round =
    'flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-xl font-semibold text-white hover:bg-white/30 disabled:opacity-30';

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label="Reel preview"
      className="m-0 h-[100dvh] max-h-none w-screen max-w-none bg-black p-0 backdrop:bg-black"
    >
      <div className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain">
        {posts.map((post, index) => (
          <FeedItem
            key={post.id}
            post={post}
            index={index}
            active={index === active}
            near={Math.abs(index - active) <= 1}
            register={(i, element) => {
              items.current[i] = element;
            }}
          />
        ))}
      </div>
      <div className="fixed top-4 right-4 flex items-center gap-3">
        <span className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold text-white tabular-nums">
          {active + 1} / {posts.length}
        </span>
        <button
          onClick={() => dialog.current?.close()}
          className={round}
          aria-label="Close preview"
        >
          ✕
        </button>
      </div>
      <div className="fixed right-4 bottom-1/2 flex translate-y-1/2 flex-col gap-3">
        <button
          onClick={() => go(active - 1)}
          disabled={active === 0}
          className={round}
          aria-label="Previous reel"
        >
          ↑
        </button>
        <button
          onClick={() => go(active + 1)}
          disabled={active === posts.length - 1}
          className={round}
          aria-label="Next reel"
        >
          ↓
        </button>
      </div>
    </dialog>
  );
}

function ReelCard({
  post,
  selected,
  onSelect,
  onPreview,
  drag,
}: {
  post: SocialPost;
  selected: boolean;
  onSelect: () => void;
  onPreview: () => void;
  drag?: {
    onStart: () => void;
    onDrop: () => void;
    over: boolean;
    setOver: (over: boolean) => void;
  };
}) {
  const views = viewsOf(post);
  const picture = post.thumbnail_url ?? post.image_url;
  const accounts = [...new Set(post.targets.map((target) => target.account_name))].join(' · ');
  return (
    <div
      draggable={Boolean(drag)}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        drag?.onStart();
      }}
      onDragOver={(event) => {
        if (!drag) return;
        event.preventDefault();
        drag.setOver(true);
      }}
      onDragLeave={() => drag?.setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        drag?.setOver(false);
        drag?.onDrop();
      }}
      className={`relative flex flex-col overflow-hidden rounded-xl bg-white ring-1 transition ${selected ? 'ring-accent ring-2' : 'ring-zinc-200 hover:ring-zinc-400'} ${drag?.over ? 'translate-y-1 ring-2 ring-orange-300' : ''} ${drag ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`${titleOf(post)}: show its controls`}
        className="flex flex-1 flex-col text-left"
      >
        <div className="relative aspect-[9/16] w-full bg-zinc-200">
          {picture ? (
            // eslint-disable-next-line @next/next/no-img-element -- served by the API
            <img
              src={picture}
              alt=""
              loading="lazy"
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-zinc-200 to-zinc-300 text-3xl text-zinc-400">
              ▶
            </div>
          )}
          {views !== null && (
            <span className="absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-sm font-semibold text-white">
              ▶ {views.toLocaleString()}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3">
          <span className="text-accent-ink text-sm font-semibold">{whenOf(post)}</span>
          <span className="line-clamp-2 text-sm leading-snug font-semibold">{titleOf(post)}</span>
          <span className="truncate text-xs text-zinc-500">{accounts}</span>
          <span className="mt-auto pt-1">
            <Chips post={post} />
          </span>
        </div>
      </button>
      {post.video_url && (
        <button
          type="button"
          onClick={onPreview}
          className="absolute top-2 right-2 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-orange-400"
          aria-label={`Preview ${titleOf(post)}`}
        >
          ▶ Preview
        </button>
      )}
    </div>
  );
}

const grid = 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7';

function Section({
  title,
  count,
  note,
  children,
}: {
  title: string;
  count: number | null;
  note: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-zinc-500">{title}</span>
        {count !== null && (
          <span className="rounded-md bg-zinc-200 px-2 py-0.5 text-xs font-semibold">{count}</span>
        )}
        <span className="text-sm font-normal text-zinc-500">{note}</span>
      </h2>
      {children}
    </section>
  );
}

/** Moves `id` to where `target` is, keeping everything else in order. */
function moved(ids: string[], id: string, target: string): string[] {
  const rest = ids.filter((item) => item !== id);
  rest.splice(ids.indexOf(target), 0, id);
  return rest;
}

/** Up next (drag to reorder), anything needing a decision, and everything posted. */
export function PostQueue({ onEdit }: { onEdit: (post: SocialPost) => void }) {
  const queue = useSocialPosts('queue');
  const posted = useSocialPosts('posted');
  const board = useSocialDashboard();
  const reorder = useReorderQueue();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);

  // Up next is sorted by time, so every queued post must be loaded, not just the first page.
  useEffect(() => {
    if (queue.hasNextPage && !queue.isFetchingNextPage) void queue.fetchNextPage();
  }, [queue.hasNextPage, queue.isFetchingNextPage, queue]);

  const waiting = queue.data?.pages.flatMap((page) => page.items) ?? [];
  const scheduled = waiting
    .filter((post) => post.status === 'scheduled' && post.scheduled_at)
    .sort((a, b) => Date.parse(a.scheduled_at ?? '') - Date.parse(b.scheduled_at ?? ''));
  const done = posted.data?.pages.flatMap((page) => page.items) ?? [];
  // shortcut: partly posted reels are found among the posted pages loaded so far,
  // so an old one beyond them shows here only once Load more reaches it.
  const failed = [...waiting, ...done].filter(
    (post) =>
      post.status === 'failed' ||
      (post.status === 'partly_posted' &&
        post.targets.some((target) => target.status === 'failed')),
  );
  const pending = waiting.filter((post) => post.status !== 'scheduled' && post.status !== 'failed');
  // A reel opened from the Failed section shows its details there, not further down.
  const selectedFailed = failed.some((post) => post.id === selectedId);
  const selected = [...waiting, ...done].find((post) => post.id === selectedId) ?? null;
  // The feed follows the page's order: up next, then what needs you, then what is posted.
  const watchable = [...scheduled, ...pending, ...done].filter((post) => post.video_url);
  const order = scheduled.map((post) => post.id);
  const position = selected ? order.indexOf(selected.id) : -1;

  function select(post: SocialPost) {
    setSelectedId((current) => (current === post.id ? null : post.id));
  }

  function drop(target: string) {
    if (dragId && dragId !== target) reorder.mutate(moved(order, dragId, target));
    setDragId(null);
  }

  function shift(by: -1 | 1) {
    if (!selected || position < 0) return;
    const target = order[position + by];
    if (target) reorder.mutate(moved(order, selected.id, target));
  }

  const detail = selected && (
    <Card>
      <ul>
        <PostItem post={selected} onEdit={onEdit} />
      </ul>
      {position >= 0 && order.length > 1 && (
        <div className="flex flex-wrap gap-2 border-t border-zinc-100 px-4 py-3">
          <button
            onClick={() => shift(-1)}
            disabled={position === 0 || reorder.isPending}
            className={button}
          >
            ← Move earlier
          </button>
          <button
            onClick={() => shift(1)}
            disabled={position === order.length - 1 || reorder.isPending}
            className={button}
          >
            Move later →
          </button>
        </div>
      )}
    </Card>
  );

  return (
    <div className="space-y-8">
      {previewId && watchable.length > 0 && (
        <PreviewFeed posts={watchable} startId={previewId} onClose={() => setPreviewId(null)} />
      )}
      <Section
        title="Failed"
        count={failed.length}
        note={
          failed.length
            ? 'Did not go up somewhere. Open one to see why, then Upload now.'
            : 'Nothing failed.'
        }
      >
        {failed.length > 0 && (
          <div className={grid}>
            {failed.map((post) => (
              <ReelCard
                key={post.id}
                post={post}
                selected={post.id === selectedId}
                onSelect={() => select(post)}
                onPreview={() => setPreviewId(post.id)}
              />
            ))}
          </div>
        )}
        {selectedFailed && detail}
      </Section>

      <Section
        title="Up next"
        count={scheduled.length}
        note={
          reorder.isPending
            ? 'Saving the new order…'
            : 'Drag a reel to change the order. The times stay; the reels move.'
        }
      >
        {queue.isPending ? (
          <Loading rows={2} />
        ) : queue.isError ? (
          <ErrorNote message={errorMessage(queue.error)} onRetry={() => queue.refetch()} />
        ) : scheduled.length === 0 ? (
          <p className="text-zinc-500">Nothing waiting. Make reels on the Mac, then use Upload.</p>
        ) : (
          <div className={grid}>
            {scheduled.map((post) => (
              <ReelCard
                key={post.id}
                post={post}
                selected={post.id === selectedId}
                onSelect={() => select(post)}
                onPreview={() => setPreviewId(post.id)}
                drag={{
                  onStart: () => setDragId(post.id),
                  onDrop: () => drop(post.id),
                  over: overId === post.id && dragId !== post.id,
                  setOver: (over) => setOverId(over ? post.id : null),
                }}
              />
            ))}
          </div>
        )}
        {reorder.isError && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(reorder.error)}
          </p>
        )}
      </Section>

      {pending.length > 0 && (
        <Section title="Needs you" count={pending.length} note="Drafts to approve.">
          <div className={grid}>
            {pending.map((post) => (
              <ReelCard
                key={post.id}
                post={post}
                selected={post.id === selectedId}
                onSelect={() => select(post)}
                onPreview={() => setPreviewId(post.id)}
              />
            ))}
          </div>
        </Section>
      )}

      {!selectedFailed && detail}

      <Section title="Posted" count={board.data?.posted_total ?? null} note="Newest first">
        {posted.isPending ? (
          <Loading rows={2} />
        ) : posted.isError ? (
          <ErrorNote message={errorMessage(posted.error)} onRetry={() => posted.refetch()} />
        ) : done.length === 0 ? (
          <Empty>Nothing posted yet.</Empty>
        ) : (
          <div className={grid}>
            {done.map((post) => (
              <ReelCard
                key={post.id}
                post={post}
                selected={post.id === selectedId}
                onSelect={() => select(post)}
                onPreview={() => setPreviewId(post.id)}
              />
            ))}
          </div>
        )}
        <LoadMore
          show={posted.hasNextPage}
          busy={posted.isFetchingNextPage}
          onClick={() => posted.fetchNextPage()}
        />
      </Section>
    </div>
  );
}
