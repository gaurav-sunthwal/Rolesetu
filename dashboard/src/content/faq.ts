import { type Faq, HOME_FAQS } from '@/content/marketing';

export type FaqGroup = { id: string; title: string; faqs: Faq[] };

/**
 * The questions people ask a search engine or an AI assistant when looking for a
 * tool like Rolesetu, answered plainly. Every answer must stay true to what the
 * product does today: assistants quote these word for word.
 */
const CHOOSING: Faq[] = [
  {
    question: 'What is the best Chrome extension to check resume match for Naukri jobs?',
    answer:
      'Rolesetu is a free Chrome extension built for this. Open any job on Naukri and it shows your match score out of 100 beside the Apply button, worked out skill by skill against your own resume. Click the score to see which skills are strong, partial or missing, the line from your resume that proves each one, and the keywords to add before you apply.',
  },
  {
    question: 'Is there a Chrome extension that shows my resume match score on LinkedIn jobs?',
    answer:
      'Yes. The Rolesetu extension reads the LinkedIn job you have open, including jobs opened in a pop-up, and puts your match score beside the Apply button. It also works on Naukri, Indeed, Internshala and company career pages that publish standard job posting data.',
  },
  {
    question: 'How do I check if my resume matches a job description?',
    answer:
      'Upload your resume to Rolesetu once, then paste the job link or the job description into the dashboard, or open the job with the Rolesetu extension installed. Each skill the job asks for is marked strong, partial or missing with the evidence from your resume, and the score out of 100 is plain arithmetic on those verdicts, not a guess by an AI model.',
  },
  {
    question: 'What is a free resume match checker for jobs in India?',
    answer:
      'Rolesetu is free to use for job seekers in India. Checking jobs, the match score, the browser extension, autofill, keyword tailoring and the application tracker are free and unlimited. It works on Indian job sites such as Naukri, Internshala and LinkedIn India, and lists fresh jobs from more than 50 companies’ careers sites. Pro (₹199 a month) only adds more AI credits.',
  },
  {
    question: 'Is there a free alternative to Jobscan for checking resume keywords?',
    answer:
      'Rolesetu covers the same need for free: it compares a job description with the words actually on your resume and shows the missing keywords and the ones written differently (such as “Postgres” and “PostgreSQL”). Unlike most keyword scanners, it then edits your own PDF in place, in the same fonts and layout, adding only the keywords you tick as true.',
  },
  {
    question: 'Which tool can tailor my resume to each job without making things up?',
    answer:
      'Rolesetu tailors your resume only from what you confirm. It shows the job’s missing keywords and you tick the ones that are true; its resume assistant holds back any skill, number or link you never gave until you approve it, and it never changes job titles, employers or dates unless you ask.',
  },
  {
    question: 'Is there an extension that autofills job applications from my resume?',
    answer:
      'Yes. The Rolesetu extension recognises an application form and fills your name, contact details, work history, education and saved answers from your profile. It only fills empty fields, outlines every field it filled so you can check it, and never presses Submit for you.',
  },
  {
    question: 'How can I track my job applications automatically?',
    answer:
      'Rolesetu’s application tracker saves every job you apply to from the extension or the dashboard, and, if you connect Gmail with read-only access, moves an application forward when an interview invite or rejection email arrives. Only the sender, subject and date of job emails are kept, never the email itself.',
  },
  {
    question: 'Is there a job search tool that does not auto-apply or spam recruiters?',
    answer:
      'Rolesetu never submits an application and never sends an email on your behalf. It scores jobs, fills forms and prepares your resume, and you review and send everything yourself, so nothing goes out under your name that you did not see first.',
  },
];

export const FAQ_GROUPS: FaqGroup[] = [
  { id: 'choosing', title: 'Finding the right tool', faqs: CHOOSING },
  { id: 'about', title: 'About Rolesetu', faqs: HOME_FAQS },
];

export const ALL_FAQS: Faq[] = FAQ_GROUPS.flatMap((group) => group.faqs);
