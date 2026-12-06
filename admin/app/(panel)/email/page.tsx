'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';

import { Badge, Card, ErrorNote, Loading, PageHeader, button } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { ConnectUrl, SenderStatus, TestSent } from '@/lib/types';

const KEY = ['admin', 'email-sender'];

export default function EmailSenderPage() {
  return (
    <>
      <PageHeader
        title="Email"
        subtitle="The Gmail account Rolesetu's emails come from: welcome notes, reminders and the emails you send from the panel."
      />
      <Suspense fallback={<Loading rows={2} />}>
        <Sender />
      </Suspense>
    </>
  );
}

function Sender() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const params = useSearchParams();
  const sender = useQuery({
    queryKey: KEY,
    queryFn: () => api<SenderStatus>('/admin/email-sender'),
  });
  const onSaved = (status: SenderStatus) => queryClient.setQueryData(KEY, status);

  // Google sends the browser back here with a one-time code; this signed-in page finishes.
  const finish = useMutation({
    mutationFn: (body: { code: string; state: string }) =>
      api<SenderStatus>('/admin/email-sender/connect', { method: 'POST', body }),
    onSuccess: onSaved,
  });
  const code = params.get('code');
  const state = params.get('state');
  const started = useRef(false);
  useEffect(() => {
    if (!code || !state || started.current) return;
    started.current = true;
    finish.mutate({ code, state });
    router.replace('/email');
  }, [code, state, finish, router]);

  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  async function connect() {
    setOpening(true);
    setOpenError(null);
    try {
      const { url } = await api<ConnectUrl>('/admin/email-sender/connect-url');
      window.location.assign(url);
    } catch (caught) {
      setOpenError(errorMessage(caught));
      setOpening(false);
    }
  }

  const disconnect = useMutation({
    mutationFn: () => api<SenderStatus>('/admin/email-sender', { method: 'DELETE' }),
    onSuccess: onSaved,
  });
  const [confirming, setConfirming] = useState(false);
  const test = useMutation({
    mutationFn: () => api<TestSent>('/admin/email-sender/test', { method: 'POST' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  if (sender.isPending || finish.isPending) return <Loading rows={2} />;
  if (sender.isError)
    return <ErrorNote message={errorMessage(sender.error)} onRetry={() => sender.refetch()} />;
  const status = sender.data;

  return (
    <Card className="max-w-2xl">
      <div className="space-y-4 p-4 sm:p-5">
        {params.get('gmail') === 'denied' && (
          <p
            role="status"
            className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200"
          >
            The Google sign-in was cancelled. Nothing changed.
          </p>
        )}
        {finish.isSuccess && (
          <p
            role="status"
            className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200"
          >
            Connected. Emails now go out from {finish.data.address}. Send a test to check.
          </p>
        )}
        {finish.isError && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(finish.error)}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-zinc-500">Sending from</p>
            <p className="text-lg font-semibold break-all">{status.address ?? 'Nobody'}</p>
            <p className="text-xs text-zinc-500">
              {status.source === 'admin'
                ? `Connected by ${status.connected_by} on ${formatDateTime(status.connected_at ?? '')}`
                : status.source === 'server'
                  ? "From the API's settings (GMAIL_SENDER_REFRESH_TOKEN). Connect an account here to replace it."
                  : 'No email is sent until an account is connected.'}
            </p>
          </div>
          {status.last_error ? (
            <Badge tone="red">Reconnect needed</Badge>
          ) : status.source === 'none' ? (
            <Badge tone="amber">Not set up</Badge>
          ) : (
            <Badge tone="green">Active</Badge>
          )}
        </div>
        {status.last_error && (
          <p role="alert" className="text-sm text-red-700">
            {status.last_error} Press Connect Gmail and sign in again. If this keeps happening every
            week, publish the app on Google Cloud&apos;s OAuth consent screen.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={connect}
            disabled={opening}
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-black disabled:opacity-50"
          >
            {opening ? 'Opening…' : status.source === 'admin' ? 'Change account' : 'Connect Gmail'}
          </button>
          {status.source !== 'none' && (
            <button onClick={() => test.mutate()} disabled={test.isPending} className={button}>
              {test.isPending ? 'Sending…' : 'Send me a test'}
            </button>
          )}
          {status.source === 'admin' &&
            (confirming ? (
              <span className="flex items-center gap-2 text-sm">
                Disconnect? Email goes back to the API&apos;s settings.
                <button
                  onClick={() =>
                    disconnect.mutate(undefined, { onSettled: () => setConfirming(false) })
                  }
                  disabled={disconnect.isPending}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {disconnect.isPending ? 'Disconnecting…' : 'Disconnect'}
                </button>
                <button onClick={() => setConfirming(false)} className={button}>
                  Keep
                </button>
              </span>
            ) : (
              <button onClick={() => setConfirming(true)} className={button}>
                Disconnect
              </button>
            ))}
        </div>
        {openError && (
          <p role="alert" className="text-sm text-red-700">
            {openError}
          </p>
        )}
        {disconnect.isError && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(disconnect.error)}
          </p>
        )}
        {test.isSuccess && (
          <p role="status" className="text-sm text-emerald-800">
            Test sent to {test.data.to}. Check that inbox (and spam).
          </p>
        )}
        {test.isError && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage(test.error)}
          </p>
        )}
        <p className="text-xs text-zinc-500">
          On Google&apos;s screen, sign in as the account emails should come from and allow
          &ldquo;Send email on your behalf&rdquo;. An older Gmail account reaches inboxes more often
          than a brand-new one.
        </p>
      </div>
    </Card>
  );
}
