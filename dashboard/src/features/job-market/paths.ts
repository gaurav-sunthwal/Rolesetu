import type { MarketJob } from '@/lib/api/types';

/** Job page helpers with no server-only imports, so the dashboard can use them too. */

export const jobPath = (job: { key: string; slug: string }) => `/jobs/view/${job.key}-${job.slug}`;

export function formatDay(iso: string): string {
  return new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export function experience(job: Pick<MarketJob, 'min_years' | 'max_years'>): string | null {
  if (job.min_years === null) return null;
  if (job.max_years !== null && job.max_years !== job.min_years) {
    return `${job.min_years}–${job.max_years} years`;
  }
  return job.min_years === 0 ? 'Freshers' : `${job.min_years}+ years`;
}
