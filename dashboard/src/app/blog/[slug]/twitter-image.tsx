import { publishedPost } from '@/content/blog';
import { PAGE_IMAGE, renderPageImage } from '@/features/share/page-image';

// Its own file so the site-wide picture is not used for this page on X.
export const alt = 'The title of this Rolesetu blog post';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = publishedPost(slug);
  return renderPageImage(
    post ? { eyebrow: 'Rolesetu blog', title: post.title, detail: post.description } : {},
  );
}
