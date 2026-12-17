/** How the ATS checker scores, shared by its page and the files for AI assistants. */

import type { Faq } from '@/content/marketing';

/** Group, points, what it looks at. The points match the API (modules/ats_check). */
export const ATS_CHECKS = [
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

export const SCORE_BANDS = [
  ['80–100', 'Ready to send', 'Reads cleanly and most bullets show measured results.'],
  ['60–79', 'A few fixes away', 'It will be read, but weak or unmeasured lines hold it back.'],
  ['0–59', 'Needs work', 'Fix the failed checks before you apply anywhere.'],
] as const;

export const ATS_FAQS: Faq[] = [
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
