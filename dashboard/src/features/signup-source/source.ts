/**
 * Where a visitor came from, kept in this browser from their first tagged visit
 * until they sign up: UTM tags, the referring site's host (never the full link),
 * or the extension's sign-in page. Nothing is kept for a plain direct visit.
 */

import type { components } from '@/lib/api/schema';

export type SignupSource = components['schemas']['SignupSource'];

const STORAGE_KEY = 'rolesetu.source';
// A first visit counts for a while before signing up, then is forgotten.
const KEEP_FOR_MS = 30 * 24 * 60 * 60 * 1000;
const TAG = /^[\w.\-+ ]{1,100}$/;
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9-]+)+$/;

function tag(value: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  return TAG.test(trimmed) ? trimmed : null;
}

function referrerHost(referrer: string, ownHost: string): string | null {
  try {
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
    return host !== ownHost.replace(/^www\./, '') && HOST.test(host) ? host : null;
  } catch {
    return null;
  }
}

/** What this page's address and referrer say about where the visitor came from. */
export function sourceFromPage(
  search: string,
  referrer: string,
  ownHost: string,
): SignupSource | null {
  const params = new URLSearchParams(search);
  const fromExtension = params.get('from') === 'extension';
  const source: SignupSource = {
    // The extension opens sign-in after install without tags; that is a source too.
    utm_source: tag(params.get('utm_source')) ?? (fromExtension ? 'extension' : null),
    utm_medium: tag(params.get('utm_medium')),
    utm_campaign: tag(params.get('utm_campaign')),
    referrer: referrerHost(referrer, ownHost),
  };
  return source.utm_source || source.utm_medium || source.utm_campaign || source.referrer
    ? source
    : null;
}

export function rememberedSource(): SignupSource | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'at' in parsed &&
      'source' in parsed &&
      typeof parsed.at === 'number' &&
      typeof parsed.source === 'object' &&
      parsed.source !== null &&
      Date.now() - parsed.at < KEEP_FOR_MS
    ) {
      // Only the four known fields, each re-checked: storage is editable by anyone.
      const s = parsed.source as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === 'string' ? v : null);
      return {
        utm_source: tag(str(s.utm_source)),
        utm_medium: tag(str(s.utm_medium)),
        utm_campaign: tag(str(s.utm_campaign)),
        referrer: HOST.test(str(s.referrer) ?? '') ? str(s.referrer) : null,
      };
    }
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: nothing remembered.
  }
  return null;
}

/** Keeps the first source seen; a later visit never replaces it. */
export function captureSource(): void {
  if (rememberedSource()) return;
  const source = sourceFromPage(
    window.location.search,
    document.referrer,
    window.location.hostname,
  );
  if (!source) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ source, at: Date.now() }));
  } catch {
    // Storage blocked: not remembered.
  }
}

export function forgetSource(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to clean up
  }
}
