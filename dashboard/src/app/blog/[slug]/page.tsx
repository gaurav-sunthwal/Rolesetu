import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { Display } from '@/components/brand/primitives';
import { GUTTER, PublicPage } from '@/components/landing/public-page';
import { AUTHOR, BLOG_PATH, postForPage, postPath, publishedPosts } from '@/content/blog';
import { formatDay } from '@/features/job-market/data';
import { absoluteUrl, SITE } from '@/lib/site';

type Props = { params: Promise<{ slug: string }> };

// "[label](/path)" in a post's text is a link to a page on this site; nothing else is.
const LINK = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;

function Rich({ text }: { text: string }): ReactNode {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    parts.push(text.slice(last, match.index));
    parts.push(
      <Link
        key={match.index}
        href={match[2]}
        className="text-primary underline underline-offset-4 hover:no-underline"
      >
        {match[1]}
      </Link>,
    );
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return parts;
}

// A build needs at least one page; this one is a 404 until a post is published.
export async function generateStaticParams() {
  const posts = publishedPosts();
  return posts.length ? posts.map((post) => ({ slug: post.slug })) : [{ slug: 'none' }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = postForPage((await params).slug);
  if (!post) notFound();
  const path = postPath(post.slug);
  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: path },
    robots: post.draft ? { index: false, follow: false } : undefined,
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
    },
  };
}

export default async function Page({ params }: Props) {
  const post = postForPage((await params).slug);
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
        {post.draft ? (
          <p className="bg-warning/15 mb-6 inline-block rounded-full px-3 py-1 text-sm font-medium">
            Draft: only shown on a local dev server
          </p>
        ) : null}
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
                <Rich text={block.text} />
              </h2>
            ) : block.type === 'ul' ? (
              <ul key={index} className="text-muted-foreground list-disc space-y-2 pl-6">
                {block.items.map((item) => (
                  <li key={item}>
                    <Rich text={item} />
                  </li>
                ))}
              </ul>
            ) : (
              <p key={index} className="text-muted-foreground">
                <Rich text={block.text} />
              </p>
            ),
          )}
        </div>
      </article>
    </PublicPage>
  );
}
