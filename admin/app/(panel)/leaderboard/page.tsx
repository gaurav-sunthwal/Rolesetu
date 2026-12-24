'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { BarList } from '@/components/charts';
import { TopFive } from '@/components/TopFive';
import {
  Badge,
  Card,
  Empty,
  ErrorNote,
  Loading,
  Metric,
  MetricRow,
  PageHeader,
  pill,
  pillRow,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDate, timeAgo } from '@/lib/format';
import type { Leaderboard, LeaderFeature, LeaderRow } from '@/lib/types';

const PERIODS = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: 'All time', days: null },
] as const;

const n = (value: number) => value.toLocaleString();

export default function LeaderboardPage() {
  const [days, setDays] = useState<number | null>(30);
  const [open, setOpen] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ['leaderboard', days],
    queryFn: () => api<Leaderboard>(`/admin/leaderboard?limit=50${days ? `&days=${days}` : ''}`),
  });

  return (
    <>
      <PageHeader
        title="Leaderboard"
        subtitle="Who uses Rolesetu most, and which features they use. Counted from what each feature already records."
      >
        <div className={pillRow} role="group" aria-label="Period">
          {PERIODS.map((period) => (
            <button
              key={period.label}
              className={pill(days === period.days)}
              aria-pressed={days === period.days}
              onClick={() => setDays(period.days)}
            >
              {period.label}
            </button>
          ))}
        </div>
      </PageHeader>

      {query.isPending ? (
        <Card>
          <Loading rows={8} />
        </Card>
      ) : query.isError ? (
        <Card>
          <ErrorNote message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        </Card>
      ) : query.data.users.length === 0 ? (
        <Card>
          <Empty>Nobody used Rolesetu in this period.</Empty>
        </Card>
      ) : (
        <Board data={query.data} open={open} onToggle={(id) => setOpen(open === id ? null : id)} />
      )}
    </>
  );
}

function Board({
  data,
  open,
  onToggle,
}: {
  data: Leaderboard;
  open: string | null;
  onToggle: (id: string) => void;
}) {
  const labels = Object.fromEntries(data.features.map((f) => [f.key, f.label]));
  const totalActions = Object.values(data.totals).reduce((sum, value) => sum + value, 0);
  const most = Math.max(1, ...data.users.map((user) => user.total_actions));
  const [podium, rest] = [data.users.slice(0, 3), data.users.slice(3)];

  return (
    <div className="space-y-6">
      <MetricRow columns={3}>
        <Metric label="Active users" value={n(data.active_users)} />
        <Metric label="Actions" value={n(totalActions)} />
        <Metric
          label="Most used feature"
          value={(() => {
            const top = Object.entries(data.totals).sort((a, b) => b[1] - a[1])[0];
            return top ? (labels[top[0]] ?? top[0]) : '–';
          })()}
        />
      </MetricRow>

      <FeatureMix features={data.features} totals={data.totals} />

      <section aria-labelledby="top-three">
        <h2 id="top-three" className="mb-3 font-medium">
          Top users
        </h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {podium.map((user) => (
            <PodiumCard key={user.user_id} user={user} labels={labels} most={most} />
          ))}
        </div>
      </section>

      {rest.length > 0 ? (
        <Card>
          <h2 className="text-ink px-4 pt-4 text-[15px] font-medium">Everyone else</h2>
          <p className="text-ink-3 px-4 pb-3 text-sm">
            Open a person to see every feature they used.
          </p>
          <TopFive>
            <ol className="divide-line border-line divide-y border-t">
              {rest.map((user) => (
                <UserRow
                  key={user.user_id}
                  user={user}
                  labels={labels}
                  most={most}
                  features={data.features}
                  open={open === user.user_id}
                  onToggle={() => onToggle(user.user_id)}
                />
              ))}
            </ol>
          </TopFive>
        </Card>
      ) : null}
    </div>
  );
}

/** What the whole user base used in the period, biggest first. */
function FeatureMix({
  features,
  totals,
}: {
  features: LeaderFeature[];
  totals: Record<string, number>;
}) {
  const used = features
    .map((feature) => ({ label: feature.label, value: totals[feature.key] ?? 0 }))
    .filter((feature) => feature.value > 0)
    .sort((a, b) => b.value - a.value);
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-ink mb-4 text-[15px] font-medium">Features used by everyone</h2>
      <BarList
        unit="times each feature was used"
        rows={used.map((row, index) => ({ ...row, lead: index === 0 }))}
      />
    </Card>
  );
}

function Avatar({ user, size = 'md' }: { user: LeaderRow; size?: 'md' | 'lg' }) {
  const letter = (user.name || user.email).charAt(0).toUpperCase();
  return (
    <span
      aria-hidden
      className={`bg-ink flex shrink-0 items-center justify-center rounded-full font-medium text-white ${size === 'lg' ? 'size-12 text-lg' : 'size-9 text-sm'}`}
    >
      {letter}
    </span>
  );
}

function Status({ user }: { user: LeaderRow }) {
  return (
    <span className="flex flex-wrap gap-1">
      {user.plan === 'pro' ? <Badge tone="blue">Pro</Badge> : <Badge>Free</Badge>}
      {user.extension_connected ? <Badge tone="green">Extension</Badge> : null}
      {user.gmail_connected ? <Badge tone="amber">Gmail</Badge> : null}
      {!user.has_resume ? <Badge tone="red">No resume</Badge> : null}
    </span>
  );
}

/** How much this person did next to the most active one. */
function ActionsBar({ user, most }: { user: LeaderRow; most: number }) {
  return (
    <span className="bg-raised block h-1.5 w-full overflow-hidden rounded-full" aria-hidden>
      <span
        className={`animate-grow block h-full origin-left rounded-full ${user.rank === 1 ? 'bg-accent' : 'bg-ink-3'}`}
        style={{ width: `${Math.min(100, (user.total_actions / Math.max(1, most)) * 100)}%` }}
      />
    </span>
  );
}

function TopFeatures({ user, labels }: { user: LeaderRow; labels: Record<string, string> }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {user.top_features.map((key) => (
        <Badge key={key}>
          {labels[key] ?? key}
          <span className="text-ink ml-1.5 tabular-nums">{n(user.features[key] ?? 0)}</span>
        </Badge>
      ))}
    </span>
  );
}

function PodiumCard({
  user,
  labels,
  most,
}: {
  user: LeaderRow;
  labels: Record<string, string>;
  most: number;
}) {
  return (
    <Card className={`flex flex-col p-5`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar user={user} size="lg" />
          <div className="min-w-0">
            <p className="truncate font-medium">{user.name || user.email.split('@')[0]}</p>
            <p className="text-ink-3 truncate text-xs">{user.email}</p>
          </div>
        </div>
        <span
          className={`shrink-0 text-xl font-medium tabular-nums ${user.rank === 1 ? 'text-accent' : 'text-ink-3'}`}
        >
          #{user.rank}
        </span>
      </div>
      {user.headline ? (
        <p className="text-ink-2 mt-3 line-clamp-2 text-sm">{user.headline}</p>
      ) : null}
      <div className="mt-3">
        <Status user={user} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="Actions" value={n(user.total_actions)} />
        <Stat label="Active days" value={n(user.active_days)} />
        <Stat label="Last seen" value={timeAgo(user.last_active_at)} />
      </dl>
      <div className="mt-4">
        <ActionsBar user={user} most={most} />
      </div>
      <div className="mt-3">
        <TopFeatures user={user} labels={labels} />
      </div>
      <Link
        href={`/users/${user.user_id}`}
        className="text-accent-ink mt-4 text-sm font-medium hover:underline"
      >
        Open profile
      </Link>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-raised rounded-lg px-2 py-2">
      <dt className="text-ink-3 text-[0.6875rem] font-medium">{label}</dt>
      <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function UserRow({
  user,
  labels,
  most,
  features,
  open,
  onToggle,
}: {
  user: LeaderRow;
  labels: Record<string, string>;
  most: number;
  features: LeaderFeature[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="hover:bg-raised grid w-full grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-3 px-4 py-3 text-left md:grid-cols-[2.5rem_minmax(0,2fr)_minmax(0,2fr)_6rem]"
      >
        <span className="text-ink-3 text-center text-sm font-medium tabular-nums">
          #{user.rank}
        </span>
        <span className="flex min-w-0 items-center gap-3">
          <Avatar user={user} />
          <span className="min-w-0">
            <span className="block truncate font-medium">
              {user.name || user.email.split('@')[0]}
            </span>
            <span className="text-ink-3 block truncate text-xs">{user.headline || user.email}</span>
          </span>
        </span>
        <span className="col-start-2 flex flex-col gap-1.5 md:col-start-auto">
          <ActionsBar user={user} most={most} />
          <TopFeatures user={user} labels={labels} />
        </span>
        <span className="col-start-2 text-sm md:col-start-auto md:text-right">
          <span className="font-medium tabular-nums">{n(user.total_actions)}</span>
          <span className="text-ink-3"> actions</span>
          <span className="text-ink-3 block text-xs">{user.active_days} active days</span>
        </span>
      </button>
      {open ? <UserDetail user={user} features={features} /> : null}
    </li>
  );
}

/** Every feature for one user, used ones first, with their profile beside it. */
function UserDetail({ user, features }: { user: LeaderRow; features: LeaderFeature[] }) {
  const rows = features
    .map((feature) => ({ label: feature.label, value: user.features[feature.key] ?? 0 }))
    .sort((a, b) => b.value - a.value);
  return (
    <div className="bg-raised grid gap-6 px-4 py-5 md:grid-cols-[1fr_2fr] md:pl-16">
      <div className="space-y-2 text-sm">
        <Status user={user} />
        <p className="text-ink-2">{user.email}</p>
        {user.location ? <p className="text-ink-3">{user.location}</p> : null}
        <p className="text-ink-3">Joined {formatDate(user.joined_at)}</p>
        <p className="text-ink-3">Last active {timeAgo(user.last_active_at)}</p>
        <Link
          href={`/users/${user.user_id}`}
          className="text-accent-ink inline-block font-medium hover:underline"
        >
          Open profile
        </Link>
      </div>
      <BarList unit="times each feature was used" rows={rows} />
    </div>
  );
}
