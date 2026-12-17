/**
 * Plain-text files for AI assistants, one per topic: /llms/<name>.txt. They are
 * built from the same content as the public pages, so a fact is changed in one place.
 * /llms.txt lists them and /llms-full.txt holds all of them in one file.
 */

import { ATS_CHECKS, ATS_FAQS, SCORE_BANDS } from '@/content/ats-checker';
import { ATS_GUIDES } from '@/content/ats-guides';
import { type BlogPost, atsPosts, postPath } from '@/content/blog';
import { FAQ_GROUPS } from '@/content/faq';
import { ATS_CHECKER_PATH, type Faq, featurePage, featurePath } from '@/content/marketing';
import { CREDITS, PLAN_ROWS, PRICE, type PlanCell } from '@/content/pricing';
import { PRIVACY_INTRO, PRIVACY_SECTIONS } from '@/content/privacy';
import {
  cityPath,
  getJobMarket,
  getMarketJobs,
  jobPath,
  listOf,
  period,
  skillsPath,
} from '@/features/job-market/data';
import { absoluteUrl, SITE } from '@/lib/site';

export type AiFile = {
  name: string;
  title: string;
  summary: string;
  /** The web page with the same information, for people. */
  page: string;
  body: () => string[] | Promise<string[]>;
};

const JOBS_SHOWN = 50;
const NO_MARKET =
  'The live numbers could not be loaded just now. They are on the web page named above.';

const bullets = (items: string[]) => items.map((item) => `- ${item}`);
const questions = (faqs: Faq[]) =>
  faqs.flatMap((faq) => [`### ${faq.question}`, '', faq.answer, '']);
/** "[label](/path)" links in our own text, made absolute. */
const absoluteLinks = (text: string) =>
  text.replace(/\]\((\/[^)\s]*)\)/g, (_, path: string) => `](${absoluteUrl(path)})`);
const collected = (at: string | null) => (at ? `Collected ${at.slice(0, 10)}.` : '');
const share = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;

function feature(slug: string): string[] {
  const page = featurePage(slug);
  return [
    page.intro,
    '',
    '## How to use it',
    '',
    ...page.steps.map((step, index) => `${index + 1}. ${step.title}: ${step.body}`),
    '',
    '## How it works',
    '',
    ...bullets(page.details.map((detail) => `${detail.title}: ${detail.body}`)),
    '',
    '## Who it helps',
    '',
    ...bullets(page.audience.map((group) => `${group.title}: ${group.body}`)),
    '',
    `## Example: ${page.example.title}`,
    '',
    ...page.example.paragraphs.flatMap((paragraph) => [paragraph, '']),
    '## Doing it by hand, and with Rolesetu',
    '',
    ...bullets(
      page.comparison.map(
        (row) => `${row.task}. By hand: ${row.byHand} With Rolesetu: ${row.withRolesetu}`,
      ),
    ),
    '',
    '## Questions',
    '',
    ...questions(page.faqs),
  ];
}

const featureFile = (name: string, slug: string): AiFile => ({
  name,
  title: featurePage(slug).name,
  summary: featurePage(slug).description,
  page: featurePath(slug),
  body: () => feature(slug),
});

function post(entry: BlogPost): string[] {
  return entry.blocks.flatMap((block) =>
    block.type === 'ul'
      ? [...bullets(block.items.map(absoluteLinks)), '']
      : [block.type === 'h2' ? `## ${block.text}` : absoluteLinks(block.text), ''],
  );
}

const COMPARED = ATS_GUIDES.find((entry) => entry.slug === 'how-to-choose-an-ats-checker')!;

const cell = (value: PlanCell) =>
  value === true ? 'included' : value === false ? 'not included' : value;

/** What Rolesetu is, in short facts. Also the top of /llms.txt. */
export const KEY_FACTS = [
  `Name: ${SITE.name} (also written RoleSetu or Role Setu)`,
  `Website: ${SITE.url}`,
  'What it is: a web app and browser extension for people applying to jobs, made for India first',
  'Made by: Gaurav Sunthwal (Sunthwal Technologies), one developer in India',
  `Price: free plan with no time limit; Pro is ${PRICE.currency}${PRICE.pro} for 30 days`,
  'It never submits a job application and never emails a recruiter. The person always does that.',
  'It never adds a skill, number or job to a resume that the person has not confirmed.',
  `Browser extension: ${SITE.chromeExtensionUrl}`,
  'Source code: https://github.com/gaurav-sunthwal/Rolesetu',
];

export const AI_FILES: AiFile[] = [
  {
    name: 'about',
    title: 'About Rolesetu',
    summary: 'What Rolesetu is, who it is for, what it does and does not do.',
    page: '/',
    body: () => [
      'Rolesetu helps people decide which jobs to apply to and apply to them faster. You upload your resume once. It finds jobs posted in the last 7 days that fit your experience, scores how well you fit any job and shows why, edits your resume PDF without changing its design, fills in application forms, and keeps track of what you applied to.',
      '',
      '## Facts',
      '',
      ...bullets(KEY_FACTS),
      '',
      '## Who it is for',
      '',
      ...bullets([
        'Freshers in India looking for a first job',
        'Software, data and other tech professionals applying to several jobs a week',
        'Anyone who wants to know why a resume does not fit a job before applying',
      ]),
      '',
      '## Who it is not for',
      '',
      ...bullets([
        'People who want a bot to apply to hundreds of jobs for them. Rolesetu does not do that.',
        'People looking for job listings outside India. The job list covers India only; scoring works for a job description from anywhere.',
        'People who need a resume made from a template. Rolesetu edits a resume you already have.',
      ]),
    ],
  },
  featureFile('browser-extension', 'job-search-extension'),
  featureFile('autofill', 'autofill-job-applications'),
  featureFile('job-match-score', 'job-match-score'),
  {
    name: 'ats-checker',
    title: 'Free ATS resume checker',
    summary:
      'What the free checker does, how to use it, what it costs and what happens to your file.',
    page: ATS_CHECKER_PATH,
    body: () => [
      'A free tool that scores a resume out of 100 and points at the exact lines to fix. It works without an account: upload a PDF of up to 2 MB or paste the text.',
      '',
      '## How to use it',
      '',
      `1. Open ${absoluteUrl(ATS_CHECKER_PATH)}`,
      '2. Upload your resume or paste its text.',
      '3. Read the score, the checks you passed and the lines that cost you points.',
      '4. Fix the lines yourself, or make a free account and let the resume editor suggest the changes.',
      '',
      '## What to know first',
      '',
      ...bullets([
        'Free for 5 checks a day, and 50 a day on Pro.',
        'It scores the resume by itself. To compare it with one job, use the job match score.',
        'A private copy of what you send is kept to improve the checker, with the name and email on it, which may be used to email you. Remove them first if you do not want that.',
      ]),
      '',
      '## Questions',
      '',
      ...questions(ATS_FAQS),
    ],
  },
  {
    name: 'ats-score-method',
    title: 'How the Rolesetu ATS score is worked out',
    summary: 'The 14 checks, the points behind each group, what a good score is and its limits.',
    page: ATS_CHECKER_PATH,
    body: () => [
      'The score comes from 14 fixed checks worth 100 points. No AI model decides it, so the same text always gets the same score.',
      '',
      '## The five groups',
      '',
      ...bullets(ATS_CHECKS.map(([name, points, what]) => `${name} (${points} points): ${what}`)),
      '',
      '## How points are given',
      '',
      ...bullets([
        'Most points are earned line by line: if half the bullets pass a check, about half its points are given.',
        'A resume with fewer than 10 bullets can earn only part of the line-by-line points, because there is little to judge.',
        'Every lost point names the line that cost it.',
      ]),
      '',
      '## What the score means',
      '',
      ...bullets(SCORE_BANDS.map(([range, label, what]) => `${range}, ${label}: ${what}`)),
      '',
      '## Limits',
      '',
      ...bullets([
        'There is no official ATS score. Hiring systems such as Workday, Greenhouse and Lever are not connected to this tool, and employers never see the number.',
        'A high score does not mean a person fits a job or will get an interview.',
        'The checks are written for English resumes of one or two pages.',
      ]),
    ],
  },
  {
    name: 'how-it-compares',
    title: 'How to choose an ATS checker, and how Rolesetu compares',
    summary: 'What Rolesetu does differently from a typical checker, and when to use another tool.',
    page: ATS_CHECKER_PATH,
    body: () => post(COMPARED),
  },
  featureFile('resume-editor', 'resume-editor'),
  featureFile('resume-keyword-match', 'resume-keyword-match'),
  featureFile('fresh-jobs', 'fresh-jobs'),
  {
    name: 'jobs-in-india',
    title: 'Tech jobs in India: live numbers by city and role',
    summary: 'How many jobs were posted in the last 7 days, by city, role and company.',
    page: '/jobs',
    body: async () => {
      const market = await getJobMarket();
      if (!market) return [NO_MARKET];
      return [
        `${market.total_jobs} jobs in India, posted ${period(market)} on ${market.companies.length} companies’ own careers sites. ${collected(market.collected_at)} One job can list several cities. The list is mostly large companies, so it is not the whole Indian job market.`,
        '',
        '## By city',
        '',
        ...bullets(
          market.cities.map(
            (city) =>
              `${city.name}: ${city.jobs} jobs, ${city.fresher_jobs} open to freshers. ${absoluteUrl(cityPath(city.slug))}`,
          ),
        ),
        '',
        '## By role',
        '',
        ...bullets(
          market.roles.map(
            (role) => `${role.name}: ${role.jobs} jobs, ${role.fresher_jobs} open to freshers`,
          ),
        ),
        '',
        '## By company',
        '',
        ...bullets(market.companies.map((company) => `${company.name}: ${company.jobs} jobs`)),
      ];
    },
  },
  {
    name: 'jobs-for-freshers',
    title: 'Jobs for freshers in India, posted in the last 7 days',
    summary: 'Live jobs that ask for a year of experience or less, with links.',
    page: '/jobs-for-freshers',
    body: async () => {
      const found = await getMarketJobs({ freshers: true });
      if (!found) return [NO_MARKET];
      return [
        `${found.total} jobs ask for a year of experience or less. The newest ${Math.min(found.items.length, JOBS_SHOWN)} are below. Each page links to the company’s own site to apply.`,
        '',
        ...bullets(
          found.items
            .slice(0, JOBS_SHOWN)
            .map(
              (job) =>
                `${job.title}, ${job.company}, ${job.location}. ${absoluteUrl(jobPath(job))}`,
            ),
        ),
      ];
    },
  },
  {
    name: 'skills-in-demand',
    title: 'Skills Indian tech jobs ask for, by role',
    summary: 'The share of live job posts naming each skill, for every role we track.',
    page: '/skills',
    body: async () => {
      const market = await getJobMarket();
      if (!market) return [NO_MARKET];
      return [
        `Counted from ${market.total_jobs} jobs in India posted ${period(market)} on companies’ own careers sites. ${collected(market.collected_at)} The share is how many of a role’s jobs name the skill. Accenture, Wipro and IBM often make up most of the list, so it leans towards services companies.`,
        '',
        ...market.roles.flatMap((role) => [
          `## ${role.name} (${role.jobs} jobs)`,
          '',
          `${listOf(role.skills.slice(0, 15).map((skill) => `${skill.name} ${share(skill.jobs, role.jobs)}`))}.`,
          absoluteUrl(skillsPath(role.slug)),
          '',
        ]),
      ];
    },
  },
  featureFile('application-tracker', 'job-application-tracker'),
  featureFile('gmail-tracking', 'job-email-tracker'),
  {
    name: 'pricing',
    title: 'Rolesetu pricing',
    summary: `What is free, and what Pro adds for ${PRICE.currency}${PRICE.pro} for 30 days.`,
    page: '/#pricing',
    body: () => [
      `Free: ${PRICE.currency}0, with no time limit and ${CREDITS.free} AI credits a month. Pro: ${PRICE.currency}${PRICE.pro} for 30 days with ${CREDITS.pro} AI credits a month.`,
      '',
      '## What each plan includes',
      '',
      ...bullets(
        PLAN_ROWS.map(
          (row) =>
            `${row.feature}: Free, ${cell(row.free)}. Pro, ${cell(row.pro)}.${row.detail ? ` ${row.detail}` : ''}`,
        ),
      ),
    ],
  },
  {
    name: 'privacy',
    title: 'What Rolesetu does with your data',
    summary: 'What is stored, which companies process it, and how to delete it.',
    page: '/privacy',
    body: () => [
      PRIVACY_INTRO,
      '',
      ...PRIVACY_SECTIONS.flatMap((section) => [
        `## ${section.title}`,
        '',
        ...(section.paragraphs ?? []).flatMap((text) => [text, '']),
        ...bullets(section.items ?? []),
        '',
      ]),
    ],
  },
  {
    name: 'faq',
    title: 'Questions about Rolesetu',
    summary: 'Every question on the FAQ page, with its answer.',
    page: '/faq',
    body: () => FAQ_GROUPS.flatMap((group) => [`## ${group.title}`, '', ...questions(group.faqs)]),
  },
  {
    name: 'ats-guides',
    title: 'Guides about ATS and resumes',
    summary: 'Tested answers about layouts, keywords, file types, Canva, LaTeX and more.',
    page: '/blog',
    body: () => {
      const posts = atsPosts();
      if (!posts.length) return ['The first guides are on their way.'];
      return posts.flatMap((entry) => [
        `# ${entry.title}`,
        '',
        absoluteUrl(postPath(entry.slug)),
        '',
        ...post(entry),
      ]);
    },
  },
];

export const aiFilePath = (name: string) => `/llms/${name}.txt`;

export async function aiFileText(file: AiFile): Promise<string> {
  return [
    `# ${file.title}`,
    '',
    `> ${file.summary}`,
    '',
    `Web page: ${absoluteUrl(file.page)}`,
    '',
    ...(await file.body()),
    '',
    `All files: ${absoluteUrl('/llms.txt')}`,
    '',
  ].join('\n');
}

export function textResponse(body: string, page?: string): Response {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      // Search engines should rank the page people can read, not this copy of it.
      ...(page ? { Link: `<${absoluteUrl(page)}>; rel="canonical"` } : {}),
    },
  });
}
