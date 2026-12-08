import { companyCard } from '@/features/job-market/page-cards';
import { PAGE_IMAGE } from '@/features/share/page-image';

// Its own file so the site-wide picture is not used for this page on X.
export const alt = 'This company’s open jobs in India';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ company: string }> }) {
  const { company } = await params;
  return companyCard(company);
}
