import { z } from 'zod';

// The public address of the site. Canonical links, the sitemap and social
// previews are all built from it, so it must be the address people really use.
const url = z
  .url()
  .parse(process.env.NEXT_PUBLIC_SITE_URL || 'https://rolesetu.tech')
  .replace(/\/$/, '');

export const SITE = {
  name: 'Rolesetu',
  url,
  title: 'Rolesetu: job match score, tailored resumes and job tracker',
  tagline: 'Know your fit before you apply',
  // Where the extension is installed from. NEXT_PUBLIC_CHROME_EXTENSION_URL can point elsewhere.
  chromeExtensionUrl: z
    .url()
    .parse(
      process.env.NEXT_PUBLIC_CHROME_EXTENSION_URL ||
        'https://chromewebstore.google.com/detail/bbpdnhlpapbkiadfdnkhacamojlkfbjl',
    ),
  // Rolesetu's own profiles. Google links them to this site (structured data
  // sameAs, footer links), so searches for the name find the site with them.
  profiles: [
    { label: 'LinkedIn', url: 'https://www.linkedin.com/company/rolesetu' },
    { label: 'Instagram', url: 'https://www.instagram.com/rolesetu' },
    { label: 'YouTube', url: 'https://www.youtube.com/@rolesetu' },
  ],
  // Published on the privacy policy and the Chrome Web Store listing.
  contactEmail: 'gauravsunthwalwork@gmail.com',
  description:
    'Paste a job link to see the skills it asks for, free. Rolesetu scores it against your resume, tailors your resume PDF, autofills forms and tracks applications.',
  // The day the public pages last changed. Bump it when their content does.
  updated: '2026-12-25',
} as const;

// The home page keeps its trailing slash so the sitemap, breadcrumbs and the
// page's canonical link all name it exactly the same way.
export function absoluteUrl(path: string): string {
  return `${SITE.url}${path}`;
}

// The same values under flat names, for files that import them one at a time.
export const SITE_URL = SITE.url;
export const SITE_NAME = SITE.name;
export const SITE_TITLE = SITE.title;
export const SITE_DESCRIPTION = SITE.description;
