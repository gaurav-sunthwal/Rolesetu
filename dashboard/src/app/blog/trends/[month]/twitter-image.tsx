import { getTrendReport, monthLabel, percent } from '@/features/trends/data';
import { PAGE_IMAGE, renderPageImage } from '@/features/share/page-image';

// Its own file so the site-wide picture is not used for this page on X.
export const alt = 'This month’s tech hiring numbers for India';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ month: string }> }) {
  const { month } = await params;
  const lookup = await getTrendReport(month);
  if (lookup.state !== 'found') return renderPageImage({});
  const { report } = lookup;
  return renderPageImage({
    eyebrow: `Tech hiring in India · ${monthLabel(month)}`,
    title: `${report.jobs.toLocaleString('en-IN')} tech jobs open on an average day`,
    detail: 'Top skills, fresher jobs by city and growing roles',
    chips: report.skills.slice(0, 6).map((skill) => `${skill.name} ${percent(skill.share)}`),
  });
}
