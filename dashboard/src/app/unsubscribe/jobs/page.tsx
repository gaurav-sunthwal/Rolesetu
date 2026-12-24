import type { Metadata } from 'next';
import Link from 'next/link';

import { Logo } from '@/components/logo';

import { UnsubscribeReasons } from './unsubscribe-reasons';

export const metadata: Metadata = {
  title: 'Daily job email stopped',
  robots: { index: false, follow: false },
};

/** Opened from the small Unsubscribe link at the bottom of the daily job email. */
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <div className="flex min-h-svh flex-col items-center justify-center px-4 py-10">
      <Link href="/" className="mb-8">
        <Logo />
      </Link>
      <main className="bg-card w-full max-w-md rounded-2xl border p-7 shadow-xl shadow-black/5">
        <UnsubscribeReasons token={t ?? ''} />
      </main>
    </div>
  );
}
