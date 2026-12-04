'use client';

import { useEffect } from 'react';

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');
const STORED = 'rolesetu.visited';

/**
 * Tells the API this browser opened the site today, once a day, for the admin
 * panel's visitor count. No cookie and nothing personal is sent: the API turns the
 * visit into a one-day hash and keeps no address (backend/modules/visits).
 */
export function VisitCounter() {
  useEffect(() => {
    if (!API || navigator.webdriver) return;
    const today = new Date().toISOString().slice(0, 10);
    try {
      if (window.localStorage.getItem(STORED) === today) return;
      window.localStorage.setItem(STORED, today);
    } catch {
      // Storage blocked: count this visit anyway; the API drops repeats within the day.
    }
    void fetch(`${API}/api/v1/public/visits`, { method: 'POST', keepalive: true }).catch(
      () => undefined,
    );
  }, []);
  return null;
}
