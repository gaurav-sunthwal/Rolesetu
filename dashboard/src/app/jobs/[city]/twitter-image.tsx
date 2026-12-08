import { cityCard } from '@/features/job-market/page-cards';
import { PAGE_IMAGE } from '@/features/share/page-image';

// Its own file so the site-wide picture is not used for this page on X.
export const alt = 'Tech jobs in this city, from company careers sites';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ city: string }> }) {
  const { city } = await params;
  return cityCard(city);
}
