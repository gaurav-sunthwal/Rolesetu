/**
 * Blog posts, kept as data like the rest of the public words, so the page, its
 * structured data and the RSS feed say the same thing. A post with
 * `draft: true` is never listed, fed or put in the sitemap, and only a local
 * dev server opens its page, so it can be reviewed before it is published.
 */

import { ATS_GUIDES } from '@/content/ats-guides';
import { ATS_CHECKER_PATH } from '@/content/marketing';

/** Text may link to a page on this site with "[label](/path)". */
export type BlogBlock =
  { type: 'p'; text: string } | { type: 'h2'; text: string } | { type: 'ul'; items: string[] };

export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  /** YYYY-MM-DD */
  published: string;
  updated: string;
  draft: boolean;
  blocks: BlogBlock[];
};

export const AUTHOR = { name: 'Gaurav Sunthwal', url: 'https://github.com/gaurav-sunthwal' };

export const BLOG_PATH = '/blog';

// Drafts in progress live in docs/blog-drafts until they are written up here.
const DAY = '2026-12-08';

const POSTS: BlogPost[] = [
  ...ATS_GUIDES,
  {
    slug: 'how-to-get-past-ats-resume-screening',
    title: 'How to get your resume past ATS screening (without tricks)',
    description:
      'What an applicant tracking system really does with your resume, and the plain fixes that make it readable and easy to find for Indian tech jobs.',
    published: '2026-12-17',
    updated: '2026-12-17',
    draft: false,
    blocks: [
      {
        type: 'p',
        text: 'When you apply on a company’s careers site, your resume goes into an applicant tracking system (ATS) such as Workday, Greenhouse or Lever. It is not a robot that reads your resume and throws it away. It turns your file into fields (name, education, jobs, skills), stores it next to everyone else’s, and lets a recruiter search and filter the pile.',
      },
      {
        type: 'p',
        text: 'So “getting past the ATS” means two things: the system has to read your resume correctly, and a recruiter searching for the job’s skills has to find you.',
      },
      { type: 'h2', text: '1. Make your resume easy to read for software' },
      {
        type: 'ul',
        items: [
          'Use one column. Two-column templates often get read across both columns, mixing your skills into your education.',
          'Use plain section headings: Education, Experience, Projects, Skills. Clever names like “My journey” are not recognised.',
          'Keep text as text. Skills drawn as icons, logos or bars, and anything inside an image, cannot be read.',
          'Put your email and phone in the body, not in the page header or footer, which some systems skip.',
          'Save the PDF from Word or Google Docs. A scanned or photographed resume is a picture, not text.',
          'Write dates one way throughout, such as “Jun 2024 – Present”.',
        ],
      },
      { type: 'h2', text: '2. Use the words the job uses' },
      {
        type: 'p',
        text: 'Recruiters search for the skills in their job post. If the post says “REST APIs” and “PostgreSQL” and your resume only says “backend” and “SQL”, you may not come up. Read the job, note the exact names of the tools and skills it asks for, and use those names wherever they are true for you.',
      },
      {
        type: 'p',
        text: 'Skills count for more inside a bullet that shows them in use (“Built a REST API in Node.js with PostgreSQL for 2,000 users”) than in a list on their own. Keep a skills section too, so a quick scan finds them.',
      },
      { type: 'h2', text: '3. Answer the screening questions honestly' },
      {
        type: 'p',
        text: 'Many forms ask about your location, notice period, expected salary or years of experience before anyone reads your resume. These answers filter applications more often than the resume does. Answer them truthfully; a mismatch found later costs you the offer.',
      },
      { type: 'h2', text: 'What not to do' },
      {
        type: 'ul',
        items: [
          'Don’t paste the job description in white text. Recruiters see the extracted text, and it looks like what it is.',
          'Don’t list skills you can’t talk about in an interview. Being found is pointless if the first technical question ends it.',
          'Don’t send the same resume to every job. Ten minutes of tailoring beats fifty identical applications.',
        ],
      },
      { type: 'h2', text: 'Check your resume against a real job' },
      {
        type: 'p',
        text:
          'The [free ATS resume checker](' +
          ATS_CHECKER_PATH +
          ') shows how your resume reads and which lines to fix. To compare it with one job, use the [match score](/features/job-match-score), which marks each skill the job asks for as strong, partial or missing. Then find jobs straight from company careers sites on the [Rolesetu jobs page](/jobs).',
      },
    ],
  },
  {
    slug: 'resume-for-freshers-with-no-experience',
    title: 'How to write a fresher resume when you have no work experience',
    description:
      'A one-page resume plan for Indian freshers: what to put first, how to turn projects into experience, and what to leave out.',
    published: '2026-12-17',
    updated: '2026-12-17',
    draft: false,
    blocks: [
      {
        type: 'p',
        text: 'Every fresher has the same worry: the form asks for experience and you have none. You have more than you think. Projects, internships, training, hackathons and the work you did in college are all evidence of skill. A fresher resume’s job is to show that evidence clearly on one page.',
      },
      { type: 'h2', text: 'The order that works' },
      {
        type: 'ul',
        items: [
          'Name, phone, email, city, and links to GitHub, LinkedIn or a portfolio (check that each one opens).',
          'Education: degree, college, year and CGPA or percentage if it helps you.',
          'Skills: grouped, such as Languages, Frameworks, Databases, Tools.',
          'Projects: two to four, your strongest first.',
          'Internships or training, if any.',
          'Achievements: contests, hackathons, certifications that took real work.',
        ],
      },
      { type: 'h2', text: 'Write projects like work experience' },
      {
        type: 'p',
        text: 'For each project, say what it does, what you built with, which part was yours, and what came of it. “Built a college events app” says little. “Built an events app in React and Firebase used by 400 students to register for fests; wrote the sign-up and payment flow” says what you can do.',
      },
      {
        type: 'p',
        text: 'Use a number only if it is real. Users, response time, marks, rank, lines of data processed: any honest number makes a bullet stronger, and an invented one falls apart in the interview.',
      },
      { type: 'h2', text: 'Leave these out' },
      {
        type: 'ul',
        items: [
          'Date of birth, father’s name, marital status and a photo. Companies don’t need them to judge your skills.',
          'A “Declaration” line at the bottom.',
          'A generic objective (“To work in a challenging environment…”). If you want a top line, make it specific: “Final-year CSE student building web apps in React and Node.js.”',
          'Skills you have only watched a video about.',
        ],
      },
      { type: 'h2', text: 'Match it to each job' },
      {
        type: 'p',
        text:
          'Read the job you are applying for and move the projects that use its skills to the top. Then run your resume and the job through the [free ATS resume checker](' +
          ATS_CHECKER_PATH +
          ') to see which skills it asks for that your resume does not yet show.',
      },
      {
        type: 'p',
        text: 'Looking for roles that take freshers? See fresher jobs in [Bengaluru](/jobs/bengaluru/freshers), [Hyderabad](/jobs/hyderabad/freshers) and [Pune](/jobs/pune/freshers), straight from company careers sites.',
      },
    ],
  },
  {
    slug: 'how-to-apply-on-company-career-sites',
    title: 'How to apply for jobs on company career sites, step by step',
    description:
      'Why applying on the company’s own careers site helps, and how to get through Workday and other application forms without mistakes.',
    published: DAY,
    updated: DAY,
    draft: true,
    blocks: [
      {
        type: 'p',
        text: 'Most large companies post every opening on their own careers site first. Applying there puts your application straight into the system the recruiter works in, on a posting that is current, rather than a copy on a job board that may have closed weeks ago.',
      },
      { type: 'h2', text: 'Before you apply' },
      {
        type: 'ul',
        items: [
          'Read the whole posting, not just the title. Note the experience it asks for, the location and the must-have skills.',
          'If it asks for “0–2 years”, a fresher can apply. If it asks for “5+ years”, a fresher application is unlikely to be read.',
          'Tailor your resume to the posting’s skills before you start the form; most forms read your resume to fill in the fields.',
        ],
      },
      { type: 'h2', text: 'Getting through the form' },
      {
        type: 'ul',
        items: [
          'Workday sites ask you to create an account per company. Use the same email everywhere and keep a note of your passwords.',
          'Upload a text PDF. Then check every field the site filled in from it: dates, college names and job titles are often split wrongly.',
          'Answer screening questions (notice period, location, expected salary) truthfully.',
          'Wait for the confirmation email before you close the tab, and keep it.',
        ],
      },
      { type: 'h2', text: 'After you apply' },
      {
        type: 'p',
        text: 'Keep a list of where you applied, when, and for which role, so you can follow up and avoid applying twice. Applying to many roles at the same company at once rarely helps: recruiters see all of them together.',
      },
      { type: 'h2', text: 'Find jobs on careers sites in one place' },
      {
        type: 'p',
        text:
          'Rolesetu reads company careers sites every morning and lists the new jobs by [city and role](/jobs), with each job linking back to the company’s own page to apply. You can also browse by company, for example [Accenture jobs in India](/companies/accenture). Before applying, check your resume against the posting with the [free ATS resume checker](' +
          ATS_CHECKER_PATH +
          ').',
      },
    ],
  },
  {
    slug: 'how-to-find-off-campus-jobs',
    title: 'How to find off-campus jobs as a fresher in India',
    description:
      'Where off-campus openings for freshers actually appear, what to search for, and how to avoid fake job offers.',
    published: DAY,
    updated: DAY,
    draft: true,
    blocks: [
      {
        type: 'p',
        text: 'If your college’s placements did not work out, or your college has few of them, off-campus hiring is how most freshers get their first job. The openings exist; they are just spread across many places and they fill quickly.',
      },
      { type: 'h2', text: 'Where off-campus jobs are posted' },
      {
        type: 'ul',
        items: [
          'Company careers sites: big IT services firms and product companies post fresher and graduate roles there, often before anywhere else.',
          'Referrals: a referral from an employee usually gets your resume read. Ask seniors and alumni for a specific role, with your resume attached.',
          'Hiring contests and hackathons that companies run to find graduates.',
          'Startups, which often hire freshers for real work without a formal programme.',
        ],
      },
      { type: 'h2', text: 'What to search for' },
      {
        type: 'p',
        text: 'Fresher roles rarely say “fresher” in the title. Search for “graduate”, “trainee”, “associate”, “entry level”, “intern”, “0–1 years” and “0–2 years”, and read the experience line in each posting.',
      },
      { type: 'h2', text: 'Make it a daily habit' },
      {
        type: 'p',
        text: 'Popular fresher openings get many applications in their first days. Checking every morning and applying early, with a resume tailored to the posting, does more than applying to everything once a week.',
      },
      { type: 'h2', text: 'Spot fake offers' },
      {
        type: 'ul',
        items: [
          'A real employer never asks you to pay for training, a laptop, “registration” or a background check.',
          'An offer without any interview is a warning sign.',
          'Check that emails come from the company’s own domain, not a free email address.',
        ],
      },
      { type: 'h2', text: 'Fresher jobs, refreshed daily' },
      {
        type: 'p',
        text:
          'Rolesetu lists jobs that are open to freshers or up to a year of experience, read from company careers sites every morning: [Bengaluru](/jobs/bengaluru/freshers), [Hyderabad](/jobs/hyderabad/freshers), [Pune](/jobs/pune/freshers), or [all cities](/jobs). Before you apply, check your resume against the job with the [free ATS resume checker](' +
          ATS_CHECKER_PATH +
          ').',
      },
    ],
  },
  {
    slug: 'how-to-tailor-your-resume-to-a-job-description',
    title: 'How to tailor your resume to a job description in 15 minutes',
    description:
      'A quick, honest method to match your resume to each job: find what the job really asks for, show your proof, and fill the gaps you can.',
    published: DAY,
    updated: DAY,
    draft: true,
    blocks: [
      {
        type: 'p',
        text: 'Sending one resume to every job is the most common reason good candidates hear nothing back. Tailoring does not mean rewriting your resume each time. It means making the evidence this job cares about the first thing a recruiter sees.',
      },
      { type: 'h2', text: 'Step 1: Find what the job really asks for (3 minutes)' },
      {
        type: 'p',
        text: 'Read the posting and write down its skills in two lists: must-haves (“required”, “you will need”) and nice-to-haves (“good to have”, “bonus”). Use the posting’s exact words, such as “React.js”, “REST APIs” or “Azure DevOps”.',
      },
      { type: 'h2', text: 'Step 2: Find your proof (5 minutes)' },
      {
        type: 'p',
        text: 'For each must-have, find the line in your resume that proves it: a project, an internship task, a course project. Mark each skill as proven, only listed in your skills section, or missing.',
      },
      { type: 'h2', text: 'Step 3: Move and reword (5 minutes)' },
      {
        type: 'ul',
        items: [
          'Put the projects that prove the must-haves first.',
          'Use the posting’s names for skills you really have: if you used PostgreSQL and the job says PostgreSQL, don’t write only “SQL”.',
          'Turn “listed only” skills into proof where you can, by adding the project bullet where you used them.',
          'Remove things that take space without helping this job.',
        ],
      },
      { type: 'h2', text: 'Step 4: Be honest about the gaps (2 minutes)' },
      {
        type: 'p',
        text: 'Never add a skill you don’t have. If a must-have is missing, either apply anyway with your strongest related proof, or spend a weekend building a small project with it, which is a real line for your next application.',
      },
      { type: 'h2', text: 'Let a tool do steps 1 and 2' },
      {
        type: 'p',
        text:
          'Start with the [free ATS score checker](' +
          ATS_CHECKER_PATH +
          '), no sign-in: it shows which skills your resume proves in its bullets and which it only lists. With a free Rolesetu account, the [match score](/features/job-match-score) compares your resume with any job you open and points at the exact line that proves each skill. Practise on real postings from [company careers sites](/jobs).',
      },
    ],
  },
  {
    slug: 'what-is-a-good-ats-score',
    title: 'What is a good ATS score? Why ATS checkers give different numbers',
    description:
      'How ATS resume checkers score a resume, what score to aim for, why two checkers disagree, and the fixes that raise your ATS score the most.',
    published: '2026-12-17',
    updated: '2026-12-17',
    draft: false,
    blocks: [
      {
        type: 'p',
        text: 'You upload your resume to two ATS checkers and get 82 from one and 54 from the other. Neither is broken. There is no official ATS score: Workday, Greenhouse and Lever don’t give your resume a number. An ATS score is a checker’s estimate of two things, how cleanly a tracking system will read your resume, and how strong it looks to the recruiter who searches it.',
      },
      { type: 'h2', text: 'What a good ATS score is' },
      {
        type: 'ul',
        items: [
          '80 or more: ready to send. Your resume reads cleanly and most bullets show measured results.',
          '60 to 79: a few fixes away. It will be read, but weak or unmeasured lines hold it back.',
          'Under 60: fix the failed checks before you apply anywhere.',
        ],
      },
      {
        type: 'p',
        text: 'Most established checkers draw the line for a strong resume around 80 to 85. A first draft rarely starts there, and that is fine: the score is a to-do list, not a verdict.',
      },
      { type: 'h2', text: 'Why checkers give different scores' },
      {
        type: 'p',
        text: 'Each checker weighs different things. A lenient one gives most of its points for having an email, a phone number and the usual section headings, which almost every resume has, so almost every resume scores 75 or more. A strict one earns most of its points line by line: does each bullet start with an action, carry a number, stay under 25 words, and describe a result rather than a duty. The same resume can land 30 points apart.',
      },
      {
        type: 'p',
        text: 'Some checkers also compare your resume with a job description, which is a different question: how well you match one job, not how well your resume reads. Know which one you are looking at.',
      },
      { type: 'h2', text: 'The fixes that raise an ATS score the most' },
      {
        type: 'ul',
        items: [
          'Put a number in every bullet that can carry one: users, requests a day, time saved, team size, percentage change.',
          'Open every bullet with what you did: “Built”, “Led”, “Reduced”, not “Responsible for” or “Worked on”.',
          'Keep bullets under 25 words and give each role 2 to 6 of them.',
          'Name your tools inside your bullets, not only in the skills list: “Built the billing API in FastAPI”.',
          'Cut “I”, “my”, clichés like “team player” and filler like “various” or “successfully”.',
          'Use plain headings (Experience, Projects, Education, Skills) and put your email, phone and LinkedIn in the page body.',
        ],
      },
      { type: 'h2', text: 'Check your own ATS score' },
      {
        type: 'p',
        text:
          'The [free ATS score checker](' +
          ATS_CHECKER_PATH +
          ') scores your resume out of 100 on 14 checks, shows the points behind each one, and underlines the exact lines that cost you. No sign-in. If you want the fixes made for you, the [Rolesetu resume editor](/features/resume-editor) rewrites the weak lines in your own PDF and asks you for the numbers instead of making them up.',
      },
    ],
  },
];

// Posts about ATS from before the guides had a file of their own.
const OLDER_ATS_POSTS = ['how-to-get-past-ats-resume-screening', 'what-is-a-good-ats-score'];

/** The ATS posts the checker page links to. A local dev server lists drafts too. */
export function atsPosts(): BlogPost[] {
  const slugs = new Set([...OLDER_ATS_POSTS, ...ATS_GUIDES.map((post) => post.slug)]);
  return POSTS.filter(
    (post) => slugs.has(post.slug) && (!post.draft || process.env.NODE_ENV === 'development'),
  );
}

export function publishedPosts(): BlogPost[] {
  return POSTS.filter((post) => !post.draft).sort((a, b) => b.published.localeCompare(a.published));
}

export function publishedPost(slug: string): BlogPost | undefined {
  return publishedPosts().find((post) => post.slug === slug);
}

/**
 * The post a /blog/<slug> page shows. Drafts too, but only on a local dev
 * server, so they can be read before they are published.
 */
export function postForPage(slug: string): BlogPost | undefined {
  return process.env.NODE_ENV === 'development'
    ? POSTS.find((post) => post.slug === slug)
    : publishedPost(slug);
}

export function postPath(slug: string): string {
  return `${BLOG_PATH}/${slug}`;
}
