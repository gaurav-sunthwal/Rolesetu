import { jobCard } from '@/features/job-market/page-cards';
import { PAGE_IMAGE } from '@/features/share/page-image';

export const alt = 'This job’s title, company, location and skills';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ job: string }> }) {
  const { job } = await params;
  return jobCard(job);
}
