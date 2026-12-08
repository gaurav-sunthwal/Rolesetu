import { cacheLife } from 'next/cache';
import { z } from 'zod';

import { BLOG_PATH } from '@/content/blog';
import type { TrendMonth, TrendReport } from '@/lib/api/types';

const API = z.url().parse(process.env.NEXT_PUBLIC_API_BASE_URL).replace(/\/$/, '');

// A month's post never changes once it exists; new months appear once a month.
const LIFETIME = { stale: 3600, revalidate: 6 * 60 * 60, expire: 30 * 24 * 60 * 60 };
const FAILED = { stale: 60, revalidate: 300, expire: 3600 };
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const monthsSchema = z.array(
  z.object({ month: z.string(), days: z.number().int() }),
) satisfies z.ZodType<TrendMonth[]>;

const group = z.object({
  slug: z.string(),
  name: z.string(),
  jobs: z.number().int(),
  fresher_jobs: z.number().int(),
  previous_jobs: z.number().int().nullable(),
  growth: z.number().nullable(),
});

const reportSchema = z.object({
  month: z.string(),
  days: z.number().int(),
  previous_month: z.string().nullable(),
  jobs: z.number().int(),
  previous_jobs: z.number().int().nullable(),
  skills: z.array(z.object({ name: z.string(), share: z.number(), change: z.number().nullable() })),
  roles: z.array(group),
  cities: z.array(group),
}) satisfies z.ZodType<TrendReport>;

/** Months with a trend post, newest first; empty while the API is down. */
export async function getTrendMonths(): Promise<TrendMonth[]> {
  'use cache';
  let months: TrendMonth[] | null = null;
  try {
    const response = await fetch(`${API}/api/v1/public/job-market/trends`, {
      signal: AbortSignal.timeout(15_000),
    });
    months = response.ok ? (monthsSchema.safeParse(await response.json()).data ?? null) : null;
  } catch {
    months = null;
  }
  cacheLife(months ? LIFETIME : FAILED);
  return months ?? [];
}

const MISSING = 'missing';

async function fetchReport(month: string): Promise<TrendReport | typeof MISSING | null> {
  'use cache';
  let found: TrendReport | typeof MISSING | null = null;
  try {
    const response = await fetch(`${API}/api/v1/public/job-market/trends/${month}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 404 || response.status === 422) found = MISSING;
    else if (response.ok) found = reportSchema.safeParse(await response.json()).data ?? null;
  } catch {
    found = null;
  }
  cacheLife(found ? LIFETIME : FAILED);
  return found;
}

export type ReportLookup =
  { state: 'found'; report: TrendReport } | { state: 'missing' } | { state: 'unavailable' };

/** Only the API's 404 makes the page 404; an outage is never taken for "no post". */
export async function getTrendReport(month: string): Promise<ReportLookup> {
  if (!MONTH.test(month)) return { state: 'missing' };
  const found = await fetchReport(month);
  if (found === MISSING) return { state: 'missing' };
  return found ? { state: 'found', report: found } : { state: 'unavailable' };
}

export const trendPath = (month: string) => `${BLOG_PATH}/trends/${month}`;

export function monthLabel(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** The day a month's post came out: the first of the next month. */
export function publishedOn(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return number === 12 ? `${year + 1}-01-01` : `${year}-${String(number + 1).padStart(2, '0')}-01`;
}

export function trendTitle(month: string): string {
  return `Tech hiring in India, ${monthLabel(month)}: top skills, fresher jobs and growing roles`;
}

export function trendDescription(month: string, jobs: number): string {
  return `The skills companies hired for in ${monthLabel(month)}, fresher jobs by city and the fastest-growing roles, counted from about ${jobs.toLocaleString('en-IN')} tech jobs open on an average day.`;
}

export const percent = (share: number) => `${Math.round(share * 100)}%`;

export function signedPercent(change: number): string {
  const value = Math.round(change * 100);
  return value > 0 ? `+${value}%` : `${value}%`;
}

/** Share-point change, e.g. "+3 pts". */
export function points(change: number): string {
  const value = Math.round(change * 100);
  return value > 0 ? `+${value} pts` : value < 0 ? `${value} pts` : 'no change';
}

/** One line for a month's post in the blog list and the RSS feed. */
export function trendSummary(month: string): string {
  return `The skills companies hired for in ${monthLabel(month)}, fresher jobs by city and the fastest-growing roles, from the jobs Rolesetu reads every day.`;
}

export type ListedPost = { path: string; title: string; description: string; published: string };

/** Written posts and monthly trend posts together, newest first. */
export async function listedPosts(
  written: { slug: string; title: string; description: string; published: string }[],
  pathOf: (slug: string) => string,
): Promise<ListedPost[]> {
  const months = await getTrendMonths();
  return [
    ...written.map((post) => ({
      path: pathOf(post.slug),
      title: post.title,
      description: post.description,
      published: post.published,
    })),
    ...months.map(({ month }) => ({
      path: trendPath(month),
      title: trendTitle(month),
      description: trendSummary(month),
      published: publishedOn(month),
    })),
  ].sort((a, b) => b.published.localeCompare(a.published));
}
