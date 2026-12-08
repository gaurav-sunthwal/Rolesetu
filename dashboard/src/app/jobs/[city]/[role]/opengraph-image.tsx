import { cityRoleCard } from '@/features/job-market/page-cards';
import { PAGE_IMAGE } from '@/features/share/page-image';

export const alt = 'Jobs for this role in this city, from company careers sites';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default async function Image({
  params,
}: {
  params: Promise<{ city: string; role: string }>;
}) {
  const { city, role } = await params;
  return cityRoleCard(city, role);
}
