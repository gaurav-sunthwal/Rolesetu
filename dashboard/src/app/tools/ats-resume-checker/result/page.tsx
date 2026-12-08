import type { Metadata } from 'next';

import { GUTTER, PublicPage } from '@/components/landing/public-page';
import { ATS_CHECKER_PATH, ATS_REPORT_PATH } from '@/content/marketing';
import { AtsReportPage } from '@/features/ats-check/components/ats-report';

export const metadata: Metadata = {
  title: 'Your ATS resume report',
  // Each visitor's own report: nothing here for search engines.
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <PublicPage
      trail={[
        { name: 'Home', path: '/' },
        { name: 'ATS resume checker', path: ATS_CHECKER_PATH },
        { name: 'Your report', path: ATS_REPORT_PATH },
      ]}
    >
      <section className={`${GUTTER} pt-8 pb-20 sm:pb-24`}>
        <AtsReportPage />
      </section>
    </PublicPage>
  );
}
