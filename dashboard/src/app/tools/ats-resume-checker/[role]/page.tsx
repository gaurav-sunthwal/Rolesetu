import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { FaqList } from '@/components/landing/faq';
import { GUTTER, PublicPage } from '@/components/landing/public-page';
import { faqData } from '@/components/landing/structured-data';
import { ATS_CHECKER_PATH, atsRolePath, type Faq } from '@/content/marketing';
import { AtsForm } from '@/features/ats-check/components/ats-checker';
import {
  Hero,
  LinkGrid,
  MarketUnavailable,
  PageSkeleton,
  Section,
  SkillTable,
} from '@/features/job-market/components';
import {
  cityRolePath,
  enough,
  getJobMarket,
  listOf,
  marketMetadata,
  MIN_JOBS,
  period,
  skillsPath,
  unavailableMetadata,
} from '@/features/job-market/data';
import type { JobMarket } from '@/lib/api/types';
import { absoluteUrl } from '@/lib/site';

type Props = { params: Promise<{ role: string }> };

// Used when the API cannot be reached at build time: a build needs at least one page.
const FALLBACK = [{ role: 'software-engineer' }];

export async function generateStaticParams() {
  const market = await getJobMarket();
  const roles = market?.roles.filter((role) => role.jobs >= MIN_JOBS) ?? [];
  return roles.length ? roles.map((role) => ({ role: role.slug })) : FALLBACK;
}

function describe(market: JobMarket, slug: string) {
  const role = market.roles.find((item) => item.slug === slug);
  if (!role || role.jobs === 0) return null;
  const top = role.skills.slice(0, 3).map((skill) => skill.name);
  return {
    role,
    path: atsRolePath(slug),
    title: `${role.name} resume ATS checker: free score and the keywords to include`,
    description: `Check your ${role.name} resume’s ATS score free, and see the keywords ${role.jobs} ${role.name} jobs in India asked for ${period(market)}${top.length ? `: ${listOf(top)}` : ''}. No sign-in.`,
    indexable: enough(market, role.jobs),
  };
}

function faqs(market: JobMarket, page: NonNullable<ReturnType<typeof describe>>): Faq[] {
  const { role } = page;
  const keywords = role.skills
    .slice(0, 8)
    .map((skill) => `${skill.name} (${Math.round((skill.jobs / role.jobs) * 100)}%)`);
  return [
    {
      question: `What keywords should a ${role.name} resume have?`,
      answer: keywords.length
        ? `The skills asked for most in ${role.jobs} ${role.name} jobs posted in India ${period(market)}, with the share of jobs naming each: ${listOf(keywords)}. Include the ones you really have, named inside bullets about work you did.`
        : `Name the tools and skills from the job you are applying for, inside bullets about work you did.`,
    },
    {
      question: `What is a good ATS score for a ${role.name} resume?`,
      answer:
        '80 or more out of 100 is ready to send. Between 60 and 79 a few fixes will help, and under 60 you should fix the failed checks before applying. The score is the same for every role; what changes by role is which keywords a recruiter searches for.',
    },
    {
      question: `Should I put ${role.skills[0]?.name ?? 'skills'} in a skills section or in my bullets?`,
      answer:
        'Both, if you really have it. A skills list helps the ATS file you under the right keyword, but a skill named in a bullet about real work, ideally with a number, is what convinces the recruiter who reads it.',
    },
    {
      question: `Is this ${role.name} ATS resume checker free?`,
      answer:
        'Yes. Paste your resume or upload a PDF: 5 checks a day without signing in. We keep a copy to improve the checker. You get a score out of 100, every check it passed and the exact lines to fix.',
    },
  ];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { role } = await params;
  const market = await getJobMarket();
  if (!market) return unavailableMetadata('ATS resume checker');
  const page = describe(market, role);
  if (!page) notFound();
  return marketMetadata(page);
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ role }) => (
        <RoleChecker slug={role} />
      ))}
    </Suspense>
  );
}

async function RoleChecker({ slug }: { slug: string }) {
  const market = await getJobMarket();
  const trail = [
    { name: 'Home', path: '/' },
    { name: 'ATS score checker', path: ATS_CHECKER_PATH },
  ];
  if (!market) {
    return (
      <PublicPage trail={trail}>
        <MarketUnavailable />
      </PublicPage>
    );
  }
  const page = describe(market, slug);
  if (!page) notFound();
  const { role } = page;
  const questions = faqs(market, page);
  const cityNames = new Map(market.cities.map((city) => [city.slug, city.name]));
  const cities = market.city_roles.filter((pair) => pair.role === slug && pair.jobs >= MIN_JOBS);
  const otherRoles = market.roles.filter((item) => item.slug !== slug && item.jobs >= MIN_JOBS);
  const [first, second] = role.skills;

  return (
    <PublicPage
      trail={[...trail, { name: role.name, path: page.path }]}
      data={[
        {
          '@type': 'WebApplication',
          '@id': absoluteUrl(page.path),
          url: absoluteUrl(page.path),
          name: page.title,
          description: page.description,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
        },
        faqData(questions),
      ]}
    >
      <Hero title={`ATS resume checker for ${role.name} jobs`}>
        <p>
          Check your {role.name} resume’s ATS score free: a score out of 100, the exact lines to
          fix, and the skills an ATS will find. Then compare them with the keywords {role.jobs}{' '}
          {role.name} jobs in India asked for {period(market)}.
        </p>
      </Hero>
      <section className={`${GUTTER} pb-16`}>
        <div className="max-w-2xl">
          <AtsForm />
        </div>
      </section>

      {role.skills.length ? (
        <Section title={`Keywords ${role.name} jobs ask for`}>
          <p className="text-muted-foreground mb-6 max-w-2xl text-pretty">
            Counted from {role.name} jobs on companies’ own careers sites. A recruiter searching the
            ATS types words like these; name the ones you have inside bullets about real work.
          </p>
          <SkillTable skills={role.skills} total={role.jobs} />
        </Section>
      ) : null}

      {first ? (
        <Section title={`How to get ${role.name} keywords past the ATS`}>
          <ul className="text-muted-foreground max-w-2xl list-disc space-y-3 pl-5 text-pretty">
            <li>
              Don’t only list {first.name} under Skills. Name it in a bullet that says what you
              built or improved with it, and add a number where you can.
            </li>
            {second ? (
              <li>
                Use the job’s own words. If the posting says {second.name}, write {second.name}, not
                a synonym the recruiter won’t search for.
              </li>
            ) : null}
            <li>
              Only add a keyword you can talk about in an interview. A stuffed list is easy to spot.
            </li>
            <li>
              Before each application, check the resume against that one job: the{' '}
              <Link href="/" className="text-foreground underline underline-offset-4">
                free job match check
              </Link>{' '}
              shows which of its skills your resume proves and which are missing.
            </li>
          </ul>
        </Section>
      ) : null}

      {cities.length ? (
        <Section title={`${role.name} jobs to apply for`}>
          <LinkGrid
            links={[
              {
                href: skillsPath(slug),
                label: `All ${role.name} skills in demand`,
                meta: `Counted from ${role.jobs} jobs`,
              },
              ...cities.map((pair) => ({
                href: cityRolePath(pair.city, slug),
                label: `${role.name} jobs in ${cityNames.get(pair.city) ?? pair.city}`,
                meta: `${pair.jobs} jobs`,
              })),
            ]}
          />
        </Section>
      ) : null}

      {otherRoles.length ? (
        <Section title="ATS resume checker for other roles">
          <LinkGrid
            links={otherRoles.map((item) => ({
              href: atsRolePath(item.slug),
              label: `${item.name} resume ATS checker`,
              meta: `${item.jobs} jobs`,
            }))}
          />
        </Section>
      ) : null}

      <Section title={`Questions about ${role.name} resumes and ATS`}>
        <FaqList faqs={questions} />
      </Section>
    </PublicPage>
  );
}
