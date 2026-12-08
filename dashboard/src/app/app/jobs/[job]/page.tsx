import type { Metadata } from 'next';

import { JobView } from '@/features/career-jobs/components/job-view';

export const metadata: Metadata = { title: 'Job' };

// Gated by client-side auth (see AuthGuard), so this page cannot be an instant navigation.
export const instant = false;

type Props = { params: Promise<{ job: string }> };

export default async function Page({ params }: Props) {
  const { job } = await params;
  // The first 12 characters are the job's key; anything after is a readable slug.
  return <JobView jobKey={job.slice(0, 12)} />;
}
