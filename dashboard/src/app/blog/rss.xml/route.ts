import { AUTHOR, BLOG_PATH, postPath, publishedPosts } from '@/content/blog';
import { listedPosts } from '@/features/trends/data';
import { absoluteUrl, SITE } from '@/lib/site';

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const rfc822 = (day: string) => new Date(`${day}T00:00:00Z`).toUTCString();

/** RSS 2.0 feed of published posts. */
export async function GET() {
  const posts = await listedPosts(publishedPosts(), postPath);
  const items = posts.map((post) =>
    [
      '<item>',
      `<title>${escape(post.title)}</title>`,
      `<link>${absoluteUrl(post.path)}</link>`,
      `<guid isPermaLink="true">${absoluteUrl(post.path)}</guid>`,
      `<description>${escape(post.description)}</description>`,
      `<pubDate>${rfc822(post.published)}</pubDate>`,
      `<dc:creator>${escape(AUTHOR.name)}</dc:creator>`,
      '</item>',
    ].join(''),
  );
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '<channel>',
    `<title>${escape(`${SITE.name} blog`)}</title>`,
    `<link>${absoluteUrl(BLOG_PATH)}</link>`,
    `<atom:link href="${absoluteUrl(`${BLOG_PATH}/rss.xml`)}" rel="self" type="application/rss+xml"/>`,
    '<description>What Indian tech jobs ask for, from the jobs Rolesetu reads every day.</description>',
    '<language>en</language>',
    ...(posts.length ? [`<lastBuildDate>${rfc822(posts[0].published)}</lastBuildDate>`] : []),
    ...items,
    '</channel>',
    '</rss>',
  ].join('\n');
  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
