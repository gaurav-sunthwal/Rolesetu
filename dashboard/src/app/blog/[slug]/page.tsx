import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { Display } from '@/components/brand/primitives';
import { GUTTER, PublicPage } from '@/components/landing/public-page';
import { AUTHOR, BLOG_PATH, postPath, publishedPost, publishedPosts } from '@/content/blog';
import { formatDay } from '@/features/job-market/data';
import { absoluteUrl, SITE } from '@/lib/site';

type Props = { params: Promise<{ slug: string }> };

// A build needs at least one page; this one is a 404 until a post is published.
export async function generateStaticParams() {
  const posts = publishedPosts();
  return posts.length ? posts.map((post) => ({ slug: post.slug })) : [{ slug: 'none' }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = publishedPost((await params).slug);
  if (!post) notFound();
  const path = postPath(post.slug);
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: path },
    authors: [AUTHOR],
    openGraph: {
      type: 'article',
      siteName: SITE.name,
      url: path,
      title: post.title,
      description: post.description,
      publishedTime: post.published,
      modifiedTime: post.updated,
      authors: [AUTHOR.name],
      images: [{ url: '/opengraph-image.png', width: 1200, height: 630, alt: SITE.tagline }],
    },
  };
}

export default async function Page({ params }: Props) {
  const post = publishedPost((await params).slug);
  if (!post) notFound();
  const path = postPath(post.slug);

  return (
    <PublicPage
      trail={[
        { name: 'Home', path: '/' },
        { name: 'Blog', path: BLOG_PATH },
        { name: post.title, path },
      ]}
      data={[
        {
          '@type': 'Article',
          '@id': absoluteUrl(path),
          mainEntityOfPage: absoluteUrl(path),
          headline: post.title,
          description: post.description,
          datePublished: post.published,
          dateModified: post.updated,
          author: { '@type': 'Person', name: AUTHOR.name, url: AUTHOR.url },
          publisher: { '@id': `${SITE.url}/#organization` },
          image: absoluteUrl('/opengraph-image.png'),
          inLanguage: 'en',
        },
      ]}
    >
      <article className={`${GUTTER} pt-8 pb-20 sm:pb-24`}>
        <Display as="h1" className="max-w-3xl">
          {post.title}
        </Display>
        <p className="text-muted-foreground mt-4 text-sm">
          By {AUTHOR.name} · <time dateTime={post.published}>{formatDay(post.published)}</time>
          {post.updated !== post.published ? (
            <>
              {' '}
              · Updated <time dateTime={post.updated}>{formatDay(post.updated)}</time>
            </>
          ) : null}
        </p>
        <div className="mt-10 max-w-2xl space-y-5 text-lg text-pretty">
          {post.blocks.map((block, index) =>
            block.type === 'h2' ? (
              <h2 key={index} className="pt-6 text-2xl font-medium tracking-tight">
                {block.text}
              </h2>
            ) : block.type === 'ul' ? (
              <ul key={index} className="text-muted-foreground list-disc space-y-2 pl-6">
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : (
              <p key={index} className="text-muted-foreground">
                {block.text}
              </p>
            ),
          )}
        </div>
      </article>
    </PublicPage>
  );
}
