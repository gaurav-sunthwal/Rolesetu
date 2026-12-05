'use client';

import { useEffect } from 'react';

import { sourceFromPage } from '@/features/signup-source/source';

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');
const STORED = 'rolesetu.visited';
const TAG = /^[\w.\-+ ]{1,100}$/;

const tag = (value: string | null) => (value && TAG.test(value.trim()) ? value.trim() : null);

/**
 * Tells the API this browser opened the site today, once a day, for the admin
 * panel's visitor count, with where the visit came from: the referring site's host,
 * the link's utm_source and the page's path, never a full address. No cookie and
 * nothing personal is sent: the API turns the visit into a one-day hash and keeps
 * no address (backend/modules/visits).
 */
export function VisitCounter() {
  useEffect(() => {
    if (!API || navigator.webdriver) return;
    const { location } = window;
    const source = sourceFromPage(location.search, document.referrer, location.hostname);
    const today = new Date().toISOString().slice(0, 10);
    try {
      // A tagged or referred visit is still sent: the API lets it fill in a direct one.
      if (window.localStorage.getItem(STORED) === today && !source) return;
      window.localStorage.setItem(STORED, today);
    } catch {
      // Storage blocked: count this visit anyway; the API drops repeats within the day.
    }
    const path = location.pathname.slice(0, 200);
    void fetch(`${API}/api/v1/public/visits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referrer: source?.referrer ?? null,
        utm_source: source?.utm_source ?? null,
        utm_medium: source?.utm_medium ?? null,
        utm_campaign: source?.utm_campaign ?? null,
        utm_content: tag(new URLSearchParams(location.search).get('utm_content')),
        // Paths with other characters are left out rather than refused by the API.
        landing: /^\/[\w\-./]*$/.test(path) ? path : null,
      }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);
  return null;
}
