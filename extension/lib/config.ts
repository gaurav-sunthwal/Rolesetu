export const API_BASE_URL = (
  (import.meta.env.WXT_API_BASE_URL as string | undefined) ?? 'http://localhost:8000'
).replace(/\/$/, '');

export const DASHBOARD_URL = (
  (import.meta.env.WXT_DASHBOARD_URL as string | undefined) ?? 'http://localhost:3000'
).replace(/\/$/, '');

/**
 * Where a new user is sent to get going: the resume upload first (logging in is
 * one click away), then Settings, where the extension is connected. A new
 * account is moved on to the welcome setup from there.
 */
export const SETUP_PATH = '/login?next=%2Fapp%2Fsettings&from=extension';

/** The setup page opened right after install, tagged with the store it came from. */
export const INSTALL_SETUP_PATH = `${SETUP_PATH}&utm_source=${
  import.meta.env.FIREFOX ? 'firefox_addons' : 'chrome_web_store'
}&utm_medium=extension`;

/** A link to Rolesetu that credits the user's invite code when they have one. */
export function shareLink(code: string | null): string {
  return `${DASHBOARD_URL}/?${code ? `ref=${encodeURIComponent(code)}&` : ''}utm_source=share`;
}

/**
 * Pages allowed to hand the extension its key: only the dashboard this build
 * was made for. A local build trusts localhost; a live build trusts the live
 * site. Never both, so a page on someone's localhost cannot talk to a published
 * extension. While the site moves domains, the live build also trusts the old one.
 */
const OLD_DASHBOARD_URL = (import.meta.env.WXT_OLD_DASHBOARD_URL as string | undefined)?.replace(
  /\/$/,
  '',
);
// The www address redirects to the bare domain today; matched anyway in case that changes.
const WWW_DASHBOARD_URL = /^https:\/\/(?!www\.)/.test(DASHBOARD_URL)
  ? DASHBOARD_URL.replace('https://', 'https://www.')
  : undefined;
export const DASHBOARD_MATCHES = [DASHBOARD_URL, WWW_DASHBOARD_URL, OLD_DASHBOARD_URL]
  .filter((url): url is string => Boolean(url))
  .map((url) => `${url}/*`);

/**
 * The page detector runs on every website, because a job can be posted on any
 * company's own site. It is a small script that stays silent unless the page
 * is a job listing or an application form.
 */
export const ALL_SITES = ['http://*/*', 'https://*/*'];
