import type { ReactNode } from 'react';

import { CountUp } from '@/components/CountUp';

// Status colours carry meaning only, and stay toned down to sit inside the neutrals.
const TONES = {
  zinc: 'bg-raised text-ink-2',
  green: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-800',
  red: 'bg-red-50 text-bad',
  blue: 'bg-blue-50 text-accent-ink',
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
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

/** The Rolesetu mark: a bridge (setu) drawn as one arc on a solid ink tile. */
export function BrandMark({ className = 'size-7' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`bg-ink inline-flex shrink-0 items-center justify-center rounded-lg text-white ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-[62%]" fill="none" stroke="currentColor">
        <path d="M3 17c3-7 15-7 18 0" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M8 13.2V17M16 13.2V17M12 12v5" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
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
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-ink text-2xl leading-tight font-medium sm:text-[28px]">{title}</h1>
        {subtitle && <p className="text-ink-2 mt-1.5 max-w-2xl text-sm text-pretty">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/** One figure: its name, the number, and a line of context. */
export function Metric({
  label,
  value,
  note,
  inset = false,
}: {
  label: ReactNode;
  value: string | number;
  note?: ReactNode;
  /** Inside another card: a quiet tint instead of a second card. */
  inset?: boolean;
}) {
  return (
    <section className={`p-4 ${inset ? 'bg-raised rounded-xl' : `${cardSurface} sm:p-5`}`}>
      <p className="text-ink-2 text-sm">{label}</p>
      <p className="text-ink mt-2 text-2xl leading-none font-medium tracking-tight break-words tabular-nums sm:text-[28px]">
        <CountUp value={value} />
      </p>
      {note && <p className={`mt-2.5 text-xs ${inset ? 'text-ink-2' : 'text-ink-3'}`}>{note}</p>}
    </section>
  );
}

/** A row of figures: two across on a phone (an odd last one fills its row), up to `columns` on a wide screen. */
export function MetricRow({
  children,
  columns = 4,
}: {
  children: ReactNode;
  columns?: 3 | 4 | 5 | 6;
}) {
  const wide = {
    3: 'sm:grid-cols-3',
    4: 'lg:grid-cols-4',
    5: 'sm:grid-cols-3 xl:grid-cols-5',
    6: 'sm:grid-cols-3 xl:grid-cols-6',
  }[columns];
  return (
    <div
      className={`grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>:last-child:nth-child(odd)]:col-span-2 ${wide}`}
    >
      {children}
    </div>
  );
}

export const cardSurface =
  'rounded-2xl bg-card ring-1 ring-line shadow-[0_1px_2px_rgb(0_0_0/0.04)]';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`${cardSurface} ${className}`}>{children}</section>;
}

function StateIcon({ tone, path }: { tone: string; path: string }) {
  return (
    <span className={`mx-auto mb-3 flex size-10 items-center justify-center rounded-xl ${tone}`}>
      <svg
        viewBox="0 0 24 24"
        className="size-[18px]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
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
      <StateIcon tone="bg-raised text-ink-3" path="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10" />
      <p className="text-ink-2 text-sm">{children}</p>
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
    <div role="status" aria-label="Loading" className="divide-line divide-y">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-4 py-4">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className={`h-3 ${ROW_WIDTHS[index % ROW_WIDTHS.length]}`} />
            <Skeleton className="h-2.5 w-1/4" />
          </div>
          <Skeleton className="hidden h-5 w-16 rounded-md sm:block" />
        </div>
      ))}
    </div>
  );
}

/** Placeholder number cards, for a row of counts that is loading. */
export function StatsLoading({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={`${cardSurface} space-y-3 p-5`}>
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-7 w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="px-4 py-12 text-center">
      <StateIcon
        tone="bg-red-50 text-bad"
        path="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0"
      />
      <p className="text-ink text-sm font-medium">This did not load</p>
      <p className="text-ink-2 mx-auto mt-1 max-w-sm text-sm">{message}</p>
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
    <div className="load-more border-line border-t px-4 py-3 text-center">
      <button onClick={onClick} disabled={busy} className={button}>
        {busy ? 'Loading…' : 'Load more'}
      </button>
    </div>
  );
}

/** A segmented switch between the views of one section. */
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
      className="bg-raised flex w-full gap-1 rounded-[10px] p-1 sm:w-auto"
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
            className={`h-9 flex-1 rounded-md px-3 text-sm whitespace-nowrap transition-colors duration-150 sm:h-8 sm:flex-none ${active ? 'bg-card text-ink ring-line font-medium shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1' : 'text-ink-2 hover:text-ink'}`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export const th = 'px-3 py-2.5 text-left text-xs font-medium whitespace-nowrap text-ink-3 sm:px-4';
export const td = 'px-3 py-3 align-middle sm:px-4';

// Taller on a phone, where a finger does the pressing.
const control =
  'inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 sm:h-9 sm:px-3.5';
export const button = `${control} bg-card text-ink ring-1 ring-line shadow-[0_1px_2px_rgb(0_0_0/0.04)] hover:bg-raised`;
/** The one action a form is there for. */
export const primaryButton = `${control} bg-ink text-white hover:bg-ink/85`;
export const dangerButton = `${control} bg-bad text-white hover:bg-red-700`;
/** Anything typed into or picked from. Add a width where it is used. */
export const field =
  'h-10 rounded-lg border border-field bg-card px-3 text-sm font-normal text-ink transition-colors duration-150 placeholder:text-ink-3 focus:border-accent focus:outline-2 focus:outline-offset-0 focus:outline-accent/25 sm:h-9';

/** A filter button; `active` is the one in use. */
export const pill = (active: boolean) =>
  `inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-sm whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.98] sm:h-8 sm:px-3 ${active ? 'bg-ink font-medium text-white' : 'bg-card text-ink-2 ring-1 ring-line hover:text-ink'}`;

/**
 * A row of filter pills. On a phone it scrolls sideways in one line instead of
 * wrapping into a tall block that pushes the list off the screen.
 */
export const pillRow =
  '-mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 sm:py-0';
