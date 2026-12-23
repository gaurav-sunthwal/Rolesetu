'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Badge, Card, ErrorNote, Loading, PageHeader, button } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { DatabaseStatus } from '@/lib/types';

type Target = 'main' | 'backup';

const SYNC_URL = 'https://github.com/gaurav-sunthwal/Rolesetu/actions/workflows/db-backup.yml';
const NAMES: Record<Target, string> = { main: 'Main (ApplyAgent)', backup: 'Backup (db-2)' };

/**
 * Which database the app runs on, and one button to move it. Both are on Neon's
 * free plan: when one runs out of compute, the app moves to the other.
 */
export default function DatabasePage() {
  const [switchingTo, setSwitchingTo] = useState<Target | null>(null);
  const status = useQuery({
    queryKey: ['admin', 'database'],
    queryFn: () => api<DatabaseStatus>('/admin/database'),
    // While Heroku restarts the app on the new database, look again until it has.
    refetchInterval: (query) =>
      switchingTo && query.state.data?.active !== switchingTo ? 10_000 : false,
    retry: switchingTo ? 10 : 1,
  });
  const move = useMutation({
    mutationFn: (target: Target) =>
      api<null>('/admin/database/switch', { method: 'POST', params: { target } }),
    onSuccess: (_, target) => setSwitchingTo(target),
  });

  // Done once the API reports running on the database it was moved to.
  const moving = switchingTo !== null && status.data?.active !== switchingTo ? switchingTo : null;

  function ask(target: Target) {
    const message =
      target === 'backup'
        ? 'Move the app to the backup database now? It has everything up to the last nightly sync. The app restarts for about a minute.'
        : 'Move the app back to main? First run the db-backup sync (auto) so main gets everything written to the backup, or that data stays only on the backup. The app restarts for about a minute.';
    if (window.confirm(message)) move.mutate(target);
  }

  return (
    <div>
      <PageHeader
        title="Database"
        subtitle="Which database the app runs on. If the one in use stops answering (Neon's free quota ran out), move the app to the other with one click."
      />
      {status.isPending ? (
        <Card>
          <Loading rows={3} />
        </Card>
      ) : status.isError ? (
        <ErrorNote message={errorMessage(status.error)} onRetry={() => void status.refetch()} />
      ) : (
        <div className="space-y-4">
          {moving && (
            <Card className="p-4 ring-amber-200">
              <p className="text-sm text-amber-800">
                Moving to {NAMES[moving]}. The app is restarting; this page checks every 10 seconds.
              </p>
            </Card>
          )}
          {move.isError && (
            <ErrorNote message={errorMessage(move.error)} onRetry={() => move.reset()} />
          )}
          {!status.data.can_switch && (
            <Card className="p-4 ring-amber-200">
              <p className="text-sm text-amber-800">
                The switch is not set up on the API: it needs DATABASE_URL_MAIN, DATABASE_URL_BACKUP
                and HEROKU_API_KEY.
              </p>
            </Card>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {status.data.databases.map((database) => {
              const inUse = status.data.active === database.name;
              return (
                <Card key={database.name} className="p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-ink text-[15px] font-medium">{NAMES[database.name]}</h2>
                    {inUse && <Badge tone="blue">App runs on this</Badge>}
                  </div>
                  <p
                    className={`mt-3 text-sm ${database.reachable ? 'text-good' : 'text-bad'}`}
                    role="status"
                  >
                    {!database.configured
                      ? 'Not set up'
                      : database.reachable
                        ? 'Answering'
                        : 'Not answering'}
                  </p>
                  {database.problem && (
                    <p className="text-ink-2 mt-1 text-xs break-words">{database.problem}</p>
                  )}
                  {!inUse && (
                    <button
                      className={`${button} mt-4 h-9 px-4 text-sm`}
                      disabled={
                        !status.data.can_switch ||
                        !database.reachable ||
                        move.isPending ||
                        moving !== null
                      }
                      onClick={() => ask(database.name)}
                    >
                      {move.isPending ? 'Switching…' : `Move the app to ${database.name}`}
                    </button>
                  )}
                </Card>
              );
            })}
          </div>
          <p className="text-ink-3 text-xs">
            The two are made equal every night by the{' '}
            <a href={SYNC_URL} target="_blank" rel="noreferrer" className="text-accent underline">
              db-backup sync
            </a>
            , which copies from the one in use. Before moving back to main, run it once by hand
            (mode auto). Runbook: docs/runbooks/database-backup.md.
          </p>
        </div>
      )}
    </div>
  );
}
