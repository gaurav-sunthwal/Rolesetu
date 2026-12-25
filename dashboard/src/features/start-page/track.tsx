'use client';

import { useEffect } from 'react';

import { rememberedSource, sourceFromPage } from '@/features/signup-source/source';
import type { components } from '@/lib/api/schema';
import { SITE } from '@/lib/site';

export type StartAction = components['schemas']['StartPageEventIn']['action'];

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

/** The ad or site this visitor came from: utm_source, else the referring site. */
export function startSource(): string | null {
  const source =
    sourceFromPage(window.location.search, document.referrer, window.location.hostname) ??
    rememberedSource();
  return source?.utm_source ?? source?.referrer ?? null;
}

/** Counts one action for admin → Start page. Never waits and never fails the click. */
export function trackStart(action: StartAction, detail?: string): void {
  if (!API || navigator.webdriver) return;
  void fetch(`${API}/api/v1/public/start-page/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, detail: detail?.slice(0, 100) || null, source: startSource() }),
    keepalive: true,
  }).catch(() => undefined);
}

function trackClick(event: MouseEvent): void {
  if (!(event.target instanceof Element)) return;
  const pressed = event.target.closest<HTMLElement>('[data-track], a, summary');
  if (!pressed) return;
  if (pressed.dataset.track) return trackStart(pressed.dataset.track as StartAction);
  if (pressed instanceof HTMLAnchorElement) {
    if (pressed.href === SITE.chromeExtensionUrl) return trackStart('add_to_chrome');
    const { host, pathname } = new URL(pressed.href, window.location.href);
    if (host !== window.location.host) return trackStart('link', host || pressed.href);
    if (pathname === '/jobs') return trackStart('see_jobs');
    if (pathname === '/login' || pathname === '/app') return trackStart('get_started');
    return trackStart('link', pathname);
  }
  // Closing a question is not another read of it.
  if (!pressed.closest('details')?.open) trackStart('faq', pressed.textContent.trim());
}

/**
 * Reports the visit, every press and how far down the page they got. One listener
 * covers all links and questions; a button names its action in `data-track`, and a
 * section its name in `data-track-section`.
 */
export function StartPageTracker() {
  useEffect(() => {
    trackStart('view');
    // Capture: runs before a link takes the visitor away.
    document.addEventListener('click', trackClick, true);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          trackStart('section', (target as HTMLElement).dataset.trackSection);
        }
      },
      // Reached once its top is past the middle of the screen.
      { rootMargin: '0px 0px -50% 0px' },
    );
    document.querySelectorAll('[data-track-section]').forEach((el) => observer.observe(el));
    return () => {
      document.removeEventListener('click', trackClick, true);
      observer.disconnect();
    };
  }, []);
  return null;
}
