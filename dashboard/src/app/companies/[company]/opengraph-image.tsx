import { companyCard } from '@/features/job-market/page-cards';
import { PAGE_IMAGE } from '@/features/share/page-image';

export const alt = 'This company’s open jobs in India';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ company: string }> }) {
  const { company } = await params;
  return companyCard(company);
}
