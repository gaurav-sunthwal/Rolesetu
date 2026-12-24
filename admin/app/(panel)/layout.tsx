'use client';

import { useQueryClient } from '@tanstack/react-query';
import { signOut } from 'firebase/auth';
import { usePathname, useRouter } from 'next/navigation';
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
  const pathname = usePathname();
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
      className={`truncate text-xs ${apiTarget.data.local ? 'text-amber-700' : 'text-ink-3'}`}
      title={apiTarget.data.url}
    >
      {apiTarget.data.local ? 'Local backend' : 'Production backend'}
    </p>
  );
  const signOutButton = (
    <button onClick={leave} className={`${button} shrink-0`}>
      Sign out
    </button>
  );

  return (
    <div className="min-h-dvh lg:flex">
      <aside className="border-line bg-page hidden shrink-0 flex-col gap-8 overflow-y-auto border-r px-3 py-5 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60">
        <div className="flex h-8 items-center gap-2.5 px-2">
          <BrandMark />
          <p className="text-base font-medium">Rolesetu</p>
          <span className="text-ink-3 text-sm">Admin</span>
        </div>
        <NavLinks />
        <div className="border-line mt-auto flex items-center gap-2 border-t px-2 pt-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium" title={email ?? undefined}>
              {email}
            </p>
            {backendLabel}
          </div>
          {signOutButton}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="border-line bg-page sticky top-0 z-20 border-b pt-[env(safe-area-inset-top)] lg:hidden">
          <div className="flex h-14 items-center gap-2.5 px-4">
            <BrandMark />
            <p className="grid min-w-0 flex-1 font-medium *:[grid-area:1/1]">
              <span className="bar-brand" aria-hidden>
                Rolesetu <span className="text-ink-3 font-normal">Admin</span>
              </span>
              <span className="bar-title truncate">{pageLabel}</span>
            </p>
            {apiTarget.data?.local && <Badge tone="amber">Local</Badge>}
          </div>
        </header>
        <main
          key={pathname}
          className="animate-rise mx-auto max-w-[1440px] px-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+6rem)] sm:px-6 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>

      <BottomTabs onMore={() => setMenuOpen(true)} moreOpen={menuOpen} />
      <MenuSheet open={menuOpen} onClose={() => setMenuOpen(false)}>
        <NavGrid onNavigate={() => setMenuOpen(false)} />
        <div className="border-line mt-6 flex items-center gap-3 border-t px-1 pt-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{email}</p>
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
      <BrandMark className="size-10 rounded-xl" />
      <div className="h-0.5 w-24 overflow-hidden rounded-full">
        <Skeleton className="h-0.5 w-full" />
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
      className="sheet bg-page m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-hidden rounded-t-[20px] p-0 shadow-[0_-8px_24px_rgb(0_0_0/0.08)] lg:hidden"
    >
      <div className="flex max-h-[88dvh] flex-col">
        <div className="relative flex items-center justify-between px-5 pt-5 pb-3">
          <span
            className="absolute top-2 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-black/15"
            aria-hidden
          />
          <p className="text-base font-medium">All pages</p>
          <button type="button" onClick={onClose} className={button}>
            Close
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
          {children}
        </div>
      </div>
    </dialog>
  );
}
