import { skillsCard } from '@/features/job-market/page-cards';
import { PAGE_IMAGE } from '@/features/share/page-image';

// Its own file so the site-wide picture is not used for this page on X.
export const alt = 'The keywords this role’s jobs ask for, to check your resume against';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  return skillsCard(role);
}
