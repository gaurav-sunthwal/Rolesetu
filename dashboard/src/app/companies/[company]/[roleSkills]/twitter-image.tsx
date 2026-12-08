import { companyRoleCard } from '@/features/job-market/page-cards';
import { PAGE_IMAGE } from '@/features/share/page-image';

// Its own file so the site-wide picture is not used for this page on X.
export const alt = 'The skills this company asks for in this role';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default async function Image({
  params,
}: {
  params: Promise<{ company: string; roleSkills: string }>;
}) {
  const { company, roleSkills } = await params;
  return companyRoleCard(company, roleSkills);
}
