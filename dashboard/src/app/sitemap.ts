import type { MetadataRoute } from 'next';

import { publishedPosts, postPath } from '@/content/blog';
import { FEATURE_PAGES, FEATURES_PATH, featurePath } from '@/content/marketing';
import { getJobMarket, marketPages } from '@/features/job-market/data';
import { absoluteUrl, SITE } from '@/lib/site';

// One file is enough well past 10,000 pages (the limit is 50,000); split with generateSitemaps beyond that.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const market = await getJobMarket();
  const marketUpdated = market?.collected_at ?? SITE.updated;
  const posts = publishedPosts();

  return [
    { url: absoluteUrl('/'), lastModified: SITE.updated, changeFrequency: 'weekly', priority: 1 },
    {
      url: absoluteUrl(FEATURES_PATH),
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
    ...(market && !market.stale ? ['/jobs', '/skills'] : []).map((path) => ({
      url: absoluteUrl(path),
      lastModified: marketUpdated,
      changeFrequency: 'daily' as const,
      priority: 0.7,
    })),
    ...(market ? marketPages(market) : [])
      .filter((page) => page.indexable)
      .map((page) => ({
        url: absoluteUrl(page.path),
        lastModified: marketUpdated,
        changeFrequency: 'daily' as const,
        priority: 0.6,
      })),
    ...(posts.length
      ? [
          {
            url: absoluteUrl('/blog'),
            lastModified: posts[0].updated,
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
