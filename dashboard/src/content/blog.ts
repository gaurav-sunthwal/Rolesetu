/**
 * Blog posts, kept as data like the rest of the public words, so the page, its
 * structured data and the RSS feed say the same thing. A post with
 * `draft: true` is never routed, listed, fed or put in the sitemap.
 */

export type BlogBlock =
  { type: 'p'; text: string } | { type: 'h2'; text: string } | { type: 'ul'; items: string[] };

export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  /** YYYY-MM-DD */
  published: string;
  updated: string;
  draft: boolean;
  blocks: BlogBlock[];
};

export const AUTHOR = { name: 'Gaurav Sunthwal', url: 'https://github.com/gaurav-sunthwal' };

export const BLOG_PATH = '/blog';

// Drafts in progress live in docs/blog-drafts until they are written up here.
const POSTS: BlogPost[] = [];

export function publishedPosts(): BlogPost[] {
  return POSTS.filter((post) => !post.draft).sort((a, b) => b.published.localeCompare(a.published));
}

export function publishedPost(slug: string): BlogPost | undefined {
  return publishedPosts().find((post) => post.slug === slug);
}

export function postPath(slug: string): string {
  return `${BLOG_PATH}/${slug}`;
}
