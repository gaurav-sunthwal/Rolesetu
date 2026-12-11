import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import { Display } from '@/components/brand/primitives';
import { FaqList } from '@/components/landing/faq';
import { GUTTER, PublicPage } from '@/components/landing/public-page';
import { faqData } from '@/components/landing/structured-data';
import { ATS_CHECKER_PATH, atsRolePath, type Faq, featurePath } from '@/content/marketing';
import { AnnotatedResume } from '@/features/ats-check/components/annotated-resume';
import { AtsForm } from '@/features/ats-check/components/ats-checker';
import { LinkGrid } from '@/features/job-market/components';
import { getJobMarket, MIN_JOBS } from '@/features/job-market/data';
import { absoluteUrl, SITE } from '@/lib/site';

const TITLE = 'Free ATS score checker: check your resume’s ATS score in seconds';
const DESCRIPTION =
  'Check your resume’s ATS score free: a score out of 100 from 14 checks, the exact lines to fix and the skills an ATS will find. A free ATS resume checker, no sign-in, nothing stored.';

// What the checker looks at, with the points each group is worth (backend ats_check.service).
const CHECKS = [
  [
    'Impact',
    35,
    'Bullets that open with an action, carry a number, vary their verbs and describe results, not duties.',
  ],
  [
    'Brevity',
    20,
    'Bullets under 25 words, 2 to 6 per role, and 400 to 800 words in all, about one page.',
  ],
  ['Style', 15, 'No clichés like “team player”, no “I” or “my”, no filler like “various”.'],
  [
    'ATS essentials',
    20,
    'Email, phone and LinkedIn as plain text, standard section headings, and dates on every role.',
  ],
  ['Skills', 10, 'Skills an ATS can find, named inside your bullets, not only in a skills list.'],
] as const;

const SCORE_BANDS = [
  ['80–100', 'Ready to send', 'Reads cleanly and most bullets show measured results.'],
  ['60–79', 'A few fixes away', 'It will be read, but weak or unmeasured lines hold it back.'],
  ['0–59', 'Needs work', 'Fix the failed checks before you apply anywhere.'],
] as const;

const FRIENDLY = [
  [
    'One column, no tables or text boxes',
    'Columns and tables can be read out of order, mixing your roles with your dates. Keep the main content in one column.',
  ],
  [
    'Contact details in the body',
    'Many systems skip page headers and footers. Put your email, phone and LinkedIn at the top of the page itself.',
  ],
  [
    'Standard section headings',
    'Experience, Education, Skills and Projects. A creative heading like “My journey” may not be recognised as your work history.',
  ],
  [
    'A text PDF, not a scan',
    'Export from Word or Google Docs. A scanned page or a photo has no text for the system to read.',
  ],
  [
    'Dates in one format',
    'Write every date the same way, like “Jun 2023 – Present”, so your years of experience can be counted.',
  ],
  [
    'Skills inside your bullets',
    'Recruiters search for tools by name. A skill named in a bullet about real work counts for more than one in a list.',
  ],
] as const;

const FAQS: Faq[] = [
  {
    question: 'What is an ATS resume checker or ATS score checker?',
    answer:
      'An applicant tracking system (ATS) is the software companies use to collect, read and search applications. This checker reads your resume the way an ATS does and scores how well it will be parsed and found, with the exact lines to fix.',
  },
  {
    question: 'How is my ATS score calculated?',
    answer:
      'Your resume goes through 14 checks in five groups worth 100 points: impact (35), brevity (20), style (15), ATS essentials (20) and skills (10). Most points are earned line by line, so a resume only scores high when most of its bullets are strong. A resume with few bullets can earn only part of the line-by-line points. Every point lost names the line that cost it.',
  },
  {
    question: 'What is a good ATS score?',
    answer:
      '80 or more is ready to send. Between 60 and 79 a few fixes will help recruiters find and rank it. Under 60, fix the failed checks before you apply. The scoring is strict on purpose, so reaching 80 takes strong bullets throughout.',
  },
  {
    question: 'Why is my score different from other ATS checkers?',
    answer:
      'Every checker weighs things differently, and there is no single official ATS score. This one is strict on purpose: most points are earned bullet by bullet, so a resume with the right headings but weak, unmeasured bullets scores low. It also shows the points behind every check, so you can see exactly why you got your number.',
  },
  {
    question: 'Can an ATS read a PDF resume?',
    answer:
      'Yes, if the PDF holds real text. A PDF exported from Word or Google Docs reads fine. A scan or a photo of a resume has no text in it, so an ATS sees almost nothing. If this checker finds too little text in your PDF, an ATS will too.',
  },
  {
    question: 'How do I improve my ATS score?',
    answer:
      'Start with the checks worth the most points: open each bullet with an action verb, add a number to every bullet that can carry one, and rewrite "Responsible for" lines as what you achieved. The Rolesetu resume editor can make the wording fixes for you in your own PDF, and asks you for the numbers instead of inventing them.',
  },
  {
    question: 'Does this check my resume against a job description?',
    answer:
      'No, this checker scores your resume on its own, so you can run it before you have a job in mind. To see how well your resume matches a specific job, with the keywords it is missing, use the Rolesetu job match score: it is free with an account.',
  },
  {
    question: 'Is it free?',
    answer:
      'Yes, with no sign-in: 5 checks a day, and 5 a day with a free account. Pro (₹199 for 30 days) gives 50 a day. A free Rolesetu account adds a match score for every job you open, a resume tailored to each one, and fresh jobs matched to your resume daily.',
  },
];

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: ATS_CHECKER_PATH },
  openGraph: { type: 'website', url: ATS_CHECKER_PATH, title: TITLE, description: DESCRIPTION },
};

export default function Page() {
  return (
    <PublicPage
      trail={[
        { name: 'Home', path: '/' },
        { name: 'ATS score checker', path: ATS_CHECKER_PATH },
      ]}
      data={[
        {
          '@type': 'WebApplication',
          '@id': absoluteUrl(ATS_CHECKER_PATH),
          url: absoluteUrl(ATS_CHECKER_PATH),
          name: TITLE,
          description: DESCRIPTION,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
          isPartOf: { '@id': `${SITE.url}/#website` },
        },
        faqData(FAQS),
      ]}
    >
      <section className={`${GUTTER} pt-8 pb-16`}>
        <Display as="h1" className="max-w-3xl sm:text-6xl">
          Free ATS score checker for your resume
        </Display>
        <p className="text-muted-foreground mt-6 max-w-2xl text-lg text-pretty">
          Check your resume’s ATS score the way an applicant tracking system reads it: a score out
          of 100, every check it passed, and the exact lines to fix to make it ATS friendly.
        </p>
        <div className="mt-12 grid items-center gap-16 lg:grid-cols-2 lg:gap-12">
          <AtsForm />
          <div className="px-2 sm:px-24 lg:px-16">
            <AnnotatedResume notesRight />
          </div>
        </div>
      </section>

      <section
        className={`${GUTTER} border-t border-dashed py-16`}
        aria-labelledby="ats-score-title"
      >
        <h2 id="ats-score-title" className="text-2xl font-medium tracking-tight">
          What is an ATS score?
        </h2>
        <div className="text-muted-foreground mt-3 max-w-2xl space-y-4 text-pretty">
          <p>
            An ATS score estimates how well an applicant tracking system will read your resume, and
            how strong it looks to the recruiter who searches it. Workday, Greenhouse, Lever and
            other systems don’t publish one number; checkers like this one score the things those
            systems and recruiters depend on: clean sections, contact details, dates, skills by
            name, and bullets that show results.
          </p>
          <p>
            This ATS score checker works from your resume alone, so you can use it before you have a
            job in mind. Every point is tied to a check, and every lost point names the line that
            cost it.
          </p>
        </div>
        <dl className="mt-8 grid max-w-3xl gap-4 sm:grid-cols-3">
          {SCORE_BANDS.map(([range, label, meaning]) => (
            <div key={range} className="rounded-2xl border p-5">
              <dt className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{label}</span>
                <span className="text-muted-foreground font-mono text-sm tabular-nums">
                  {range}
                </span>
              </dt>
              <dd className="text-muted-foreground mt-2 text-sm text-pretty">{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        className={`${GUTTER} border-t border-dashed py-16`}
        aria-labelledby="ats-checks-title"
      >
        <h2 id="ats-checks-title" className="text-2xl font-medium tracking-tight">
          What the ATS checker looks at
        </h2>
        <p className="text-muted-foreground mt-3 max-w-2xl text-pretty">
          Fourteen checks in five groups. The score is their sum, so every point is explained.
        </p>
        <ol className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {CHECKS.map(([name, points, why]) => (
            <li key={name} className="flex gap-4">
              <span className="text-muted-foreground w-8 shrink-0 font-mono text-sm tabular-nums">
                {points}
              </span>
              <div>
                <h3 className="font-medium">{name}</h3>
                <p className="text-muted-foreground mt-1 text-sm text-pretty">{why}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section
        className={`${GUTTER} border-t border-dashed py-16`}
        aria-labelledby="ats-friendly-title"
      >
        <h2 id="ats-friendly-title" className="text-2xl font-medium tracking-tight">
          How to make your resume ATS friendly
        </h2>
        <p className="text-muted-foreground mt-3 max-w-2xl text-pretty">
          An applicant tracking system reads your resume as plain text, then sorts it into fields a
          recruiter searches. These keep that text clean.
        </p>
        <ol className="mt-8 grid max-w-4xl gap-x-10 gap-y-6 sm:grid-cols-2">
          {FRIENDLY.map(([title, body], index) => (
            <li key={title} className="flex gap-4">
              <span className="text-muted-foreground w-8 shrink-0 font-mono text-sm tabular-nums">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div>
                <h3 className="font-medium">{title}</h3>
                <p className="text-muted-foreground mt-1 text-sm text-pretty">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="text-muted-foreground mt-10 max-w-2xl text-sm text-pretty">
          Fixing it by hand takes a while. The{' '}
          <Link
            href={featurePath('resume-editor')}
            className="text-foreground underline underline-offset-4"
          >
            Rolesetu resume editor
          </Link>{' '}
          rewrites weak lines in your own PDF, and the{' '}
          <Link
            href={featurePath('resume-keyword-match')}
            className="text-foreground underline underline-offset-4"
          >
            resume keyword match
          </Link>{' '}
          shows which words a specific job is looking for.
        </p>
      </section>

      <Suspense>
        <RoleCheckers />
      </Suspense>

      <section
        className={`${GUTTER} border-t border-dashed pt-16 pb-20 sm:pb-24`}
        aria-labelledby="ats-faq-title"
      >
        <h2 id="ats-faq-title" className="mb-6 text-2xl font-medium tracking-tight">
          Questions about ATS resume scores
        </h2>
        <FaqList faqs={FAQS} />
      </section>
    </PublicPage>
  );
}

/** Links to the role checkers: long-tail searches a new domain can rank for. */
async function RoleCheckers() {
  const roles = (await getJobMarket())?.roles.filter((role) => role.jobs >= MIN_JOBS) ?? [];
  if (!roles.length) return null;
  return (
    <section className={`${GUTTER} border-t border-dashed py-16`} aria-labelledby="ats-roles-title">
      <h2 id="ats-roles-title" className="text-2xl font-medium tracking-tight">
        ATS resume checker by role
      </h2>
      <p className="text-muted-foreground mt-3 mb-8 max-w-2xl text-pretty">
        The same check, with the keywords real jobs in your role ask for.
      </p>
      <LinkGrid
        links={roles.map((role) => ({
          href: atsRolePath(role.slug),
          label: `${role.name} resume ATS checker`,
          meta: `Keywords from ${role.jobs} jobs`,
        }))}
      />
    </section>
  );
}
