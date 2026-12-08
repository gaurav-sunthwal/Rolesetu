'use client';

import { useEffect, useRef } from 'react';

import { api, ApiError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth-context';

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');
const VIA_KEY = 'rolesetu.signup-via';

/** Clicks the admin Features page counts; the API accepts only these. */
export type ClientEvent =
  'job_page.signin_click' | 'job_page.apply' | 'job_page.share' | 'ats.signup_click';

/** The feature whose sign-in button a visitor pressed. */
export type SignupVia = 'ats-checker' | 'job-page';

/** Counts a click for the admin Features page. Never waits and never fails the click. */
export function trackEvent(event: ClientEvent): void {
  if (!API) return;
  void fetch(`${API}/api/v1/public/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event }),
    keepalive: true,
  }).catch(() => undefined);
}

/** Remembers which feature's sign-in button was pressed, until the account exists. */
export function rememberSignupVia(via: SignupVia): void {
  try {
    window.sessionStorage.setItem(VIA_KEY, via);
  } catch {
    // Storage blocked: the sign-up simply isn't credited to a feature.
  }
}

function takeVia(): SignupVia | null {
  try {
    const via = window.sessionStorage.getItem(VIA_KEY);
    return via === 'ats-checker' || via === 'job-page' ? via : null;
  } catch {
    return null;
  }
}

function forgetVia(): void {
  try {
    window.sessionStorage.removeItem(VIA_KEY);
  } catch {
    // Nothing was stored.
  }
}

/**
 * Once signed in, tells the API which feature the sign-in started from. The API
 * keeps it only for an account made in the last two weeks, so a returning user
 * signing in from a job page is not counted as a sign-up.
 */
export function SignupViaRecorder() {
  const { user } = useAuth();
  const sent = useRef(false);

  useEffect(() => {
    if (!user || sent.current) return;
    const via = takeVia();
    if (!via) return;
    sent.current = true;
    api.post('/users/me/signup-via', { via }).then(forgetVia, (error: unknown) => {
      // Refused for good: drop it. A network failure keeps it for the next page.
      if (error instanceof ApiError && error.status !== null && error.status < 500) forgetVia();
      sent.current = false;
    });
  }, [user]);

  return null;
}
