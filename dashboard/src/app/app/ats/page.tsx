import type { Metadata } from 'next';

import { AtsReportPage } from '@/features/ats-check/components/ats-report';

export const metadata: Metadata = { title: 'ATS check' };

// Gated by client-side auth (see AuthGuard), so this page cannot be an instant navigation.
export const instant = false;

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight">ATS check</h1>
      <AtsReportPage inApp />
    </div>
  );
}
