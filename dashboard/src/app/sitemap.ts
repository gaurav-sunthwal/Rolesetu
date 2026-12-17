import type { MetadataRoute } from 'next';
import { connection } from 'next/server';

import { publishedPosts, postPath } from '@/content/blog';
import { ATS_CHECKER_PATH, FEATURE_PAGES, FEATURES_PATH, featurePath } from '@/content/marketing';
import { getJobMarket, marketPages } from '@/features/job-market/data';
import { getTrendMonths, publishedOn, trendPath } from '@/features/trends/data';
import { absoluteUrl, SITE } from '@/lib/site';

// One file is enough well past 10,000 pages (the limit is 50,000); split with generateSitemaps beyond that.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Built per request, not once at deploy: a sitemap is static by default, so one
  // failed API call during the build left every job page out until the next deploy.
  // The data underneath stays cached (getJobMarket), so this is cheap.
  await connection();
  const market = await getJobMarket();
  // A 5xx makes a crawler keep the list it has and come back; a list without the job
  // market pages would tell it they are gone, each time the API restarts.
  if (!market) throw new Error('The job market API could not be reached');
  const marketUpdated = market.collected_at ?? SITE.updated;
  const posts = publishedPosts();
  const months = await getTrendMonths();
  const blogUpdated = [posts[0]?.updated, months[0] && publishedOn(months[0].month)]
    .filter((day): day is string => Boolean(day))
    .sort()
    .at(-1);

  return [
    { url: absoluteUrl('/'), lastModified: SITE.updated, changeFrequency: 'weekly', priority: 1 },
    {
      url: absoluteUrl(FEATURES_PATH),
      lastModified: SITE.updated,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: absoluteUrl(ATS_CHECKER_PATH),
      lastModified: SITE.updated,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    ...FEATURE_PAGES.map((page) => ({
      url: absoluteUrl(featurePath(page.slug)),
      lastModified: SITE.updated,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...(!market.stale ? ['/jobs', '/jobs-for-freshers', '/skills'] : []).map((path) => ({
      url: absoluteUrl(path),
      lastModified: marketUpdated,
      changeFrequency: 'daily' as const,
      priority: 0.7,
    })),
    ...marketPages(market)
      .filter((page) => page.indexable)
      .map((page) => ({
        url: absoluteUrl(page.path),
        lastModified: marketUpdated,
        changeFrequency: 'daily' as const,
        priority: 0.6,
      })),
    ...(blogUpdated
      ? [
          {
            url: absoluteUrl('/blog'),
            lastModified: blogUpdated,
            changeFrequency: 'weekly' as const,
            priority: 0.6,
          },
        ]
      : []),
    ...posts.map((post) => ({
      url: absoluteUrl(postPath(post.slug)),
      lastModified: post.updated,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
    ...months.map(({ month }) => ({
      url: absoluteUrl(trendPath(month)),
      lastModified: publishedOn(month),
      changeFrequency: 'yearly' as const,
      priority: 0.6,
    })),
    {
      url: absoluteUrl('/faq'),
      lastModified: SITE.updated,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: absoluteUrl('/privacy'),
      lastModified: SITE.updated,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];
}
