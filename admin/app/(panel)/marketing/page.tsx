import { RedditPosts } from '@/components/marketing/RedditPosts';
import { PageHeader } from '@/components/ui';

export default function MarketingPage() {
  return (
    <>
      <PageHeader
        title="Reddit"
        subtitle="Copy a post, publish it on Reddit, add the comment with our link, then delete it here."
      />
      <RedditPosts />
    </>
  );
}
