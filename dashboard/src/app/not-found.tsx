import Link from 'next/link';

import { PublicPage } from '@/components/landing/public-page';
import { FitCheckCta, Hero } from '@/features/job-market/components';

export default function NotFound() {
  return (
    <PublicPage trail={[{ name: 'Home', path: '/' }]}>
      <Hero title="This page moved or no longer exists">
        <p>The link may be old or mistyped. These are good places to pick up from:</p>
        <p className="flex flex-wrap gap-x-6 gap-y-2 text-base">
          <Link
            href="/jobs"
            className="text-primary font-medium underline-offset-4 hover:underline"
          >
            Browse fresh jobs
          </Link>
          <Link href="/" className="text-primary font-medium underline-offset-4 hover:underline">
            Check a job link free
          </Link>
        </p>
      </Hero>
      <FitCheckCta />
    </PublicPage>
  );
}
