import type { MetadataRoute } from 'next';
import { connection } from 'next/server';

import { getJobLinks, getJobMarket, jobPath, JOBS_PER_SITEMAP } from '@/features/job-market/data';
import { absoluteUrl } from '@/lib/site';

/** Job pages, split into files at /jobs/view/sitemap/<id>.xml; robots.txt lists each one. */
export async function jobSitemapIds(): Promise<{ id: number }[]> {
  const [market, links] = await Promise.all([getJobMarket(), getJobLinks()]);
  // While collection has stopped the jobs may be closed: none of them are offered to search.
  const count = market && !market.stale ? links.length : 0;
  return Array.from({ length: Math.max(1, Math.ceil(count / JOBS_PER_SITEMAP)) }, (_, id) => ({
    id,
  }));
}

export const generateSitemaps = jobSitemapIds;

export default async function sitemap(props: {
  id: Promise<string>;
}): Promise<MetadataRoute.Sitemap> {
  const id = Number(await props.id);
  // Per request, like /sitemap.xml: a static file would keep a failed build's empty list.
  await connection();
  const [market, links] = await Promise.all([getJobMarket(), getJobLinks()]);
  if (market?.stale) return [];
  // Like /sitemap.xml: a 5xx keeps the crawler's last list, an empty one would drop every job.
  if (!market || !links.length) throw new Error('The job market API could not be reached');
  return links.slice(id * JOBS_PER_SITEMAP, (id + 1) * JOBS_PER_SITEMAP).map((link) => ({
    url: absoluteUrl(jobPath(link)),
    lastModified: link.posted_on,
    changeFrequency: 'weekly' as const,
    priority: 0.5,
  }));
}
