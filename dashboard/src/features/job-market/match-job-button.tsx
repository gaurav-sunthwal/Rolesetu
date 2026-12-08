'use client';

import { ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { savePendingJob } from '@/features/preview/pending-job';

/**
 * Opens the visitor's match for this exact job. Signed out, they sign in first
 * (and add a resume if they are new); the check page then scores the saved link.
 */
export function MatchJobButton({
  url,
  children,
  variant,
}: {
  url: string;
  children: React.ReactNode;
  variant?: 'default' | 'outline';
}) {
  const router = useRouter();
  return (
    <Button
      size="lg"
      variant={variant}
      onClick={() => {
        savePendingJob(url);
        router.push('/app/check');
      }}
    >
      {children}
      <ArrowRight aria-hidden className="size-4" />
    </Button>
  );
}
