'use client';

import { FirebaseError } from 'firebase/app';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { BrandMark, cardSurface } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { firebaseAuth } from '@/lib/firebase';
import { useAdmin, useGoogleAccount } from '@/lib/session';

/** What went wrong with Google sign-in, and what to do about it. Null: nothing to say. */
function signInProblem(e: unknown): string | null {
  const code = e instanceof FirebaseError ? e.code : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/unauthorized-domain':
      return `This address (${window.location.hostname}) is not allowed to sign in. Add it in Firebase → Authentication → Settings → Authorized domains, or open the panel on localhost.`;
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Could not reach Google. Check your connection and try again.';
    default:
      return `Could not sign in${code ? ` (${code})` : ''}. Try again.`;
  }
}

export default function LoginPage() {
  const router = useRouter();
  const account = useGoogleAccount();
  const admin = useAdmin(account?.uid ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (admin.isSuccess) router.replace('/');
  }, [admin.isSuccess, router]);

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      await signInWithPopup(firebaseAuth, new GoogleAuthProvider());
    } catch (e) {
      setError(signInProblem(e));
    } finally {
      setBusy(false);
    }
  }

  // Signed in with Google, but the API says this account is not an admin.
  const refused = account && admin.isError;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className={`${cardSurface} animate-rise w-full max-w-sm p-8`}>
        <BrandMark className="size-9 rounded-[10px]" />
        <h1 className="text-ink mt-6 text-xl font-medium">Rolesetu admin</h1>
        <p className="text-ink-2 mt-1 text-sm">
          Sign in once with an admin Google account. You stay signed in on this device.
        </p>
        <button
          onClick={signIn}
          disabled={busy || admin.isFetching}
          className="bg-ink mt-6 flex h-11 w-full items-center justify-center gap-2.5 rounded-[10px] px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-black active:scale-[0.98] disabled:opacity-60"
        >
          <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
            <path
              fill="#fff"
              d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22M6.4 14a6 6 0 0 1 0-4V7.4H3.1a10 10 0 0 0 0 9zM12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6"
            />
          </svg>
          {busy || admin.isFetching ? 'Signing in…' : 'Continue with Google'}
        </button>
        {refused ? (
          <div className="mt-5 rounded-xl bg-red-50 p-4 text-sm ring-1 ring-red-200" role="alert">
            <p className="font-medium text-red-700">{errorMessage(admin.error)}</p>
            <p className="text-ink-2 mt-1">
              Signed in as {account.email}. An admin is an email listed in ADMIN_EMAILS on the API.
            </p>
            <button
              onClick={() => signOut(firebaseAuth)}
              className="text-ink mt-2 font-medium underline"
            >
              Use a different account
            </button>
          </div>
        ) : error ? (
          <p className="mt-4 text-sm font-medium text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </main>
  );
}
