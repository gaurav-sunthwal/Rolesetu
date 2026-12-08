import { PAGE_IMAGE, renderPageImage } from '@/features/share/page-image';

export const alt = 'Rolesetu free ATS resume checker: a score out of 100 and the lines to fix';
export const size = PAGE_IMAGE.size;
export const contentType = 'image/png';

export default function Image() {
  return renderPageImage({
    eyebrow: 'Free tool, no sign-in',
    title: 'Free ATS resume checker',
    detail: 'A score out of 100 from 14 checks, and the exact lines to fix before you apply.',
  });
}
