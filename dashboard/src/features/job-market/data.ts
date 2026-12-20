import type { Metadata } from 'next';
import { cacheLife } from 'next/cache';
import { z } from 'zod';

import { atsRolePath } from '@/content/marketing';
import { SITE } from '@/lib/site';

import { formatDay, jobPath } from '@/features/job-market/paths';

export { formatDay, jobPath };

import type { JobMarket, MarketJobDetail, MarketJobLink, MarketJobPage } from '@/lib/api/types';

const API = z.url().parse(process.env.NEXT_PUBLIC_API_BASE_URL).replace(/\/$/, '');

/**
 * A page needs at least this many real jobs to be indexed. Fewer, and it is
 * thin: still shown to a visitor who follows a link, but marked noindex and
 * left out of the sitemap.
 */
export const MIN_JOBS = 5;

// Jobs are collected every morning; refreshing every few hours keeps pages within a day of it.
const LIFETIME = { stale: 300, revalidate: 6 * 60 * 60, expire: 7 * 24 * 60 * 60 };

const skillCount = z.object({ name: z.string(), jobs: z.number().int() });

const marketSchema = z.object({
  collected_at: z.string().nullable(),
  stale: z.boolean(),
  days: z.number().int(),
  total_jobs: z.number().int(),
  skills: z.array(skillCount),
  roles: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      jobs: z.number().int(),
      fresher_jobs: z.number().int(),
      skills: z.array(skillCount),
    }),
  ),
  cities: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      jobs: z.number().int(),
      fresher_jobs: z.number().int(),
    }),
  ),
  city_roles: z.array(
    z.object({
      city: z.string(),
      role: z.string(),
      jobs: z.number().int(),
      fresher_jobs: z.number().int(),
    }),
  ),
  companies: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      jobs: z.number().int(),
      fresher_jobs: z.number().int(),
      cities: z.array(z.object({ slug: z.string(), jobs: z.number().int() })),
      skills: z.array(skillCount),
    }),
  ),
  company_roles: z.array(
    z.object({
      company: z.string(),
      company_name: z.string(),
      role: z.string(),
      jobs: z.number().int(),
      skills: z.array(skillCount),
    }),
  ),
}) satisfies z.ZodType<JobMarket>;

const jobSchema = z.object({
  key: z.string(),
  slug: z.string(),
  title: z.string(),
  company: z.string(),
  company_slug: z.string(),
  location: z.string(),
  url: z.url(),
  posted_on: z.string().nullable(),
  first_seen: z.string(),
  min_years: z.number().nullable(),
  max_years: z.number().nullable(),
  // Defaults keep pages working against an API from before these were listed.
  work_mode: z.enum(['remote', 'hybrid', 'onsite', 'not_stated']).default('not_stated'),
  skills: z.array(z.string()).default([]),
});

const jobsSchema = z.object({
  total: z.number().int(),
  items: z.array(jobSchema),
}) satisfies z.ZodType<MarketJobPage>;

const jobDetailSchema = jobSchema.extend({
  description: z.string(),
  places: z.array(z.string()),
  city_slugs: z.array(z.string()),
  role_slug: z.string().nullable(),
  role_name: z.string().nullable(),
  fresher: z.boolean(),
  employment_type: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'INTERN']).nullable(),
  valid_through: z.string(),
  indexable: z.boolean(),
}) satisfies z.ZodType<MarketJobDetail>;

const jobLinksSchema = z.array(
  z.object({ key: z.string(), slug: z.string(), posted_on: z.string() }),
) satisfies z.ZodType<MarketJobLink[]>;

/** Every job page that belongs in search, newest first; empty while the API is down. */
export async function getJobLinks(): Promise<MarketJobLink[]> {
  'use cache';
  const links = await fetchParsed('/job-links', jobLinksSchema);
  cacheLife(links ? LIFETIME : FAILED);
  return links ?? [];
}

/** The most jobs the API sends in one page. */
export const JOBS_PER_PAGE = 50;

/** Google reads at most 50,000 URLs from one sitemap file. */
export const JOBS_PER_SITEMAP = 40_000;

// A failure is cached briefly, never thrown: an error inside a cached function
// fails the whole build, even when the caller catches it. Asked again after a
// minute, so a short API restart does not keep the sitemaps failing for long.
const FAILED = { stale: 30, revalidate: 60, expire: 3600 };

async function fetchParsed<T>(path: string, schema: z.ZodType<T>): Promise<T | null> {
  try {
    const response = await fetch(`${API}/api/v1/public/job-market${path}`, {
      signal: AbortSignal.timeout(15_000),
    });
    const parsed = response.ok ? schema.safeParse(await response.json()) : null;
    return parsed?.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** This week's job counts, or null while the API cannot be reached. */
export async function getJobMarket(): Promise<JobMarket | null> {
  'use cache';
  const market = await fetchParsed('', marketSchema);
  cacheLife(market ? LIFETIME : FAILED);
  return market;
}

async function fetchJobs(query: string): Promise<MarketJobPage | null> {
  'use cache';
  const jobs = await fetchParsed(`/jobs?${query}`, jobsSchema);
  cacheLife(jobs ? LIFETIME : FAILED);
  return jobs;
}

export async function getMarketJobs(filter: {
  city?: string;
  role?: string;
  company?: string;
  freshers?: boolean;
}): Promise<MarketJobPage | null> {
  const query = new URLSearchParams({ limit: String(JOBS_PER_PAGE) });
  if (filter.city) query.set('city', filter.city);
  if (filter.role) query.set('role', filter.role);
  if (filter.company) query.set('company', filter.company);
  if (filter.freshers) query.set('freshers', 'true');
  return fetchJobs(query.toString());
}

const MISSING = 'missing';

/** One job, `MISSING` once it is no longer collected, or null when the API failed. */
async function fetchJob(key: string): Promise<MarketJobDetail | typeof MISSING | null> {
  'use cache';
  let found: MarketJobDetail | typeof MISSING | null = null;
  try {
    const response = await fetch(`${API}/api/v1/public/job-market/jobs/${key}`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 404 || response.status === 422) found = MISSING;
    else if (response.ok) found = jobDetailSchema.safeParse(await response.json()).data ?? null;
  } catch {
    found = null;
  }
  // Shorter than the lists: a job that closed should leave its page within the hour.
  cacheLife(found ? { stale: 300, revalidate: 3600, expire: 24 * 60 * 60 } : FAILED);
  return found;
}

export type JobLookup =
  { state: 'found'; job: MarketJobDetail } | { state: 'missing' } | { state: 'unavailable' };

/** A brief outage is never taken for "removed": only the API's 404 makes the page 404. */
export async function getMarketJob(key: string): Promise<JobLookup> {
  if (!/^[0-9a-f]{12}$/.test(key)) return { state: 'missing' };
  const found = await fetchJob(key);
  if (found === MISSING) return { state: 'missing' };
  return found ? { state: 'found', job: found } : { state: 'unavailable' };
}

export type MarketRole = JobMarket['roles'][number];
export type MarketCity = JobMarket['cities'][number];

/** The path segment that lists a city's fresher jobs instead of one role's. */
export const FRESHERS = 'freshers';

export const skillsPath = (role: string) => `/skills/${role}`;
export const cityPath = (city: string) => `/jobs/${city}`;
export const cityRolePath = (city: string, role: string) => `/jobs/${city}/${role}`;
export const companyPath = (company: string) => `/companies/${company}`;
export const companySkillsPath = (company: string, role: string) =>
  `/companies/${company}/${role}-skills`;

/**
 * Whether a page has enough jobs to be indexed. Never while the jobs are stale:
 * the pages would be telling search engines old jobs are new.
 */
export function enough(market: JobMarket, jobs: number): boolean {
  return !market.stale && jobs >= MIN_JOBS;
}

/** When the jobs were posted, in words that stay true when collection has fallen behind. */
export function period(market: JobMarket): string {
  return market.stale && market.collected_at
    ? `in the week up to ${formatDay(market.collected_at)}`
    : `in the last ${market.days} days`;
}

/** Every page the job market supports today, and whether each has enough jobs to index. */
export function marketPages(market: JobMarket): { path: string; indexable: boolean }[] {
  const indexable = (jobs: number) => enough(market, jobs);
  return [
    ...market.roles.flatMap((role) => [
      { path: skillsPath(role.slug), indexable: indexable(role.jobs) },
      { path: atsRolePath(role.slug), indexable: indexable(role.jobs) },
    ]),
    ...market.cities.flatMap((city) => [
      { path: cityPath(city.slug), indexable: indexable(city.jobs) },
      { path: cityRolePath(city.slug, FRESHERS), indexable: indexable(city.fresher_jobs) },
    ]),
    ...market.city_roles.map((pair) => ({
      path: cityRolePath(pair.city, pair.role),
      indexable: indexable(pair.jobs),
    })),
    ...market.companies.map((company) => ({
      path: companyPath(company.slug),
      indexable: indexable(company.jobs),
    })),
    ...market.company_roles.map((pair) => ({
      path: companySkillsPath(pair.company, pair.role),
      indexable: indexable(pair.jobs),
    })),
  ];
}

/**
 * Metadata while the API cannot be reached. A noindex here made Google drop pages
 * whenever the API restarted, so outside a build this throws instead: a crawler gets a
 * 5xx and retries later, and a background refresh keeps the last good page. A build
 * must not fail on an API outage, so there it is still a noindex placeholder.
 */
export function unavailableMetadata(title: string): Metadata {
  if (process.env.NEXT_PHASE !== 'phase-production-build') {
    throw new Error('The job market API could not be reached');
  }
  return { title, robots: { index: false, follow: true } };
}

/** Title, description and canonical for a job market page; thin pages are kept out of search. */
export function marketMetadata(page: {
  title: string;
  description: string;
  path: string;
  indexable: boolean;
}): Metadata {
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: page.path },
    robots: page.indexable ? undefined : { index: false, follow: true },
    openGraph: {
      type: 'website',
      siteName: SITE.name,
      locale: 'en_US',
      url: page.path,
      title: page.title,
      description: page.description,
    },
    twitter: { card: 'summary_large_image', title: page.title, description: page.description },
  };
}

export function webPage(path: string, title: string, description: string) {
  return {
    '@type': 'CollectionPage',
    '@id': `${SITE.url}${path}`,
    url: `${SITE.url}${path}`,
    name: title,
    description,
    isPartOf: { '@id': `${SITE.url}/#website` },
  };
}

export const isAre = (count: number) => (count === 1 ? 'is' : 'are');

export const listOf = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
