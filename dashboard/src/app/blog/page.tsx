import type { Metadata } from 'next';
import Link from 'next/link';

import { Display } from '@/components/brand/primitives';
import { GUTTER, PublicPage } from '@/components/landing/public-page';
import { BLOG_PATH, postPath, publishedPosts } from '@/content/blog';
import { formatDay, webPage } from '@/features/job-market/data';
import { listedPosts } from '@/features/trends/data';

const TITLE = 'Rolesetu blog: what Indian tech jobs ask for';
const DESCRIPTION =
  'Posts built from the jobs Rolesetu reads every day: the skills employers in India ask for, by role, city and company.';

const allPosts = () => listedPosts(publishedPosts(), postPath);

export async function generateMetadata(): Promise<Metadata> {
  const posts = await allPosts();
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: {
      canonical: BLOG_PATH,
      types: { 'application/rss+xml': [{ url: `${BLOG_PATH}/rss.xml`, title: 'Rolesetu blog' }] },
    },
    // An empty blog is a thin page; it is indexed once the first post is out.
    robots: posts.length ? undefined : { index: false, follow: true },
  };
}

export default async function Page() {
  const posts = await allPosts();
  return (
    <PublicPage
      trail={[
        { name: 'Home', path: '/' },
        { name: 'Blog', path: BLOG_PATH },
      ]}
      data={[webPage(BLOG_PATH, TITLE, DESCRIPTION)]}
    >
      <section className={`${GUTTER} pt-8 pb-20 sm:pb-24`}>
        <Display as="h1" className="max-w-3xl sm:text-6xl">
          Blog
        </Display>
        <p className="text-muted-foreground mt-6 max-w-2xl text-lg text-pretty">{DESCRIPTION}</p>
        {posts.length ? (
          <ul className="mt-12 divide-y border-y">
            {posts.map((post) => (
              <li key={post.path} className="py-6">
                <Link href={post.path} className="group block">
                  <h2 className="text-xl font-medium tracking-tight group-hover:underline">
                    {post.title}
                  </h2>{' '}
                  <p className="text-muted-foreground mt-2">{post.description}</p>{' '}
                  <p className="text-muted-foreground mt-2 text-sm">
                    <time dateTime={post.published}>{formatDay(post.published)}</time>
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground mt-12">
            The first post is on its way. Meanwhile, see{' '}
            <Link href="/skills" className="text-primary underline-offset-4 hover:underline">
              the skills in demand this week
            </Link>
            .
          </p>
        )}
      </section>
    </PublicPage>
  );
}
