import type { ImageResponse } from 'next/og';

import { FRESHERS, getJobMarket, getMarketJob, period } from '@/features/job-market/data';
import { renderPageImage } from '@/features/share/page-image';

// Preview pictures for the job market pages. Each falls back to the site's own
// card when the data is missing, so a link always has a picture.

const jobs = (count: number) => `${count} ${count === 1 ? 'job' : 'jobs'}`;

export async function cityRoleCard(citySlug: string, roleSlug: string): Promise<ImageResponse> {
  const market = await getJobMarket();
  const city = market?.cities.find((item) => item.slug === citySlug);
  if (!market || !city) return renderPageImage({});
  if (roleSlug === FRESHERS) {
    return renderPageImage({
      eyebrow: 'Fresher jobs',
      title: `${jobs(city.fresher_jobs)} for freshers in ${city.name}`,
      detail: `Posted ${period(market)} on company careers sites`,
    });
  }
  const role = market.roles.find((item) => item.slug === roleSlug);
  const pair = market.city_roles.find((item) => item.city === citySlug && item.role === roleSlug);
  if (!role || !pair) return renderPageImage({});
  return renderPageImage({
    eyebrow: `${role.name} jobs`,
    title: `${pair.jobs} ${role.name} jobs in ${city.name}`,
    detail: `Posted ${period(market)} on company careers sites`,
    chips: role.skills.map((skill) => skill.name),
  });
}

export async function cityCard(citySlug: string): Promise<ImageResponse> {
  const market = await getJobMarket();
  const city = market?.cities.find((item) => item.slug === citySlug);
  if (!market || !city) return renderPageImage({});
  return renderPageImage({
    eyebrow: 'Tech jobs',
    title: `${jobs(city.jobs)} in ${city.name}`,
    detail: `${city.fresher_jobs} open to freshers · posted ${period(market)}`,
  });
}

export async function skillsCard(roleSlug: string): Promise<ImageResponse> {
  const market = await getJobMarket();
  const role = market?.roles.find((item) => item.slug === roleSlug);
  if (!role) return renderPageImage({});
  return renderPageImage({
    eyebrow: 'Skills in demand',
    title: `What ${role.name} jobs ask for`,
    detail: `Counted from ${jobs(role.jobs)} in India`,
    chips: role.skills.map((skill) => skill.name),
  });
}

export async function companyCard(companySlug: string): Promise<ImageResponse> {
  const market = await getJobMarket();
  const company = market?.companies.find((item) => item.slug === companySlug);
  if (!market || !company) return renderPageImage({});
  return renderPageImage({
    eyebrow: `${company.name} careers`,
    title: `${jobs(company.jobs)} at ${company.name} in India`,
    detail: `${company.fresher_jobs} open to freshers · posted ${period(market)}`,
    chips: company.skills.map((skill) => skill.name),
  });
}

export async function companyRoleCard(
  companySlug: string,
  roleSkills: string,
): Promise<ImageResponse> {
  const market = await getJobMarket();
  const roleSlug = /^(.+)-skills$/.exec(roleSkills)?.[1];
  const pair = market?.company_roles.find(
    (item) => item.company === companySlug && item.role === roleSlug,
  );
  const role = market?.roles.find((item) => item.slug === roleSlug);
  if (!pair || !role) return renderPageImage({});
  return renderPageImage({
    eyebrow: `${pair.company_name} · ${role.name}`,
    title: `Skills ${pair.company_name} asks for in ${role.name} jobs`,
    detail: `Counted from ${jobs(pair.jobs)}`,
    chips: pair.skills.map((skill) => skill.name),
  });
}

export async function jobCard(param: string): Promise<ImageResponse> {
  const lookup = await getMarketJob(param.slice(0, 12));
  if (lookup.state !== 'found') return renderPageImage({});
  const { job } = lookup;
  return renderPageImage({
    eyebrow: job.company,
    title: job.title,
    detail: job.places.length ? job.places.join(' · ') : job.location,
    chips: job.skills,
  });
}
