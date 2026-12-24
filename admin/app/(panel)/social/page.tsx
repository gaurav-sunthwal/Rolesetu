'use client';

import { notFound, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { Connections } from '@/components/social/Connections';
import { PostComposer } from '@/components/social/PostComposer';
import { Dashboard } from '@/components/social/Dashboard';
import { PostQueue } from '@/components/social/PostQueue';
import { ReelStatsTable } from '@/components/social/ReelStatsTable';
import { ReelTable } from '@/components/social/ReelTable';
import { SOCIAL_ENABLED } from '@/lib/features';
import { useSocialOverview } from '@/lib/social';
import type { SocialPost } from '@/lib/types';

const RESULTS: Record<string, { tone: 'good' | 'bad'; text: string }> = {
  connected: { tone: 'good', text: 'Connected. The accounts are listed below.' },
  none: {
    tone: 'bad',
    text: 'The login worked, but it gave no account to post to. For Facebook and Instagram, choose your Page on the consent screen, and make sure Instagram is a business account linked to that Page.',
  },
  denied: { tone: 'bad', text: 'The connection was cancelled on the platform. Nothing changed.' },
  expired: {
    tone: 'bad',
    text: 'That connection took too long or came from an account that is not an admin. Start again.',
  },
  refused: {
    tone: 'bad',
    text: 'The platform refused the connection. Check the app settings (redirect address and permissions) and try again.',
  },
  failed: { tone: 'bad', text: 'Connecting failed on our side. Try again in a minute.' },
};

/** What happened on the platform's consent screen, shown once the browser comes back. */
function ConnectResult() {
  const params = useSearchParams();
  const result = RESULTS[params.get('result') ?? ''];
  if (!result) return null;
  return (
    <p
      role="status"
      className={`rounded-lg px-4 py-3 text-sm ring-1 ${result.tone === 'good' ? 'bg-emerald-50 text-emerald-900 ring-emerald-200' : 'bg-amber-50 text-amber-900 ring-amber-200'}`}
    >
      {result.text}
    </p>
  );
}

export default function SocialPage() {
  if (!SOCIAL_ENABLED) notFound();
  return <SocialSection />;
}

const TABS = [
  { id: 'reels', label: 'All reels' },
  { id: 'queue', label: 'Queue' },
  { id: 'stats', label: 'Stats' },
  { id: 'upload', label: 'Upload' },
  { id: 'settings', label: 'Settings' },
] as const;
type Tab = (typeof TABS)[number]['id'];

function SocialSection() {
  const overview = useSocialOverview();
  const [editing, setEditing] = useState<SocialPost | null>(null);
  const [tab, setTab] = useState<Tab>('reels');

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <ConnectResult />
      </Suspense>
      <Dashboard />
      <nav
        aria-label="Reels sections"
        className="border-line flex justify-between gap-2 border-b sm:justify-start sm:gap-6"
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setTab(item.id);
              if (item.id !== 'upload') setEditing(null);
            }}
            aria-current={tab === item.id ? 'page' : undefined}
            className={`-mb-px border-b-2 px-1 pt-2 pb-3 text-sm font-medium whitespace-nowrap ${tab === item.id ? 'border-accent text-ink' : 'text-ink-3 hover:text-ink border-transparent'}`}
          >
            {item.id === 'upload' && editing ? 'Edit post' : item.label}
          </button>
        ))}
      </nav>
      {tab === 'reels' && (
        <Suspense fallback={null}>
          <ReelTable />
        </Suspense>
      )}
      {tab === 'queue' && (
        <PostQueue
          onEdit={(post) => {
            setEditing(post);
            setTab('upload');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
      {tab === 'stats' && <ReelStatsTable />}
      {tab === 'upload' && (
        <PostComposer
          // A new key resets the form when a different post is opened.
          key={editing?.id ?? 'new'}
          accounts={overview.data?.accounts ?? []}
          editing={editing}
          onDone={() => {
            setEditing(null);
            setTab('queue');
          }}
        />
      )}
      {tab === 'settings' && <Connections />}
    </div>
  );
}
