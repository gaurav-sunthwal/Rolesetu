'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { ExtensionTimeline } from '@/components/ExtensionTimeline';
import { BarList } from '@/components/charts';
import {
  Card,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  pillRow,
  td,
  th,
  Metric,
  MetricRow,
  pill,
} from '@/components/ui';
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
      <h2 className="text-ink px-4 pt-4 text-[15px] font-medium">{title}</h2>
      <p className="text-ink-3 px-4 pb-3 text-sm">{note}</p>
      {children}
    </Card>
  );
}

function Funnel({ steps }: { steps: InstallStats['funnel'] }) {
  const first = steps[0]?.installs ?? 0;
  return (
    <div className="px-4 pb-5">
      <BarList
        unit="installs at each step"
        accent
        max={first}
        rows={steps.map((step, index) => ({
          label: `${index + 1}. ${step.label}`,
          value: step.installs,
          text: (
            <>
              {n(step.installs)}{' '}
              <span className="text-ink-3 ml-1.5 font-normal">{pct(step.installs, first)}</span>
            </>
          ),
        }))}
      />
    </div>
  );
}

function Groups({ rows, label }: { rows: InstallStats['by_os']; label: string }) {
  if (rows.length === 0) return <Empty>Nothing yet.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-line border-y">
          <tr>
            <th className={th}>{label}</th>
            <th className={th}>Installs</th>
            <th className={th}>Connected</th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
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
    </div>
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
      <table className="stack w-full text-sm">
        <thead className="border-line bg-card sticky top-0 border-y">
          <tr>
            <th className={th}>Installed</th>
            <th className={th}>Time zone · language</th>
            <th className={th}>System</th>
            <th className={th}>Got as far as</th>
            <th className={th}>Signs</th>
            <th className={th}>Removed</th>
          </tr>
        </thead>
        <tbody className="divide-line divide-y">
          {rows.map((row) => (
            <tr
              key={row.install_id}
              className={selected === row.install_id ? 'bg-blue-50' : 'hover:bg-raised'}
            >
              <td data-lead data-label="Installed" className={`${td} whitespace-nowrap`}>
                <button
                  type="button"
                  className="text-accent-ink text-left font-medium hover:underline"
                  onClick={() => onSelect(row.install_id)}
                  aria-pressed={selected === row.install_id}
                >
                  {formatDateTime(row.installed_at)}
                </button>
              </td>
              <td data-label="Time zone · language" className={td}>
                {row.timezone ?? '–'} · {row.language ?? '–'}
              </td>
              <td data-label="System" className={td}>
                {[row.os, row.browser, row.version && `v${row.version}`]
                  .filter(Boolean)
                  .join(' · ') || '–'}
              </td>
              <td data-label="Got as far as" className={td}>
                {row.user_id ? (
                  <Link href={`/users/${row.user_id}`} className="text-accent-ink hover:underline">
                    {row.reached}
                  </Link>
                ) : (
                  row.reached
                )}
              </td>
              <td data-label="Signs" className={`${td} text-amber-700`}>
                {flags(row).join(' · ') || '–'}
              </td>
              <td data-label="Removed" className={`${td} whitespace-nowrap`}>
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
      note="Browsers that did something in this period (opened the popup, a job page, the setup page) but have not signed in, whenever they installed. Automated browsers are left out. Tap a time to see that browser's journey."
    >
      <div className="px-4 pb-4">
        <MetricRow>
          <Metric
            inset
            label="Active, no account"
            value={data.active}
            note={`${n(data.still_installed)} still have it · ${n(data.active_with_account)} signed-in people active`}
          />
          <Metric
            inset
            label="Used it on job pages"
            value={data.on_job_pages}
            note={`${pct(data.on_job_pages, data.active)} of them`}
          />
          <Metric
            inset
            label="Saw a job's skills"
            value={data.saw_preview}
            note={`${n(data.previews)} previews shown · ${n(data.opened_setup)} opened setup`}
          />
          <Metric
            inset
            label="Came back another day"
            value={data.came_back}
            note={`${pct(data.came_back, data.active)}: active on 2 or more days`}
          />
        </MetricRow>
      </div>
      {data.rows.length === 0 ? (
        <Empty>
          Nobody used the extension without an account in this period. Only versions from 1.3.0
          report this.
        </Empty>
      ) : (
        <div className="max-h-[32rem] overflow-auto">
          <table className="stack w-full text-sm">
            <thead className="border-line bg-card sticky top-0 border-y">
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
            <tbody className="divide-line divide-y">
              {data.rows.map((row) => (
                <tr
                  key={row.install_id}
                  className={selected === row.install_id ? 'bg-blue-50' : 'hover:bg-raised'}
                >
                  <td data-lead data-label="Last active" className={`${td} whitespace-nowrap`}>
                    <button
                      type="button"
                      className="text-accent-ink text-left font-medium hover:underline"
                      onClick={() => onSelect(row.install_id)}
                      aria-pressed={selected === row.install_id}
                    >
                      {formatDateTime(row.last_active_at)}
                    </button>
                  </td>
                  <td data-label="Installed" className={`${td} whitespace-nowrap`}>
                    {formatDateTime(row.installed_at)}
                  </td>
                  <td data-label="Days active" className={`${td} tabular-nums`}>
                    {n(row.days_active)}
                  </td>
                  <td data-label="Job pages" className={`${td} tabular-nums`}>
                    {n(row.job_pages)}
                  </td>
                  <td data-label="Skill previews" className={`${td} tabular-nums`}>
                    {n(row.previews)}
                  </td>
                  <td data-label="Opened setup" className={`${td} tabular-nums`}>
                    {n(row.setup_opens)}
                  </td>
                  <td data-label="Time zone · language" className={td}>
                    {row.timezone ?? '–'} · {row.language ?? '–'}
                  </td>
                  <td data-label="System" className={td}>
                    {[row.os, row.version && `v${row.version}`].filter(Boolean).join(' · ') || '–'}
                  </td>
                  <td data-label="Removed" className={`${td} whitespace-nowrap`}>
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

/** How many browsers run each version, newest first, and how many moved up by themselves. */
function Versions({ rows }: { rows: InstallStats['versions_in_use'] }) {
  const total = rows.reduce((sum, row) => sum + row.browsers, 0);
  const newest = rows[0];
  if (total === 0 || !newest) {
    return <Empty>No browser reported its version in this period.</Empty>;
  }
  return (
    <div className="px-4 pb-5">
      <p className="text-ink-2 mb-5 text-sm">
        <span className="text-ink text-2xl font-medium tabular-nums">
          {pct(newest.browsers, total)}
        </span>{' '}
        of {n(total)} browsers are on the newest version, v{newest.version}
      </p>
      <BarList
        unit="browsers on each version"
        max={total}
        rows={rows.map((row, index) => ({
          label: `v${row.version}`,
          value: row.browsers,
          lead: index === 0,
          text: (
            <>
              {n(row.browsers)}{' '}
              <span className="text-ink-3 ml-1.5 font-normal">
                {n(row.updated_into)} updated into it
              </span>
            </>
          ),
        }))}
      />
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
        <button type="button" className="text-ink-3 text-sm hover:underline" onClick={onClose}>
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
              className={pill(hours === preset.hours)}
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
          <MetricRow>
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
          </MetricRow>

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
            note="Tap the time to see everything that install did. Many installs from one address, or an automated browser, point to a bot rather than a person."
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
