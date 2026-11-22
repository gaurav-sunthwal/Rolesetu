import type { ReactNode } from 'react';

const TONES = {
  zinc: 'bg-zinc-100 text-zinc-700 ring-zinc-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
} as const;

export function Badge({
  children,
  tone = 'zinc',
}: {
  children: ReactNode;
  tone?: keyof typeof TONES;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

/** The Rolesetu mark: a gradient tile with an R. */
export function BrandMark({ className = 'size-8 text-sm' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-indigo-500 via-violet-500 to-sky-400 font-black text-white shadow-md shadow-indigo-500/30 ${className}`}
    >
      R
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="animate-rise mb-5 flex flex-col gap-3 sm:mb-7 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-zinc-500">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export const cardSurface =
  'rounded-2xl bg-white/85 shadow-[0_1px_2px_rgb(15_23_42/0.04),0_12px_32px_-16px_rgb(15_23_42/0.18)] ring-1 ring-zinc-900/[0.06] backdrop-blur';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`${cardSurface} animate-rise ${className}`}>{children}</section>;
}

function StateIcon({ tone, path }: { tone: string; path: string }) {
  return (
    <span className={`mx-auto mb-3 flex size-11 items-center justify-center rounded-2xl ${tone}`}>
      <svg
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={path} />
      </svg>
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="px-4 py-12 text-center">
      <StateIcon
        tone="bg-zinc-100 text-zinc-400"
        path="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10"
      />
      <p className="text-sm text-zinc-500">{children}</p>
    </div>
  );
}

/** One shimmering placeholder shape. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`skeleton block ${className}`} />;
}

// Varied widths read as real rows of text rather than a striped block.
const ROW_WIDTHS = ['w-3/5', 'w-2/5', 'w-4/5', 'w-1/2', 'w-2/3', 'w-1/3'];

/** Placeholder rows shown while a list or card is loading, shaped like the list it replaces. */
export function Loading({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="divide-y divide-zinc-100">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={`h-3.5 ${ROW_WIDTHS[index % ROW_WIDTHS.length]}`} />
            <Skeleton className="h-2.5 w-1/4" />
          </div>
          <Skeleton className="hidden h-6 w-16 rounded-full sm:block" />
        </div>
      ))}
    </div>
  );
}

/** Placeholder number tiles, for a grid of counts that is loading. */
export function StatsLoading({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={`${cardSurface} space-y-3 p-4`}>
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-6 w-full" />
        </div>
      ))}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="px-4 py-12 text-center">
      <StateIcon
        tone="bg-rose-50 text-rose-500"
        path="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0"
      />
      <p className="text-sm font-semibold text-zinc-900">This did not load</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-zinc-500">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className={`${button} mt-4`}>
          Try again
        </button>
      )}
    </div>
  );
}

export function LoadMore({
  show,
  busy,
  onClick,
}: {
  show: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  if (!show) return null;
  return (
    <div className="border-t border-zinc-100 px-4 py-3 text-center">
      <button onClick={onClick} disabled={busy} className={button}>
        {busy ? 'Loading…' : 'Load more'}
      </button>
    </div>
  );
}

/** A segmented switch between the sections of one page. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex w-full gap-1 rounded-full bg-zinc-900/[0.05] p-1 ring-1 ring-zinc-900/[0.04] sm:w-auto"
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={`flex-1 rounded-full px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition sm:flex-none ${active ? 'bg-white text-zinc-950 shadow-sm ring-1 ring-zinc-900/5' : 'text-zinc-500 hover:text-zinc-900'}`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export const th =
  'px-3 py-2.5 text-left text-[11px] font-semibold tracking-wider whitespace-nowrap text-zinc-400 uppercase sm:px-4';
export const td = 'px-3 py-3 align-middle sm:px-4';
export const button =
  'rounded-full bg-white px-4 py-1.5 text-sm font-semibold shadow-sm ring-1 ring-zinc-900/10 transition hover:bg-zinc-50 active:scale-[0.98] disabled:opacity-60';

/** A filter button; `active` is the one in use. */
export const pill = (active: boolean) =>
  `shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition ${active ? 'bg-zinc-900 text-white shadow-md shadow-zinc-900/20' : 'bg-white/80 text-zinc-600 ring-1 ring-zinc-900/10 hover:text-zinc-950'}`;

/**
 * A row of filter pills. On a phone it scrolls sideways in one line instead of
 * wrapping into a tall block that pushes the list off the screen.
 */
export const pillRow =
  '-mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0';
