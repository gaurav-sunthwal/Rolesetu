'use client';

import { useRef, useState } from 'react';

import { Badge, Card, Empty, button, pill, pillRow } from '@/components/ui';
import { NUMBERS_FROM, REDDIT_POSTS, REDDIT_REPLIES } from '@/lib/reddit-posts';

type Item = {
  id: string;
  kind: 'post' | 'reply';
  where: string;
  heading: string;
  /** Copied on its own: Reddit has separate boxes for the title and the text. */
  title?: string;
  text: string;
  comment?: string;
  dated?: true;
  link: { label: string; href: string };
};

const ITEMS: Item[] = [
  ...REDDIT_POSTS.map((post) => ({
    id: post.id,
    kind: 'post' as const,
    where: `r/${post.subreddit}`,
    heading: post.title,
    title: post.title,
    text: post.text,
    comment: post.comment,
    dated: post.dated,
    link: {
      label: `Open r/${post.subreddit}`,
      href: `https://www.reddit.com/r/${post.subreddit}/submit?type=TEXT`,
    },
  })),
  ...REDDIT_REPLIES.map((reply) => ({
    id: reply.id,
    kind: 'reply' as const,
    where: 'Reply',
    heading: reply.when,
    text: reply.text,
    link: {
      label: 'Find threads',
      href: `https://www.reddit.com/search/?q=${encodeURIComponent(reply.search)}&sort=new`,
    },
  })),
];

const VIEWS = [
  { value: 'post', label: 'Posts' },
  { value: 'reply', label: 'Replies' },
  { value: 'deleted', label: 'Deleted' },
] as const;
type View = (typeof VIEWS)[number]['value'];

// shortcut: deletions live in this browser only; move them to the API if a second person posts.
const STORAGE_KEY = 'rolesetu-admin-reddit-deleted';

function readDeleted(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** How many of the queue are listed at once; deleting one brings in the next. */
const SHOWN = 10;

/** One thing to paste into Reddit, with its own copy button. */
function CopyBlock({ label, text, strong }: { label: string; text: string; strong?: boolean }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 2000);
  }

  return (
    <div className="px-5 py-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-ink-3 text-xs font-medium">{label}</h3>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy: ${label}`}
          className={`${button} h-8 px-3 text-xs`}
        >
          <span aria-live="polite">
            {state === 'copied' ? 'Copied' : state === 'failed' ? 'Select it by hand' : 'Copy'}
          </span>
        </button>
      </div>
      <p
        className={`max-w-[68ch] break-words whitespace-pre-wrap ${strong ? 'text-ink text-lg leading-7 font-medium' : 'text-ink-2 text-sm leading-6'}`}
      >
        {text}
      </p>
    </div>
  );
}

export function RedditPosts() {
  const [deleted, setDeleted] = useState(readDeleted);
  const [view, setView] = useState<View>('post');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [justDeleted, setJustDeleted] = useState<string | null>(null);
  const detail = useRef<HTMLDivElement>(null);

  const inView = (value: View) =>
    ITEMS.filter((item) =>
      value === 'deleted'
        ? deleted.includes(item.id)
        : item.kind === value && !deleted.includes(item.id),
    );
  const queue = inView(view);
  const items = view === 'deleted' ? queue : queue.slice(0, SHOWN);
  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;

  function save(next: string[]) {
    setDeleted(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage is blocked: the change lasts until the page is reloaded.
    }
  }

  function remove(item: Item) {
    const index = items.indexOf(item);
    setSelectedId((queue[index + 1] ?? queue[index - 1])?.id ?? null);
    save([...deleted, item.id]);
    setJustDeleted(item.id);
  }

  function restore(id: string) {
    save(deleted.filter((other) => other !== id));
    setJustDeleted(null);
  }

  function open(id: string) {
    setSelectedId(id);
    // On a phone the post is below the list; on a wide screen it is already in sight.
    if (window.matchMedia('(max-width: 1023px)').matches) detail.current?.scrollIntoView();
  }

  return (
    <div className="space-y-4">
      <div className={pillRow}>
        {VIEWS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => setView(value)}
            className={pill(view === value)}
          >
            {label} <span className="tabular-nums opacity-60">{inView(value).length}</span>
          </button>
        ))}
      </div>

      <div role="status">
        {justDeleted && (
          <div className="bg-raised flex items-center justify-between gap-3 rounded-xl py-2 pr-2 pl-4">
            <p className="text-ink-2 text-sm">Deleted from your list</p>
            <button
              type="button"
              onClick={() => restore(justDeleted)}
              className={`${button} h-8 px-3 text-xs`}
            >
              Undo
            </button>
          </div>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            {items.length === 0 ? (
              <Empty>
                {view === 'deleted'
                  ? 'Nothing deleted yet. Delete a post here once it is on Reddit.'
                  : view === 'post'
                    ? 'All posts are used.'
                    : 'All replies are used.'}
              </Empty>
            ) : (
              <ul className="divide-line divide-y">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => open(item.id)}
                      aria-current={selected?.id === item.id ? 'true' : undefined}
                      className={`hover:bg-raised block w-full px-4 py-3 text-left transition-colors duration-150 ${selected?.id === item.id ? 'bg-raised' : ''}`}
                    >
                      <span className="mb-1 flex items-center justify-between gap-3">
                        <span className="text-ink-3 truncate text-xs">{item.where}</span>
                        {item.dated && <Badge tone="amber">Use soon</Badge>}
                      </span>
                      <span className="text-ink line-clamp-2 text-sm font-medium">
                        {item.heading}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {queue.length > items.length && (
              <p className="border-line text-ink-3 border-t px-4 py-3 text-xs">
                Next {items.length} of {queue.length}. Delete one and the next takes its place.
              </p>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="text-ink mb-2 text-sm font-medium">Before you post</h2>
            <ul className="text-ink-2 list-disc space-y-1.5 pl-4 text-sm">
              <li>Publish the post, then add the comment under it yourself.</li>
              <li>Skip the comment where the community bans links.</li>
              <li>One community per post. Repeats are removed as spam.</li>
              <li>Keep the “I built it” part, and answer the comments you get.</li>
              <li>“Use soon” posts quote numbers from {NUMBERS_FROM}.</li>
            </ul>
          </Card>
        </div>

        <div ref={detail} className="scroll-mt-20">
          <Card className="overflow-hidden">
            {selected ? (
              // Keyed, so a "Copied" label never carries over to the next post.
              <div key={selected.id}>
                <div className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="text-ink truncate text-sm font-medium">{selected.where}</span>
                    {selected.dated && <Badge tone="amber">Use soon</Badge>}
                  </div>
                  <div className="flex gap-2">
                    {deleted.includes(selected.id) ? (
                      <button type="button" onClick={() => restore(selected.id)} className={button}>
                        Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => remove(selected)}
                        className={`${button} text-bad!`}
                      >
                        Delete
                      </button>
                    )}
                    <a
                      href={selected.link.href}
                      target="_blank"
                      rel="noreferrer"
                      className="bg-ink inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-sm font-medium whitespace-nowrap text-white transition-opacity duration-150 hover:opacity-90"
                    >
                      {selected.link.label}
                    </a>
                  </div>
                </div>
                <div className="divide-line divide-y">
                  {selected.title && <CopyBlock label="Title" text={selected.title} strong />}
                  {selected.kind === 'reply' && (
                    <p className="text-ink-2 px-5 py-4 text-sm">
                      Use when:{' '}
                      {selected.heading.charAt(0).toLowerCase() + selected.heading.slice(1)}. Change
                      a line or two so it answers their question.
                    </p>
                  )}
                  <CopyBlock
                    label={selected.kind === 'post' ? 'Post' : 'Reply'}
                    text={selected.text}
                  />
                  {selected.comment && (
                    <CopyBlock label="First comment, with our link" text={selected.comment} />
                  )}
                </div>
              </div>
            ) : (
              <Empty>Pick something from the list to copy it.</Empty>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
