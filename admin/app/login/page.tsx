'use client';

import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { BrandMark, cardSurface } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { firebaseAuth } from '@/lib/firebase';
import { useAdmin, useGoogleAccount } from '@/lib/session';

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
      const message = e instanceof Error ? e.message : '';
      setError(message.includes('popup-closed') ? null : 'Could not sign in. Try again.');
    } finally {
      setBusy(false);
    }
  }

  // Signed in with Google, but the API says this account is not an admin.
  const refused = account && admin.isError;

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4">
      <div
        aria-hidden
        className="absolute top-[-10rem] left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-indigo-400/25 blur-3xl"
      />
      <div className={`${cardSurface} animate-rise relative w-full max-w-sm p-8 text-center`}>
        <BrandMark className="mx-auto size-14 rounded-2xl text-2xl" />
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-zinc-950">Rolesetu Admin</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Sign in once with an admin Google account. You stay signed in on this device.
        </p>
        <button
          onClick={signIn}
          disabled={busy || admin.isFetching}
          className="mt-7 flex w-full items-center justify-center gap-2.5 rounded-full bg-zinc-950 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-zinc-950/20 transition hover:bg-black active:scale-[0.98] disabled:opacity-60"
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
          <div
            className="mt-5 rounded-2xl bg-rose-50 p-4 text-left text-sm ring-1 ring-rose-200"
            role="alert"
          >
            <p className="font-semibold text-rose-700">{errorMessage(admin.error)}</p>
            <p className="mt-1 text-zinc-600">
              Signed in as {account.email}. An admin is an email listed in ADMIN_EMAILS on the API.
            </p>
            <button
              onClick={() => signOut(firebaseAuth)}
              className="mt-2 font-semibold text-zinc-800 underline hover:text-black"
            >
              Use a different account
            </button>
          </div>
        ) : error ? (
          <p className="mt-4 text-sm font-medium text-rose-700" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </main>
  );
}
