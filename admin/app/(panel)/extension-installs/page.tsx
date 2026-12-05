'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { ExtensionTimeline } from '@/components/ExtensionTimeline';
import { Card, Empty, ErrorNote, Loading, PageHeader, pillRow, td, th } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { InstallStats } from '@/lib/types';

const PRESETS = [
  { label: '24 h', hours: 24 },
  { label: '7 d', hours: 168 },
  { label: '30 d', hours: 720 },
  { label: '90 d', hours: 2160 },
] as const;

const REASONS: Record<string, string> = {
  no_account: 'Did not want an account',
  setup_failed: 'Could not get it set up',
  did_not_work: 'Did not work on their sites',
  not_job_hunting: 'Not job hunting now',
  privacy: 'Privacy',
  too_many_permissions: 'Too many permissions',
  did_not_understand: 'Did not understand it',
  just_testing: 'Just testing',
  other: 'Something else',
};

const n = (value: number) => value.toLocaleString();
const pct = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part * 100) / whole)}%` : '–';

function Metric({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-medium text-zinc-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">
        {typeof value === 'number' ? n(value) : value}
      </p>
      {note && <p className="mt-1 text-xs text-zinc-500">{note}</p>}
    </Card>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <h2 className="px-4 pt-4 font-semibold">{title}</h2>
      <p className="px-4 pb-3 text-sm text-zinc-500">{note}</p>
      {children}
    </Card>
  );
}

function Bar({ value, max, color = 'bg-accent' }: { value: number; max: number; color?: string }) {
  const width = max > 0 ? Math.max(2, Math.round((value * 100) / max)) : 0;
  return (
    <div className="h-2 flex-1 rounded-full bg-zinc-100" aria-hidden>
      <div className={`h-2 rounded-full ${color}`} style={{ width: `${width}%` }} />
    </div>
  );
}

function Funnel({ steps }: { steps: InstallStats['funnel'] }) {
  const first = steps[0]?.installs ?? 0;
  return (
    <ol className="space-y-3 px-4 pb-4">
      {steps.map((step, index) => (
        <li
          key={step.step}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:flex-nowrap"
        >
          <span className="w-full sm:w-64 sm:shrink-0">
            {index + 1}. {step.label}
          </span>
          <Bar value={step.installs} max={first} />
          <span className="shrink-0 text-right text-zinc-600 tabular-nums sm:w-36">
            {n(step.installs)} · {pct(step.installs, first)}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Groups({ rows, label }: { rows: InstallStats['by_os']; label: string }) {
  if (rows.length === 0) return <Empty>Nothing yet.</Empty>;
  return (
    <table className="w-full text-sm">
      <thead className="border-y border-zinc-200">
        <tr>
          <th className={th}>{label}</th>
          <th className={th}>Installs</th>
          <th className={th}>Connected</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-100">
        {rows.map((row) => (
          <tr key={row.label}>
            <td className={`${td} font-medium`}>{row.label}</td>
            <td className={`${td} tabular-nums`}>{n(row.installs)}</td>
            <td className={`${td} tabular-nums`}>
              {n(row.connected)} ({pct(row.connected, row.installs)})
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Signs that an install is a machine rather than a person, in words. */
function flags(row: InstallStats['recent'][number]): string[] {
  const found: string[] = [];
  if (row.automated) found.push('automated browser');
  if (row.same_address > 0) found.push(`${row.same_address} more from this address`);
  return found;
}

function Recent({
  rows,
  selected,
  onSelect,
}: {
  rows: InstallStats['recent'];
  selected: string | null;
  onSelect: (installId: string) => void;
}) {
  if (rows.length === 0) return <Empty>No installs reported yet in this period.</Empty>;
  return (
    <div className="max-h-[32rem] overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 border-y border-zinc-200 bg-white">
          <tr>
            <th className={th}>Installed</th>
            <th className={th}>Time zone · language</th>
            <th className={th}>System</th>
            <th className={th}>Got as far as</th>
            <th className={th}>Signs</th>
            <th className={th}>Removed</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map((row) => (
            <tr
              key={row.install_id}
              className={selected === row.install_id ? 'bg-blue-50' : 'hover:bg-zinc-50'}
            >
              <td className={`${td} whitespace-nowrap`}>
                <button
                  type="button"
                  className="text-accent-ink text-left font-medium hover:underline"
                  onClick={() => onSelect(row.install_id)}
                  aria-pressed={selected === row.install_id}
                >
                  {formatDateTime(row.installed_at)}
                </button>
              </td>
              <td className={td}>
                {row.timezone ?? '–'} · {row.language ?? '–'}
              </td>
              <td className={td}>
                {[row.os, row.browser, row.version && `v${row.version}`]
                  .filter(Boolean)
                  .join(' · ') || '–'}
              </td>
              <td className={td}>
                {row.user_id ? (
                  <Link href={`/users/${row.user_id}`} className="text-accent-ink hover:underline">
                    {row.reached}
                  </Link>
                ) : (
                  row.reached
                )}
              </td>
              <td className={`${td} text-amber-700`}>{flags(row).join(' · ') || '–'}</td>
              <td className={`${td} whitespace-nowrap`}>
                {row.uninstalled_at ? formatDateTime(row.uninstalled_at) : '–'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * People who use the extension but never signed in: counted by what they did in
 * the period, whenever they installed. These are the people to win over.
 */
function WithoutAccount({
  data,
  selected,
  onSelect,
}: {
  data: InstallStats['without_account'];
  selected: string | null;
  onSelect: (installId: string) => void;
}) {
  return (
    <Section
      title="Using it without an account"
      note="Browsers that did something in this period (opened the popup, a job page, the setup page) but have not signed in, whenever they installed. Automated browsers are left out. Click a time to see that browser's journey."
    >
      <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Active, no account"
          value={data.active}
          note={`${n(data.still_installed)} still have it · ${n(data.active_with_account)} signed-in people active`}
        />
        <Metric
          label="Used it on job pages"
          value={data.on_job_pages}
          note={`${pct(data.on_job_pages, data.active)} of them`}
        />
        <Metric
          label="Saw a job's skills"
          value={data.saw_preview}
          note={`${n(data.previews)} previews shown · ${n(data.opened_setup)} opened setup`}
        />
        <Metric
          label="Came back another day"
          value={data.came_back}
          note={`${pct(data.came_back, data.active)}: active on 2 or more days`}
        />
      </div>
      {data.rows.length === 0 ? (
        <Empty>
          Nobody used the extension without an account in this period. Only versions from 1.3.0
          report this.
        </Empty>
      ) : (
        <div className="max-h-[32rem] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 border-y border-zinc-200 bg-white">
              <tr>
                <th className={th}>Last active</th>
                <th className={th}>Installed</th>
                <th className={th}>Days active</th>
                <th className={th}>Job pages</th>
                <th className={th}>Skill previews</th>
                <th className={th}>Opened setup</th>
                <th className={th}>Time zone · language</th>
                <th className={th}>System</th>
                <th className={th}>Removed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {data.rows.map((row) => (
                <tr
                  key={row.install_id}
                  className={selected === row.install_id ? 'bg-blue-50' : 'hover:bg-zinc-50'}
                >
                  <td className={`${td} whitespace-nowrap`}>
                    <button
                      type="button"
                      className="text-accent-ink text-left font-medium hover:underline"
                      onClick={() => onSelect(row.install_id)}
                      aria-pressed={selected === row.install_id}
                    >
                      {formatDateTime(row.last_active_at)}
                    </button>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{formatDateTime(row.installed_at)}</td>
                  <td className={`${td} tabular-nums`}>{n(row.days_active)}</td>
                  <td className={`${td} tabular-nums`}>{n(row.job_pages)}</td>
                  <td className={`${td} tabular-nums`}>{n(row.previews)}</td>
                  <td className={`${td} tabular-nums`}>{n(row.setup_opens)}</td>
                  <td className={td}>
                    {row.timezone ?? '–'} · {row.language ?? '–'}
                  </td>
                  <td className={td}>
                    {[row.os, row.version && `v${row.version}`].filter(Boolean).join(' · ') || '–'}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    {row.uninstalled_at ? formatDateTime(row.uninstalled_at) : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

// Newest version first; enough distinct colours for the versions anyone still runs.
const VERSION_COLORS = [
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ef4444',
  '#06b6d4',
  '#a1a1aa',
];

/**
 * How many browsers run each version (a donut, newest first), and how many
 * Chrome updated into each one by itself in the period.
 */
function Versions({ rows }: { rows: InstallStats['versions_in_use'] }) {
  const total = rows.reduce((sum, row) => sum + row.browsers, 0);
  const newest = rows[0];
  if (total === 0 || !newest) {
    return <Empty>No browser reported its version in this period.</Empty>;
  }
  const radius = 15.915; // circumference of 100, so each share is its own length
  const shown = rows.filter((row) => row.browsers > 0);
  // Each arc starts where the ones before it end, from the top of the circle.
  const arcs = shown.map((row, index) => {
    const before = shown.slice(0, index).reduce((sum, earlier) => sum + earlier.browsers, 0);
    return {
      ...row,
      share: (row.browsers * 100) / total,
      offset: 25 - (before * 100) / total,
      color: VERSION_COLORS[Math.min(index, VERSION_COLORS.length - 1)],
    };
  });
  const colorOf = new Map(arcs.map((arc) => [arc.version, arc.color]));
  return (
    <div className="flex flex-col items-center gap-6 px-4 pb-4 sm:flex-row sm:items-start">
      <div className="relative h-48 w-48 shrink-0">
        <svg
          viewBox="0 0 42 42"
          className="h-full w-full"
          role="img"
          aria-label="Browsers by extension version"
        >
          <circle cx="21" cy="21" r={radius} fill="none" stroke="#f4f4f5" strokeWidth="6" />
          {arcs.map((arc) => (
            <circle
              key={arc.version}
              cx="21"
              cy="21"
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth="6"
              strokeDasharray={`${arc.share} ${100 - arc.share}`}
              strokeDashoffset={arc.offset}
            >
              <title>{`v${arc.version}: ${n(arc.browsers)} (${pct(arc.browsers, total)})`}</title>
            </circle>
          ))}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-2xl font-semibold tabular-nums">{n(total)}</p>
            <p className="text-xs text-zinc-500">browsers</p>
          </div>
        </div>
      </div>
      <div className="w-full">
        <p className="mb-3 text-sm">
          <span className="font-semibold">{pct(newest.browsers, total)}</span> are on the newest
          version (v{newest.version}). {n(newest.updated_into)} updated into it by themselves.
        </p>
        <table className="w-full text-sm">
          <thead className="border-y border-zinc-200">
            <tr>
              <th className={th}>Version</th>
              <th className={th}>Browsers on it</th>
              <th className={th}>Auto-updated into it</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {rows.map((row) => (
              <tr key={row.version}>
                <td className={`${td} font-medium`}>
                  <span
                    className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle"
                    style={{ background: colorOf.get(row.version) ?? '#e4e4e7' }}
                    aria-hidden
                  />
                  v{row.version}
                </td>
                <td className={`${td} tabular-nums`}>
                  {n(row.browsers)} ({pct(row.browsers, total)})
                </td>
                <td className={`${td} tabular-nums`}>{n(row.updated_into)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VersionsSection({ rows }: { rows: InstallStats['versions_in_use'] | undefined }) {
  // Missing while an API from before this chart is still running (deploys overlap).
  return (
    <Section
      title="Versions in use"
      note="Every browser that reported anything in this period, signed in or not, counted once at the version of its latest report. Chrome updates the extension by itself, usually within a day or two of a release."
    >
      <Versions rows={rows ?? []} />
    </Section>
  );
}

function Journey({ installId, onClose }: { installId: string; onClose: () => void }) {
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button type="button" className="text-sm text-zinc-500 hover:underline" onClick={onClose}>
          Close journey
        </button>
      </div>
      <ExtensionTimeline installId={installId} title="This install's journey" />
    </div>
  );
}

export default function ExtensionInstallsPage() {
  const [hours, setHours] = useState<number>(720);
  const [selected, setSelected] = useState<string | null>(null);
  const stats = useQuery({
    queryKey: ['admin', 'ext-installs', hours],
    queryFn: () => api<InstallStats>('/admin/ext-installs', { params: { hours: String(hours) } }),
  });
  const data = stats.data;

  return (
    <>
      <PageHeader
        title="Installs"
        subtitle="What happens after someone installs the extension, whether or not they ever sign in. Followed by a random id per install; no names, no addresses."
      >
        <div className={pillRow} role="group" aria-label="Period">
          {PRESETS.map((preset) => (
            <button
              key={preset.hours}
              type="button"
              aria-pressed={hours === preset.hours}
              onClick={() => setHours(preset.hours)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
                hours === preset.hours
                  ? 'bg-zinc-900 text-white'
                  : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </PageHeader>

      {stats.isPending ? (
        <Card>
          <Loading rows={8} />
        </Card>
      ) : stats.isError || !data ? (
        <Card>
          <ErrorNote message={errorMessage(stats.error)} onRetry={() => void stats.refetch()} />
        </Card>
      ) : data.installs === 0 ? (
        <div className="space-y-6">
          <WithoutAccount data={data.without_account} selected={selected} onSelect={setSelected} />
          {selected && <Journey installId={selected} onClose={() => setSelected(null)} />}
          <VersionsSection rows={data.versions_in_use} />
          <Card>
            <Empty>
              No new installs reported in this period. Installs are followed from the extension
              version that sends them; earlier installs only appear in the Chrome Web Store&apos;s
              figures.
            </Empty>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label="Installs"
              value={data.installs}
              note={`${n(data.uninstalled)} removed again (${pct(data.uninstalled, data.installs)})`}
            />
            <Metric
              label="Connected an account"
              value={pct(data.connected, data.installs)}
              note={`${n(data.connected)} of ${n(data.installs)}`}
            />
            <Metric
              label="Never did anything"
              value={pct(data.silent, data.installs)}
              note={`${n(data.silent)}: no setup page, no click, no job page after installing`}
            />
            <Metric
              label="Look like machines"
              value={n(Math.max(data.automated, data.crowded))}
              note={`${n(data.automated)} automated browsers · ${n(data.crowded)} from addresses with 3+ installs`}
            />
          </div>

          <Section
            title="From install to first use"
            note="Installs in this period that reached each step, and their share of all installs. The biggest drop is the step to fix."
          >
            <Funnel steps={data.funnel} />
          </Section>

          <WithoutAccount data={data.without_account} selected={selected} onSelect={setSelected} />

          {selected && <Journey installId={selected} onClose={() => setSelected(null)} />}

          <VersionsSection rows={data.versions_in_use} />

          <Section
            title="Latest installs"
            note="Click the time to see everything that install did. Many installs from one address, or an automated browser, point to a bot rather than a person."
          >
            <Recent rows={data.recent} selected={selected} onSelect={setSelected} />
          </Section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Time zones" note="Where installs come from (the browser's own clock).">
              <Groups rows={data.by_timezone} label="Time zone" />
            </Section>
            <Section title="Languages" note="The browser's language.">
              <Groups rows={data.by_language} label="Language" />
            </Section>
            <Section title="Systems" note="win, mac, linux, cros (ChromeOS), android.">
              <Groups rows={data.by_os} label="System" />
            </Section>
            <Section title="Browsers" note="The browser and its version.">
              <Groups rows={data.by_browser} label="Browser" />
            </Section>
            <Section title="Extension versions" note="The version each install runs now.">
              <Groups rows={data.by_version} label="Version" />
            </Section>
            <Section
              title="Why people removed it"
              note="Answers on the page the browser opens after removing the extension (optional)."
            >
              {data.uninstall_reasons.length === 0 ? (
                <Empty>No answers yet.</Empty>
              ) : (
                <ul className="space-y-2 px-4 pb-4 text-sm">
                  {data.uninstall_reasons.map((row) => (
                    <li key={row.label} className="flex justify-between">
                      <span>{REASONS[row.label] ?? row.label}</span>
                      <span className="tabular-nums">{n(row.installs)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </div>
      )}
    </>
  );
}
