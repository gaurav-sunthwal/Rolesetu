'use client';

import posthog from 'posthog-js';
import { useEffect, useRef } from 'react';
import { z } from 'zod';

import { useAuth } from '@/lib/auth-context';

// A project key is public (it only sends events), so it may live in the page.
const key = z
  .string()
  .regex(/^phc_\w+$/)
  .optional()
  .parse(process.env.NEXT_PUBLIC_POSTHOG_KEY || undefined);

let started = false;

/**
 * PostHog product analytics: page views (with referrer and UTM tags, which PostHog
 * keeps as the person's first touch), clicks, session recordings and errors. Sent
 * through /ingest on this site so ad blockers drop less of it. Off where no key is
 * set and on this computer, so local development is not counted.
 *
 * On sign-in the visitor becomes the account (Firebase uid, the same id the API
 * sends the extension's events under), so the website and the extension join up.
 */
export function PostHog() {
  const { user, loading } = useAuth();
  const signedIn = useRef(false);

  useEffect(() => {
    if (!key || started || ['localhost', '127.0.0.1'].includes(window.location.hostname)) return;
    started = true;
    posthog.init(key, {
      api_host: '/ingest',
      ui_host: 'https://us.posthog.com',
      defaults: '2025-11-30',
      person_profiles: 'always',
      capture_exceptions: true,
      // Resumes, profiles and emails: their text is hidden in recordings, as in Clarity.
      session_recording: { maskTextSelector: '[data-clarity-mask]' },
    });
  }, []);

  useEffect(() => {
    if (!started || loading) return;
    if (user) {
      signedIn.current = true;
      posthog.identify(user.uid, {
        email: user.email ?? undefined,
        name: user.displayName ?? undefined,
      });
    } else if (signedIn.current) {
      // Signed out: the next person on this browser starts as a new visitor.
      signedIn.current = false;
      posthog.reset();
    }
  }, [user, loading]);

  return null;
}
