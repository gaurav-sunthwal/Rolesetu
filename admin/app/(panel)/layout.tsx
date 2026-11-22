'use client';

import { useQueryClient } from '@tanstack/react-query';
import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { BottomTabs, NavGrid, NavLinks, useCurrentPageLabel } from '@/components/NavLinks';
import { Badge, BrandMark, Skeleton, button } from '@/components/ui';
import { firebaseAuth } from '@/lib/firebase';
import { useAdmin, useApiTarget, useGoogleAccount } from '@/lib/session';

/**
 * Every panel page sits behind this: a signed-in Google account that the API
 * confirms is an admin. It is a convenience for the person, not the lock: the
 * API refuses every admin request from anyone else regardless.
 *
 * Because the API is the lock, a page does not wait for the admin check: its
 * own requests go out at the same time, so a page costs one round trip, not two.
 */
export default function PanelLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const account = useGoogleAccount();
  const admin = useAdmin(account?.uid ?? null);
  const apiTarget = useApiTarget();
  const pageLabel = useCurrentPageLabel();
  const [menuOpen, setMenuOpen] = useState(false);
  const turnedAway = account === null || admin.isError;

  useEffect(() => {
    if (turnedAway) router.replace('/login');
  }, [turnedAway, router]);

  if (!account || turnedAway) return <BootScreen />;

  async function leave() {
    await signOut(firebaseAuth);
    queryClient.clear();
  }

  const email = admin.data?.email ?? account.email;
  const backendLabel = apiTarget.data && (
    <p
      className={`truncate text-xs font-medium ${apiTarget.data.local ? 'text-amber-700' : 'text-zinc-400'}`}
      title={apiTarget.data.url}
    >
      {apiTarget.data.local ? 'Local backend' : 'Production backend'}
    </p>
  );
  const signOutButton = (
    <button onClick={leave} className={`${button} shrink-0 px-3 text-xs`}>
      Sign out
    </button>
  );

  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden shrink-0 flex-col gap-7 overflow-y-auto border-r border-zinc-900/[0.06] bg-white/60 px-3 py-6 backdrop-blur-xl md:sticky md:top-0 md:flex md:h-dvh md:w-64">
        <div className="flex items-center gap-2.5 px-3">
          <BrandMark />
          <div className="leading-tight">
            <p className="text-sm font-bold">Rolesetu</p>
            <p className="text-xs text-zinc-400">Admin</p>
          </div>
        </div>
        <NavLinks />
        <div className="mt-auto flex items-center gap-2 rounded-2xl bg-white p-3 ring-1 ring-zinc-900/[0.06]">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold" title={email ?? undefined}>
              {email}
            </p>
            {backendLabel}
          </div>
          {signOutButton}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-zinc-900/[0.06] bg-white/70 pt-[env(safe-area-inset-top)] backdrop-blur-xl md:hidden">
          <div className="flex h-14 items-center gap-2.5 px-4">
            <BrandMark className="size-7 text-xs" />
            <p className="min-w-0 flex-1 truncate font-semibold tracking-tight">{pageLabel}</p>
            {apiTarget.data?.local && <Badge tone="amber">Local</Badge>}
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 pt-5 pb-32 md:px-8 md:py-10">{children}</main>
      </div>

      <BottomTabs onMore={() => setMenuOpen(true)} moreOpen={menuOpen} />
      <MenuSheet open={menuOpen} onClose={() => setMenuOpen(false)}>
        <NavGrid onNavigate={() => setMenuOpen(false)} />
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-zinc-900/[0.06]">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{email}</p>
            {backendLabel}
          </div>
          {signOutButton}
        </div>
      </MenuSheet>
    </div>
  );
}

/** Shown for the moment it takes to confirm who is signed in. */
function BootScreen() {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-5"
      role="status"
      aria-label="Loading"
    >
      <BrandMark className="animate-breathe size-14 rounded-2xl text-2xl" />
      <div className="h-1 w-28 overflow-hidden rounded-full">
        <Skeleton className="h-1 w-full" />
      </div>
    </div>
  );
}

/** Every page, in a sheet at the bottom of a phone screen. Escape, the backdrop, or a link closes it. */
function MenuSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label="All pages"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="open:animate-rise m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-hidden rounded-t-[2rem] bg-zinc-50 p-0 shadow-2xl backdrop:bg-zinc-950/40 backdrop:backdrop-blur-sm md:hidden"
    >
      <div className="flex max-h-[88dvh] flex-col">
        <div className="relative flex items-center justify-between px-5 pt-5 pb-3">
          <span
            className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-zinc-300"
            aria-hidden
          />
          <p className="text-lg font-bold tracking-tight">All pages</p>
          <button type="button" onClick={onClose} className={`${button} px-3 text-xs`}>
            Close
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          {children}
        </div>
      </div>
    </dialog>
  );
}
