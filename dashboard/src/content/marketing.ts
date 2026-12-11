/**
 * The words on the public pages. Kept as data so the page a visitor reads, the
 * structured data a search engine reads and the summary an AI assistant reads
 * (/llms.txt) always say the same thing.
 */

export type Faq = { question: string; answer: string };

export type FeaturePage = {
  slug: string;
  /** Short name, used in menus and cards. */
  name: string;
  /** One line for cards and link lists. */
  summary: string;
  /** Browser tab and search result title. */
  title: string;
  /** Search result description. */
  description: string;
  heading: string;
  intro: string;
  steps: { title: string; body: string }[];
  details: { title: string; body: string }[];
  /** Who the feature helps, one entry per kind of job seeker. */
  audience: { title: string; body: string }[];
  /** A worked example with a realistic job. */
  example: { title: string; paragraphs: string[] };
  /** The same task done by hand and with Rolesetu. */
  comparison: { task: string; byHand: string; withRolesetu: string }[];
  /** Heading of the page's FAQ section. */
  faqTitle: string;
  faqs: Faq[];
};

export const FEATURE_PAGES: FeaturePage[] = [
  {
    slug: 'job-match-score',
    name: 'Job match score',
    summary: 'Check your resume against any job description and see your fit skill by skill.',
    title: 'AI resume matcher: match your resume to any job description',
    description:
      'A free AI resume matcher: paste a job link and get a match score out of 100. Each skill is marked strong, partial or missing, with the resume line that proves it.',
    heading: 'A job match score you can check line by line',
    intro:
      'Rolesetu compares a job description with your resume and gives you a score out of 100. It is not a black box: every skill the job asks for is listed with a verdict and the exact part of your profile it came from, so you know whether a job is worth applying to before you spend an hour on it.',
    steps: [
      {
        title: 'Upload your resume once',
        body: 'A PDF up to 5 MB. Rolesetu reads it into a profile of your skills, experience, education and projects, which you can review and correct.',
      },
      {
        title: 'Paste a job link or the description',
        body: 'Give the link to the listing, or paste the full job description. The role, company, location and salary are read from the page when they are there.',
      },
      {
        title: 'Read your score and your gaps',
        body: 'You get the score, a verdict for each skill, the years of experience the job asks for against what you have, and the skills you are missing.',
      },
    ],
    details: [
      {
        title: 'Strong, partial or missing',
        body: 'Each skill is judged against your profile. Strong means a role or project of yours uses it. Partial means you show a close substitute. Missing means nothing on your profile supports it.',
      },
      {
        title: 'The number is arithmetic',
        body: 'Required skills count double, nice-to-have skills count once, and a partial match earns half. The score is those points added up, so you can work it out yourself.',
      },
      {
        title: 'Experience is checked too',
        body: 'If a job asks for more years than your resume shows, the score is capped and the result says how far short you are, instead of hiding it behind a good skills match.',
      },
      {
        title: 'Results in seconds',
        body: 'Job checks do not wait on an AI model, so the score is ready almost as soon as you ask for it. The same job is not scored twice unless your profile changes.',
      },
    ],
    audience: [
      {
        title: 'Freshers and students',
        body: 'With no full-time job yet, your projects, internships and coursework are your evidence. Rolesetu reads them the same way it reads work experience, so a React project counts toward a React requirement, and the experience check says plainly when a job wants three years you do not have yet.',
      },
      {
        title: 'Experienced developers',
        body: 'After a few years of work the question is less “can I do this job” and more “will my resume show it”. The score points at the role that proves each skill, and at the requirements your resume never mentions even though you may have done the work.',
      },
      {
        title: 'Career switchers',
        body: 'Moving from testing to development, or from support to data? Partial verdicts show where a close substitute on your profile counts, and missing ones show what to learn or show first.',
      },
    ],
    example: {
      title: 'A Frontend Engineer job in Bengaluru, scored by hand',
      paragraphs: [
        'Say you open a Frontend Engineer opening at a product company in Bengaluru. It asks for 2 to 4 years of experience, with React, TypeScript, Redux, REST APIs and Jest as requirements and Next.js and GraphQL as nice to have.',
        'Your resume shows two and a half years at a services company building React and TypeScript dashboards, a side project in Next.js, and unit tests written with React Testing Library. React, TypeScript, REST APIs and Next.js are marked strong, each with the line that proves it. Jest is partial, because React Testing Library is a close substitute. Redux and GraphQL are missing.',
        'The five required skills are worth 2 points each and the two nice-to-haves 1 point each: 12 in all. You earn 2 each for React, TypeScript and REST APIs, 1 for the partial Jest and 1 for Next.js, which is 8 of 12, a score of 67. Your experience is inside the range asked for, so nothing is capped. The result tells you the one requirement worth fixing before you apply: show Redux if you have used it, or learn enough of it to talk about it honestly.',
      ],
    },
    comparison: [
      {
        task: 'Reading the job',
        byHand:
          'Skim the description and tick off skills in your head, often missing the long list at the end.',
        withRolesetu: 'Every skill is pulled out and marked strong, partial or missing in seconds.',
      },
      {
        task: 'Finding proof',
        byHand: 'Scroll your resume to remember where you used each tool.',
        withRolesetu: 'The line from your resume that proves each skill is quoted beside it.',
      },
      {
        task: 'Checking experience',
        byHand: 'Easy to talk yourself into a role asking for 5 years when you have 2.',
        withRolesetu:
          'Years asked for are compared with years shown, and the score is capped when you are short.',
      },
      {
        task: 'Comparing jobs',
        byHand: 'A gut feeling that changes from day to day.',
        withRolesetu:
          'The same fixed formula for every job, so a 70 means the same on Naukri as on LinkedIn.',
      },
    ],
    faqTitle: 'Questions about the job match score',
    faqs: [
      {
        question: 'How is the job match score calculated?',
        answer:
          'Every skill in the job description is marked strong, partial or missing against your profile. A required skill is worth 2 points and a nice-to-have skill 1 point; a partial match earns half. The score is the points you earned divided by the points available, as a number out of 100.',
      },
      {
        question: 'Is the score the same thing as an ATS score?',
        answer:
          'No. Each applicant tracking system is set up differently by the employer and none of them publish a score. Rolesetu shows how well the experience on your resume covers what the job asks for, which is the thing a recruiter or a keyword filter is looking for.',
      },
      {
        question: 'Can I check a job without the browser extension?',
        answer:
          'Yes. Paste the link to the job or the full description in the dashboard. The extension only saves you that step by showing the score on the job page itself.',
      },
      {
        question: 'How do I check if my resume matches a Naukri job?',
        answer:
          'Open the job on Naukri with the Rolesetu extension installed and your score appears beside the Apply button. Without the extension, copy the Naukri job link, paste it into the Rolesetu dashboard and check it. Either way each skill is marked strong, partial or missing, with the line from your resume that proves it.',
      },
      {
        question: 'What is a good job match score?',
        answer:
          'There is no magic cut-off. A score near 100 means your resume shows evidence for nearly every skill the job asks for; a lower one tells you how many skills are not visible. Read the missing list: if the gaps are skills you have but never wrote down, add them to your resume; if they are skills you do not have, the job may be a stretch.',
      },
      {
        question: 'Is the job match checker free?',
        answer:
          'Yes. Checking jobs and the match score are free and unlimited, with or without the extension. Pro (₹199 a month) only adds AI credits for features like AI answers and the resume assistant.',
      },
    ],
  },
  {
    slug: 'resume-keyword-match',
    name: 'Resume keyword match',
    summary: 'Put the job’s wording into your own resume PDF. Fonts and layout stay as they were.',
    title: 'Resume tailoring: match your resume keywords to any job',
    description:
      'Resume tailoring without rewriting: see which job keywords your resume is missing. Tick the ones that are true and Rolesetu edits your own PDF in place, in the same fonts and layout.',
    heading: 'Match your resume keywords to the job, and keep it your resume',
    intro:
      'Recruiters and keyword filters look for the job’s own words. Rolesetu’s resume keyword match compares a job description with your resume, shows what is missing or spelled differently, and adds what you confirm to the PDF you uploaded. Nothing is rebuilt from a template, so the result looks exactly like the resume you made.',
    steps: [
      {
        title: 'Check a job',
        body: 'The job’s title and skills are compared with the words that are actually on your resume.',
      },
      {
        title: 'Tick what is true',
        body: 'Missing skills you really have, skills written differently from the job (“Postgres” and “PostgreSQL”), and a headline that matches the role.',
      },
      {
        title: 'Preview, then download',
        body: 'You see the original and the updated page side by side with every change listed. Download the copy for this job, or keep it as your saved resume.',
      },
    ],
    details: [
      {
        title: 'Your own file, edited in place',
        body: 'New skills continue the right row of your Skills section in that line’s own font, size and colour. If a line is full, the content below moves down by one line. Text is never shrunk or squeezed.',
      },
      {
        title: 'Only skills you confirm',
        body: 'Rolesetu never adds a skill by itself. It suggests the job’s keywords and you tick the ones you have. A skill that does not fit on the page is reported as not added.',
      },
      {
        title: 'Your history is never edited',
        body: 'Job titles you held, employers and dates are left alone. A suggested headline stays within the same kind of role and never adds seniority your resume does not already claim.',
      },
      {
        title: 'Still readable by job sites',
        body: 'After each change the file is read back the way a job site’s parser would read it, to confirm every added skill can be found.',
      },
    ],
    audience: [
      {
        title: 'Freshers',
        body: 'A first resume often lists skills the way a course named them. Keyword match shows where the job uses a different name for something you already know, so the job’s word is on the page when a recruiter searches for it.',
      },
      {
        title: 'Experienced developers',
        body: 'Years of work do not fit on two pages, so skills you used get left out. Keyword match shows which of the job’s requirements are missing from the page itself, and adds the ones you tick to your Skills section without touching the design you spent time on.',
      },
      {
        title: 'People applying to different kinds of role',
        body: 'If you send one resume to backend and full stack roles alike, a tailored copy for each job takes a minute: preview it, download it, and your saved resume stays as it was.',
      },
    ],
    example: {
      title: 'A Backend Developer job in Pune',
      paragraphs: [
        'Say a fintech company in Pune is hiring a Backend Developer with 1 to 3 years of experience. The posting asks for Java, Spring Boot, microservices, PostgreSQL, Kafka and Docker.',
        'Your Skills row says Java, Spring, Postgres and Docker, and your internship mentions an event queue. Keyword match lists Spring Boot and PostgreSQL as written differently on your resume, and microservices and Kafka as missing.',
        'You built two services that talked over Kafka during your internship, so you tick Kafka and the two respellings. You leave microservices unticked because you would not be comfortable defending it in an interview. The preview shows your Skills row with Spring Boot, PostgreSQL and Kafka in your resume’s own font, and you download a copy for this job.',
      ],
    },
    comparison: [
      {
        task: 'Spotting missing keywords',
        byHand:
          'Read the posting beside your resume and hope you notice “Postgres” against “PostgreSQL”.',
        withRolesetu: 'Missing and differently spelled keywords are listed for you.',
      },
      {
        task: 'Editing the file',
        byHand: 'Open the original in Word or Canva, fix the spacing again and export a new PDF.',
        withRolesetu: 'Your PDF is edited in place, in its own fonts and layout.',
      },
      {
        task: 'Staying honest',
        byHand: 'Tempting to paste in every skill from the posting.',
        withRolesetu:
          'Only skills you tick are added; titles, employers and dates are never touched.',
      },
      {
        task: 'Checking it still reads well',
        byHand: 'No way to know how a job site will read the new file.',
        withRolesetu:
          'The file is read back the way a parser would, to confirm each added skill can be found.',
      },
    ],
    faqTitle: 'Questions about resume keyword match',
    faqs: [
      {
        question: 'Will tailoring change how my resume looks?',
        answer:
          'No. Rolesetu edits the PDF you uploaded instead of generating a new document. Fonts, spacing, colours and layout stay the same, and only the words listed in the preview change.',
      },
      {
        question: 'Does Rolesetu invent skills or experience to match the job?',
        answer:
          'No. It only adds skills you tick yourself, and it never changes the job titles you held, your employers or your dates.',
      },
      {
        question: 'Which resumes can be edited?',
        answer:
          'Text PDFs with a Skills section that lists skills in rows, such as “Languages: Python, SQL”. Scanned resumes and Skills sections with one skill per line are not supported yet, and Rolesetu tells you when that is the case.',
      },
      {
        question: 'Is the tailored resume stored?',
        answer:
          'Not unless you choose to keep it. The updated file is handed back to your browser for you to download. “Save as my resume” replaces your stored resume with it.',
      },
      {
        question: 'How do I find which keywords my resume is missing for a job?',
        answer:
          'Check the job in Rolesetu, by pasting its link into the dashboard or opening it with the extension. The keyword list shows the job’s skills that are not on your resume and the ones written differently, such as “JS” and “JavaScript”. Tick the true ones and they are added to your own PDF.',
      },
      {
        question: 'Does adding keywords help my resume get past an ATS?',
        answer:
          'It helps a recruiter or a keyword search find the skills the job names, because the job’s own words are on the page. No tool can promise how a particular employer’s applicant tracking system ranks you, and Rolesetu does not claim to.',
      },
    ],
  },
  {
    slug: 'resume-editor',
    name: 'Resume editor and AI',
    summary: 'Change any line of your resume, or ask the AI in plain words. Your design stays.',
    title: 'Resume editor: edit your resume PDF online with AI',
    description:
      'Edit any line of your resume PDF and see it redrawn live in its own fonts and layout. Or ask the AI assistant, which never makes things up.',
    heading: 'A resume editor for your own PDF: edit any line, or just ask',
    intro:
      'Most resume editors make you start again in their template. Rolesetu’s resume editor edits the PDF you already have. Change a bullet, fix a date, add a project or remove an old role, and the page is redrawn in its own fonts as you type. Or tell the assistant what you want in plain words and it makes the edits for you, using only what is in your resume and profile.',
    steps: [
      {
        title: 'Open the editor',
        body: 'Your resume is shown as its own page, with every line grouped under its heading: name and contact, experience, projects, education, skills.',
      },
      {
        title: 'Edit, or ask',
        body: 'Click any line to change it, press Enter to add a line below, or ask the assistant: “Add my Rolesetu project”, “Put Docker in my skills”, “Remove my school”.',
      },
      {
        title: 'Check the page, then save',
        body: 'The preview is your own PDF, redrawn after every change. Download it, or save it as your resume so job checks and autofill use it.',
      },
    ],
    details: [
      {
        title: 'Your design, untouched',
        body: 'Changed words are written in the line’s own font, size and colour. A new bullet copies the bullets around it; a new project title looks like your other titles. Removing a line closes the gap, as a word processor would.',
      },
      {
        title: 'Links keep working',
        body: 'Your LinkedIn, GitHub and project links are shown under their lines and can be changed. When you edit a link’s words, the link moves with them, and an address you type into a new line becomes a link.',
      },
      {
        title: 'An assistant that does not make things up',
        body: 'It reads your resume and profile and edits only the lines you ask about. A skill, number or address in its wording that you never gave is held back until you say it is true. It asks when it does not know.',
      },
      {
        title: 'Nothing changes until you save',
        body: 'Every edit, yours or the assistant’s, is a draft you can undo. Your saved resume is replaced only when you press Save and confirm.',
      },
    ],
    audience: [
      {
        title: 'Freshers',
        body: 'Adding a new project, a hackathon or a certificate usually means fighting a template. Here you click under Projects, press Enter and type, and the new line copies the style of the lines around it.',
      },
      {
        title: 'Experienced developers',
        body: 'Trimming an old role, rewording bullets for a senior position or adding a recent project takes a few minutes on the file you already have, without rebuilding your resume from scratch.',
      },
      {
        title: 'Anyone short on time or words',
        body: 'When you know what you want to say but not how, ask the assistant, for example “make my bullets at my last job shorter”, and review each edit before you save it.',
      },
    ],
    example: {
      title: 'Updating your resume for a Full Stack Developer job in Hyderabad',
      paragraphs: [
        'Say you are applying for a Full Stack Developer role in Hyderabad that leans on Node.js and React, and your resume still leads with a college project from three years ago.',
        'You open the editor and tell the assistant: “Add my expense tracker project under Projects: Node.js, Express and React, deployed on Render.” It adds a project title and two bullets in your resume’s style, using only what you wrote. If its wording includes a user count you never gave, that part is held back and shown to you instead of added.',
        'Then you remove the old college project yourself, the gap closes, and you check the redrawn page. Save it and job checks and autofill use the new version, or download a copy and leave your saved resume as it was.',
      ],
    },
    comparison: [
      {
        task: 'Changing a bullet',
        byHand: 'Find the original Word or Canva file, edit it, export again and check the layout.',
        withRolesetu: 'Click the line on your PDF and type; the page redraws as you go.',
      },
      {
        task: 'Adding a project',
        byHand: 'Copy an old entry, then fix fonts and spacing by hand.',
        withRolesetu: 'Press Enter or ask; the new line copies the style around it.',
      },
      {
        task: 'Using AI',
        byHand: 'Paste into a chatbot, copy the answer back and check it did not invent numbers.',
        withRolesetu:
          'The assistant edits only the lines you ask about and holds back any claim you never gave.',
      },
      {
        task: 'Undoing a change',
        byHand: 'Hope you kept the old file.',
        withRolesetu: 'Every edit is a draft until you press Save.',
      },
    ],
    faqTitle: 'Questions about the resume editor',
    faqs: [
      {
        question: 'Will editing change how my resume looks?',
        answer:
          'No. Rolesetu edits the PDF you uploaded instead of rebuilding it from a template. Only the words you change are different; fonts, spacing, colours and links stay as they were.',
      },
      {
        question: 'Does the AI assistant need my own AI key?',
        answer:
          'No. It runs on Rolesetu’s AI. Each message uses one AI credit: Free includes 30 a month, Pro 400.',
      },
      {
        question: 'Can the AI add experience I do not have?',
        answer:
          'It is told never to, and the edits are checked: a skill, number or link that appears nowhere in your messages, resume or profile is held back and shown to you, not added. When you ask for something it knows nothing about, it asks you for the details.',
      },
      {
        question: 'Which resumes can be edited?',
        answer:
          'Resumes saved as text PDFs, which is what most resume tools and word processors export. Scanned resumes cannot be edited. On pages laid out in two columns you can change and remove lines, but not add new ones yet.',
      },
      {
        question: 'Can I edit a PDF resume online for free?',
        answer:
          'Yes. Editing your resume yourself is free and unlimited in Rolesetu. Only the AI assistant uses credits: one per message, with 30 a month on Free and 400 on Pro.',
      },
      {
        question: 'Can I edit a resume I made in Canva or Word?',
        answer:
          'Usually, yes. Canva, Word and Google Docs export PDFs with real text, which is what the editor needs. Scanned or image-only PDFs cannot be edited, and Rolesetu tells you when that is the case.',
      },
    ],
  },
  {
    slug: 'fresh-jobs',
    name: 'Fresh jobs',
    summary: 'Jobs in India posted this week on top companies’ own careers sites, picked for you.',
    title: 'AI job search in India: fresh jobs matched to your resume',
    description:
      'AI job search for India: jobs posted in the last 7 days on careers sites like Google, Microsoft and Atlassian, matched to your experience and scored against your resume.',
    heading: 'Fresh jobs in India, straight from company careers sites',
    intro:
      'Job boards are full of reposts and listings that closed weeks ago. Rolesetu reads companies’ own careers sites every morning and shows fresh jobs in India posted in the last 7 days: only the ones that fit your experience, each with a match score.',
    steps: [
      {
        title: 'Read every morning',
        body: 'Each company’s careers site is read where the company publishes its jobs: Workday, Greenhouse, Lever, Ashby, SmartRecruiters or the company’s own site.',
      },
      {
        title: 'Picked for your experience',
        body: 'A job that asks for what you have is marked as a fit. One that asks for a year more is shown as a stretch. Roles far above or below your level are left out.',
      },
      {
        title: 'Scored, then one click to apply',
        body: 'Each job gets the same skill-by-skill match score as any job check. Open it on the company’s own site to apply, with the extension there to help.',
      },
    ],
    details: [
      {
        title: 'Only the last 7 days',
        body: 'Every job shows when it was posted. Nothing older than a week is listed.',
      },
      {
        title: 'Companies you choose',
        body: 'Follow all of them, or pick the companies and cities you care about. The choice stays on your device.',
      },
      {
        title: 'Honest about experience',
        body: 'A stretch is always labelled as one. A job that asks for much more than you have is not shown.',
      },
      {
        title: 'No AI key needed',
        body: 'Picking and scoring jobs runs without an AI model, so the list is ready the moment you open it.',
      },
    ],
    audience: [
      {
        title: 'Freshers',
        body: 'Jobs that ask for 0 to 1 years are marked as a fit when that is your level, and roles that want five years are left out, so you are not scrolling past senior listings to find the few you can apply to.',
      },
      {
        title: 'Experienced developers',
        body: 'With four years behind you, roles asking for three to five are shown and roles needing eight are not. A role a year above your level appears labelled as a stretch, so the decision is yours.',
      },
      {
        title: 'People with a shortlist of companies',
        body: 'If you only want certain companies, or only Bengaluru and Pune, choose them once and the list stays filtered.',
      },
    ],
    example: {
      title: 'A Software Engineer job in Pune for someone with two years',
      paragraphs: [
        'Say you have two years as a backend developer and you have chosen Pune as your city. Fresh jobs lists the roles posted in the last week on the companies’ own careers sites.',
        'A Software Engineer opening asking for 1 to 3 years is marked a fit and scored against your resume. A Senior Software Engineer role asking for three years or more is shown as a stretch. A Staff Engineer role asking for ten years is not shown at all.',
        'Each job shows when it was posted and links to the company’s own page, so you apply where the company’s recruiters will see it, with the extension there to fill the form.',
      ],
    },
    comparison: [
      {
        task: 'Finding new roles',
        byHand:
          'Visit dozens of careers sites one by one, or trust a board that may still show a closed listing.',
        withRolesetu: 'Careers sites are read every morning and only the last 7 days are listed.',
      },
      {
        task: 'Filtering by experience',
        byHand: 'Open each listing to find the years line.',
        withRolesetu:
          'Experience is read from each posting; jobs far from your level are left out.',
      },
      {
        task: 'Judging fit',
        byHand: 'Read every description in full.',
        withRolesetu: 'Each job comes with your match score.',
      },
      {
        task: 'Avoiding reposts',
        byHand: 'The same role reposted by agencies on several boards.',
        withRolesetu: 'One listing per job, from the company that posted it.',
      },
    ],
    faqTitle: 'Questions about fresh jobs',
    faqs: [
      {
        question: 'Where do the fresh jobs come from?',
        answer:
          'From each company’s own careers site, read every morning: more than 50 companies today, including Google, Microsoft, Amazon, Atlassian, NVIDIA and Freshworks. Only jobs in India are listed for now.',
      },
      {
        question: 'Why am I not shown some jobs?',
        answer:
          'Jobs that ask for well over your years of experience, or are aimed far below your level, are left out. A job asking for one year more than you have is shown, labelled as a stretch.',
      },
      {
        question: 'Do I need to upload a resume?',
        answer:
          'Yes. The list is picked for your experience and scored against your skills, so it needs your profile.',
      },
      {
        question: 'Where can I find fresh jobs in India posted this week?',
        answer:
          'Rolesetu’s Fresh jobs page lists jobs in India posted in the last 7 days on more than 50 companies’ own careers sites. Sign in and add your resume to see the ones that fit your experience, each with a match score. You can also browse this week’s jobs by city and role on the public jobs pages.',
      },
      {
        question: 'Are there jobs for freshers?',
        answer:
          'Yes, when companies post them. Jobs that ask for 0 to 1 years of experience, or say they are for freshers or graduates, are shown to freshers as a fit. How many there are depends on what companies posted that week.',
      },
      {
        question: 'Can I add a company that is not on the list?',
        answer:
          'Yes, if its careers site runs on Workday, Greenhouse, Lever, Ashby or SmartRecruiters. Paste the link to its jobs page and it is read straight away. You can add up to 5 companies a day.',
      },
    ],
  },
  {
    slug: 'autofill-job-applications',
    name: 'Autofill applications',
    summary: 'Fill application forms from your profile and saved answers. You press submit.',
    title: 'Job application autofill: fill job forms from your resume',
    description:
      'Job application autofill in your browser: the Rolesetu extension fills application forms with your details, work history and saved answers. It only fills empty fields and never submits.',
    heading: 'Autofill job applications, and stay in control of them',
    intro:
      'Most application forms ask for the same things your resume already says. Rolesetu autofills job applications for you: the extension recognises an application form, offers to fill it from your profile, and outlines every field it filled so you can check the form before you send it yourself.',
    steps: [
      {
        title: 'Open an application form',
        body: 'The extension notices the form and shows a small card saying how many fields it can fill.',
      },
      {
        title: 'Press Autofill',
        body: 'Your name, contact details, work history, education and saved answers are typed into the matching fields.',
      },
      {
        title: 'Check it and submit',
        body: 'Filled fields are outlined so you can review them. Add anything that is missing and press the site’s own Submit button.',
      },
    ],
    details: [
      {
        title: 'Saved answers that learn',
        body: 'Answer the questions most forms repeat once: notice period, salary, relocation, work authorisation. When you type an answer autofill had nothing for, like your date of birth, it is saved for the next form, with dates in each form’s own format. You can change or remove any of them on your Profile.',
      },
      {
        title: 'Only empty fields',
        body: 'Anything you have already typed is left alone. Autofill never replaces your own words.',
      },
      {
        title: 'Never submits',
        body: 'The extension never clicks a button on the page. Sending an application is always your own action.',
      },
      {
        title: 'Multi-step forms',
        body: 'When the next step of an application appears without a page reload, the form is read again and the offer to fill it comes back.',
      },
    ],
    audience: [
      {
        title: 'Freshers applying widely',
        body: 'When you send twenty applications a week, retyping your college, graduation year and phone number into every form adds up. Autofill does that part, so your time goes on the questions that need you.',
      },
      {
        title: 'Experienced developers',
        body: 'A long work history means many title, employer and date fields. Autofill types each role from your profile in order and leaves anything you have already typed alone.',
      },
      {
        title: 'People who want to stay in control',
        body: 'Some tools apply in bulk on your behalf. This one never presses Submit, so every application that goes out is one you have looked at.',
      },
    ],
    example: {
      title: 'A Data Analyst application in Gurugram, over several steps',
      paragraphs: [
        'Say a company in Gurugram is hiring a Data Analyst and its application form runs over several steps.',
        'On the first step the extension shows a card saying how many fields it can fill. Press Autofill and your name, email, phone, city and LinkedIn link are typed in. When the next step appears without a page reload, the card comes back for your work history and education.',
        'The form asks for your notice period and expected salary. You saved those answers once on your Profile, so they are filled too. It also asks for your date of birth, which autofill had nothing for; you type it once and it is saved for the next form. You check the outlined fields and press Submit yourself.',
      ],
    },
    comparison: [
      {
        task: 'Contact details',
        byHand: 'Typed into every form.',
        withRolesetu: 'Filled from your profile.',
      },
      {
        task: 'Work history',
        byHand: 'Copy each title, employer and date from your resume.',
        withRolesetu: 'Each role filled in order from your profile.',
      },
      {
        task: 'Repeated questions',
        byHand: 'Answer notice period and salary again every time.',
        withRolesetu: 'Saved once, filled every time, editable on your Profile.',
      },
      {
        task: 'Submitting',
        byHand: 'You press Submit.',
        withRolesetu: 'You still press Submit. Autofill never does.',
      },
    ],
    faqTitle: 'Questions about autofill',
    faqs: [
      {
        question: 'Does Rolesetu apply to jobs automatically?',
        answer:
          'No. Rolesetu fills in forms and prepares your resume, but it never submits an application or sends an email. You review everything and press submit yourself.',
      },
      {
        question: 'Which fields can it fill?',
        answer:
          'Name, email, phone, location, links, each job’s title, employer, dates and description, education, total years of experience, and the saved answers you have written.',
      },
      {
        question: 'Which browsers are supported?',
        answer:
          'The extension is built for Chrome and other Chromium browsers. The dashboard works in any modern browser.',
      },
      {
        question: 'Is there a free Chrome extension to autofill job applications?',
        answer:
          'Yes. Rolesetu’s autofill is free and unlimited. Install the extension, connect it to your account and it fills application forms from your profile and saved answers.',
      },
      {
        question: 'Will autofill overwrite what I have already typed?',
        answer: 'No. It only fills empty fields, so anything you typed stays as you wrote it.',
      },
      {
        question: 'Can it answer questions like “Why do you want to work here?”',
        answer:
          'With AI answers, yes: an answer written from your profile and checked against it, which you review before you send. Each answer uses one AI credit, with 30 a month on Free and 400 on Pro.',
      },
    ],
  },
  {
    slug: 'job-application-tracker',
    name: 'Application tracker',
    summary: 'Every job you apply to in one list that keeps itself up to date.',
    title: 'Job application tracker that updates itself',
    description:
      'Track every job application in one place. Rolesetu saves a job when you press Apply and updates it when the site confirms or a recruiter replies.',
    heading: 'A job application tracker you do not have to fill in',
    intro:
      'Spreadsheets go stale because updating them is a chore. Rolesetu is a job application tracker that keeps the list for you: the extension adds a job when you start applying and marks it as applied when the site says the application went through, with the match score it had at the time.',
    steps: [
      {
        title: 'Press Apply as usual',
        body: 'The job is saved to your tracker straight away, so it is not lost if you never finish the form.',
      },
      {
        title: 'The site confirms',
        body: 'When the page says your application was received, the job is marked as applied. If you applied on another site, Rolesetu asks you when you come back.',
      },
      {
        title: 'Follow it to the end',
        body: 'Each application moves through saved, applied, replied, interview, offer and rejected, by hand or from your job emails.',
      },
    ],
    details: [
      {
        title: 'Score kept with the job',
        body: 'Each tracked job keeps its match score and the skills it asked for, so you can see later which kinds of job moved forward.',
      },
      {
        title: 'Add jobs yourself',
        body: 'Applied by email or through a referral? Add the role, company, link, contact and notes in the dashboard.',
      },
      {
        title: 'A history for each application',
        body: 'Every status change is recorded with when it happened and whether you, the extension or an email made it.',
      },
      {
        title: 'Your data is yours',
        body: 'Download your profile, saved answers, applications and recent job checks as one file at any time.',
      },
    ],
    audience: [
      {
        title: 'Freshers in placement season',
        body: 'When you apply to dozens of roles in a month, it is easy to forget where you applied and when. The tracker keeps every one with its date and link.',
      },
      {
        title: 'Experienced developers',
        body: 'Interviewing with several companies at once means several stages to keep straight. Each application shows its stage and its full history, from saved to offer.',
      },
      {
        title: 'Anyone whose spreadsheet died',
        body: 'If your last tracker stopped after a week, this one fills itself in from things you already do: pressing Apply and getting replies.',
      },
    ],
    example: {
      title: 'Following a Frontend Engineer application in Bengaluru',
      paragraphs: [
        'Say you open a Frontend Engineer job in Bengaluru, check your match score and press Apply. The job is saved to your tracker at once, with its score and the skills it asked for.',
        'You finish the form and the site shows its “thank you for applying” message. The extension sees the confirmation and marks the job as applied.',
        'Ten days later an interview invite arrives. If Gmail is connected, the application moves to Interview and the interview time is listed. If not, you move it yourself in one click. Either way the history records when each change happened and who made it.',
      ],
    },
    comparison: [
      {
        task: 'Adding a job',
        byHand: 'Copy the title, company and link into a sheet.',
        withRolesetu: 'Saved when you press Apply.',
      },
      {
        task: 'Marking it applied',
        byHand: 'Remember to update the row.',
        withRolesetu: 'Marked when the site confirms.',
      },
      {
        task: 'Recording replies',
        byHand: 'Search your inbox and update by hand.',
        withRolesetu: 'Read-only Gmail updates the status for you.',
      },
      {
        task: 'Looking back',
        byHand: 'A column of statuses.',
        withRolesetu:
          'Each job keeps its score and skills, so you can see which kinds of job moved forward.',
      },
    ],
    faqTitle: 'Questions about the application tracker',
    faqs: [
      {
        question: 'How does Rolesetu know I applied?',
        answer:
          'The browser extension watches the job page for the Apply or Submit button you press and for the site’s own confirmation message. It only watches; it never clicks anything for you.',
      },
      {
        question: 'Can I track jobs I applied to somewhere else?',
        answer:
          'Yes. Add any application by hand in the dashboard, or connect Gmail so that confirmation emails add it for you.',
      },
      {
        question: 'What is the best way to track job applications?',
        answer:
          'Whatever you will actually keep up to date. A spreadsheet works until you stop filling it in. Rolesetu’s tracker fills itself in from the Apply button, the site’s confirmation and, if you connect Gmail, your job emails, so it stays current without extra work.',
      },
      {
        question: 'Is the job application tracker free?',
        answer: 'Yes. The tracker, including Gmail updates, is free and unlimited.',
      },
      {
        question: 'Do I need the browser extension to use the tracker?',
        answer:
          'No. You can add and update applications in the dashboard. The extension only saves you the typing by adding jobs as you apply.',
      },
      {
        question: 'Can I export my applications?',
        answer:
          'Yes. You can download your profile, saved answers, applications and recent job checks as one file at any time.',
      },
    ],
  },
  {
    slug: 'job-email-tracker',
    name: 'Gmail job tracking',
    summary: 'Interview invites, rejections and offers in Gmail update your tracker for you.',
    title: 'Job application email tracker for Gmail',
    description:
      'Connect Gmail read-only and Rolesetu finds your job emails, updates each application’s status and lists interviews. Only sender, subject and date are kept.',
    heading: 'A Gmail job email tracker that updates your applications',
    intro:
      'Replies to job applications arrive between everything else in your inbox. Rolesetu’s Gmail job email tracker uses read-only access to pick out the mails about your applications, works out what each one means, and updates the matching application so nothing goes quiet unnoticed.',
    steps: [
      {
        title: 'Connect Gmail',
        body: 'You grant read-only access through Google’s own sign-in screen. Rolesetu cannot send, delete or change mail.',
      },
      {
        title: 'Job mails are recognised',
        body: 'Each one is sorted as an application received, a rejection, an interview, an assessment or an offer, and linked to the application it belongs to.',
      },
      {
        title: 'Your tracker moves',
        body: 'The application’s status changes to match, and interviews appear in a list with their date and time.',
      },
    ],
    details: [
      {
        title: 'Only three facts are kept',
        body: 'The sender, the subject and the date. The body of a mail is read to decide what it is and then dropped; it is never stored.',
      },
      {
        title: 'Interviews with a time',
        body: 'The time is taken from the calendar invite attached to the mail, or from its wording. You can add it to Google Calendar or download it for Apple Calendar and Outlook.',
      },
      {
        title: 'What your rejections have in common',
        body: 'Rejection mails rarely say why. Rolesetu looks at what those jobs asked for that your profile did not show, and tells you which skills keep coming up missing.',
      },
      {
        title: 'Disconnect whenever you like',
        body: 'Disconnecting stops the reading and deletes the mail records that were kept. Your applications stay as they are.',
      },
    ],
    audience: [
      {
        title: 'Freshers',
        body: 'Campus and off-campus applications bring assessment links, test invites and rejections from hiring systems you may never have heard of. Each one is recognised and linked to the right application, so an assessment is not lost among promotions.',
      },
      {
        title: 'Experienced developers',
        body: 'When recruiters, hiring systems and calendar invites all write to you, the tracker turns them into one status per application and a list of upcoming interviews.',
      },
      {
        title: 'Privacy-minded job seekers',
        body: 'You do not have to connect Gmail: the tracker works without it. If you do, access is read-only and only the sender, subject and date of job mails are kept.',
      },
    ],
    example: {
      title: 'An interview invite for a QA Engineer role in Chennai',
      paragraphs: [
        'Say you applied for a QA Engineer role in Chennai on the company’s careers site. A week later a mail arrives from its hiring system with a calendar invite for a technical interview.',
        'Rolesetu recognises it as an interview, links it to your Chennai application and moves that application to Interview. The time is read from the attached invite, and you can add it to Google Calendar.',
        'Two other applications ended in rejections that month. Rolesetu looks at what those jobs asked for that your profile did not show, and points out that Selenium came up missing in both: something to learn, or to show better if you already know it.',
      ],
    },
    comparison: [
      {
        task: 'Spotting job mail',
        byHand: 'Search your inbox for company names.',
        withRolesetu: 'Job mails are recognised and sorted for you.',
      },
      {
        task: 'Updating the status',
        byHand: 'Edit your tracker after every reply.',
        withRolesetu: 'The matching application moves by itself.',
      },
      {
        task: 'Interview times',
        byHand: 'Copy the time into your calendar.',
        withRolesetu: 'Read from the invite; add it to Google Calendar or download it for Outlook.',
      },
      {
        task: 'Learning from rejections',
        byHand: 'Rejections rarely say why.',
        withRolesetu: 'Skills missing across your rejected jobs are pointed out.',
      },
    ],
    faqTitle: 'Questions about Gmail job tracking',
    faqs: [
      {
        question: 'Does Rolesetu read all my email?',
        answer:
          'It looks for mail about job applications, from hiring systems and job boards and with hiring wording. For those mails it stores only the sender, subject, date and what kind of mail it is. Mail bodies are never stored.',
      },
      {
        question: 'Can Rolesetu send email from my account?',
        answer: 'No. The Gmail permission is read-only, and Rolesetu never sends an email for you.',
      },
      {
        question: 'How do I track job application emails in Gmail automatically?',
        answer:
          'Connect Gmail to Rolesetu with read-only access. It recognises application confirmations, assessments, interview invites, rejections and offers, links each one to the right application and updates its status. You can disconnect at any time.',
      },
      {
        question: 'Is it safe to connect Gmail?',
        answer:
          'Access is read-only, granted through Google’s own sign-in screen, and cannot send, delete or change mail. Only the sender, subject, date and kind of each job mail are stored, never the body, the access token is encrypted, and disconnecting deletes those records.',
      },
      {
        question: 'Does it work with Outlook or other email services?',
        answer:
          'Not yet. Only Gmail can be connected today. You can still add and update applications by hand in the dashboard.',
      },
    ],
  },
  {
    slug: 'job-search-extension',
    name: 'Browser extension',
    summary:
      'Your match score beside the Apply button on LinkedIn, Naukri, Indeed and career pages.',
    title: 'Job search Chrome extension: match score on Naukri and LinkedIn',
    description:
      'The Rolesetu Chrome extension shows your fit beside the Apply button, then helps you tailor your resume, autofill the form and track the application.',
    heading: 'A job search Chrome extension that puts your match score on the job page',
    intro:
      'You should not have to copy a job description into another tab to know whether to apply. The Rolesetu job search Chrome extension reads the job you are looking at and puts your match score beside the Apply button, on the big job boards and on companies’ own career pages.',
    steps: [
      {
        title: 'Install and sign in',
        body: 'Add it to Chrome from the Chrome Web Store. A page opens to upload your resume and sign in, and the extension connects by itself. No password is typed into the extension.',
      },
      {
        title: 'Open any job',
        body: 'Your score appears beside the page’s Apply button, or in the corner when there is none.',
      },
      {
        title: 'Click the score',
        body: 'A side panel shows each skill’s verdict, the experience check, and the keywords to add to your resume for this job.',
      },
    ],
    details: [
      {
        title: 'Where it works',
        body: 'LinkedIn, Naukri and Indeed are read directly. Any other site that publishes standard job posting data, which most company career pages and hiring systems do, works as well.',
      },
      {
        title: 'Check a page it missed',
        body: 'If a job page was not recognised, open the extension and press “Check this page”.',
      },
      {
        title: 'Light on the page',
        body: 'One small script decides whether a page is a job. Nothing else loads and nothing is sent anywhere until a job is found.',
      },
      {
        title: 'Everything in one place',
        body: 'Tailor your resume, autofill the form and track the application without leaving the job page.',
      },
    ],
    audience: [
      {
        title: 'Freshers',
        body: 'When you open twenty listings a day on Naukri, Internshala or LinkedIn, the score beside the Apply button tells you which ones are worth reading in full, and the side panel shows what to add or learn for the ones that are close.',
      },
      {
        title: 'Experienced developers',
        body: 'On a company’s careers page you see at a glance whether the role asks for what you have done, and the experience check shows whether it is aimed above or below your level.',
      },
      {
        title: 'Anyone who hates slow pages',
        body: 'One small script runs on each page to decide whether it is a job. Nothing else loads, and nothing is sent anywhere, until a job is found.',
      },
    ],
    example: {
      title: 'A Software Engineer listing on Naukri in Noida',
      paragraphs: [
        'Say you are on Naukri looking at a Software Engineer role in Noida that asks for 0 to 2 years of experience, Java, Spring Boot, SQL and Git.',
        'Your score appears beside the Apply button. Clicking it opens a side panel: Java, SQL and Git are strong from your projects, Spring Boot is missing, and your experience fits the range asked for.',
        'From the same panel you can see the keywords to add to your resume, then press Apply. The job is saved to your tracker, and if the site sends you to an application form, autofill offers to fill it.',
      ],
    },
    comparison: [
      {
        task: 'Checking fit',
        byHand: 'Copy the description into another tool in another tab.',
        withRolesetu: 'The score is already beside the Apply button.',
      },
      {
        task: 'Tailoring your resume',
        byHand: 'Edit your resume somewhere else, then come back.',
        withRolesetu: 'The keywords to add are in the side panel.',
      },
      {
        task: 'Filling the form',
        byHand: 'Type every field.',
        withRolesetu: 'Autofill offers to fill it.',
      },
      {
        task: 'Tracking the application',
        byHand: 'Add the job to a sheet.',
        withRolesetu: 'Saved when you press Apply.',
      },
    ],
    faqTitle: 'Questions about the browser extension',
    faqs: [
      {
        question: 'Which job sites does the extension work on?',
        answer:
          'LinkedIn, Naukri and Indeed are supported directly, along with company career pages and hiring systems that publish standard job posting data. On any other page you can press “Check this page”, or paste the job link in the dashboard.',
      },
      {
        question: 'Why does the extension ask for access to every website?',
        answer:
          'A job can be posted on any company’s own website. The extension sends nothing from a page unless it has found a job there.',
      },
      {
        question: 'Is there a Chrome extension that shows my resume match on Naukri?',
        answer:
          'Yes. With the Rolesetu extension installed and connected, open any Naukri job and your match score appears beside the Apply button. Click it to see which skills are strong, partial or missing.',
      },
      {
        question: 'Does the extension work in Edge or Brave?',
        answer:
          'It is built for Chrome and other Chromium browsers, such as Edge and Brave, which can install extensions from the Chrome Web Store.',
      },
      {
        question: 'Is the extension free?',
        answer:
          'Yes. Installing it, the score badge, the side panel, autofill and application tracking are all free.',
      },
    ],
  },
];

export const HOME_FAQS: Faq[] = [
  {
    question: 'What is Rolesetu?',
    answer:
      'Rolesetu is a job application assistant. It finds fresh jobs in India on company careers sites, scores any job against your resume skill by skill, lets you edit your own resume PDF directly or with an AI assistant, autofills application forms from your profile, and tracks every application, including the replies that arrive in Gmail.',
  },
  {
    question: 'Can I check a job without creating an account?',
    answer:
      'Yes. Paste a job link on the Rolesetu home page and it reads the listing and shows the role, the pay and every skill the job asks for, free and without signing in. To get your own match score you sign in and add your resume, because the score compares the job with your experience.',
  },
  {
    question: 'How is the job match score calculated?',
    answer:
      'Each skill the job asks for is marked strong, partial or missing against your profile, with the line that proves it. Required skills count double and a partial match earns half. The score out of 100 is plain arithmetic on those verdicts, and it is capped when the job asks for more years of experience than you have.',
  },
  {
    question: 'Does Rolesetu apply to jobs for me?',
    answer:
      'No. Rolesetu never submits an application and never sends an email. It fills forms and prepares your resume, and you review and send everything yourself.',
  },
  {
    question: 'Can I edit my resume in Rolesetu?',
    answer:
      'Yes. The resume editor lets you change, remove or add any line of the PDF you uploaded and shows it redrawn live, in its own fonts and layout, with its links still working. You can also ask the AI assistant in plain words, such as “add my Rolesetu project”, and review its edits before you save.',
  },
  {
    question: 'Will it add skills I do not have to my resume?',
    answer:
      'No. Rolesetu shows which of the job’s keywords are missing from your resume and you tick only the ones that are true. The resume assistant holds back any skill, number or link you never gave until you confirm it, and nothing changes your job titles, employers or dates unless you ask.',
  },
  {
    question: 'Which job sites does Rolesetu work with?',
    answer:
      'The browser extension reads jobs on LinkedIn, Naukri, Indeed, Internshala and company career pages that publish standard job posting data, including jobs opened in a pop-up. Fresh jobs come straight from more than 50 companies’ careers sites. For a job anywhere else, paste its link or its description into the dashboard.',
  },
  {
    question: 'What happens to my resume and my data?',
    answer:
      'Your resume is stored privately and used only to build your profile and score jobs. A tailored resume is not stored unless you choose to keep it. Gmail access is read-only and only the sender, subject and date of job emails are kept. You can download everything Rolesetu holds about you as one file.',
  },
  {
    question: 'Do I need an AI subscription or an API key?',
    answer:
      'No. Reading your resume, checking jobs and fresh jobs run without an AI model. Features that do use AI, like the resume assistant and AI answers on forms, run on Rolesetu’s AI and use monthly AI credits: 30 on Free, 400 on Pro.',
  },
  {
    question: 'Is Rolesetu genuine, safe, and trustworthy?',
    answer:
      'Yes. Rolesetu (developed by Sunthwal Technologies) is a verified and genuine career tool. It never sells your personal data, never submits applications on your behalf, and does not add unconfirmed skills to your resume. Your resume is parsed securely, and the source code is open and verifiable on GitHub.',
  },
  {
    question: 'Why does the Rolesetu Chrome extension ask for website permissions?',
    answer:
      'The extension needs permission to read job descriptions on the web pages you visit (such as LinkedIn, Naukri, Indeed, or company career portals) so it can extract required skills and compare them with your profile in real time. It does not monitor personal browsing history, cannot access financial or sensitive accounts, and only runs its reader when checking job postings.',
  },
  {
    question: 'Is Rolesetu free?',
    answer:
      'Yes. Checking jobs, the match score, extension autofill, tailored resumes and the application tracker are free and unlimited. Free also includes 30 AI credits a month. Pro is ₹199 a month for 400 AI credits, renewed by UPI or card autopay that you can cancel any time.',
  },
  {
    question: 'How does inviting a friend work?',
    answer:
      'Share your invite link from the Plan page. When a friend signs up with it, uploads a resume and checks 3 jobs, your first Pro month costs ₹149 instead of ₹199, applied when you start autopay. You never see their resume or jobs.',
  },
];

export function featurePage(slug: string): FeaturePage {
  const page = FEATURE_PAGES.find((item) => item.slug === slug);
  if (!page) throw new Error(`No feature page called "${slug}"`);
  return page;
}

export const FEATURES_PATH = '/features';
export const ATS_CHECKER_PATH = '/tools/ats-resume-checker';
export const ATS_REPORT_PATH = '/tools/ats-resume-checker/result';
export const atsRolePath = (role: string) => `${ATS_CHECKER_PATH}/${role}`;

/** The free tool, listed beside the features wherever they are. */
export const ATS_TOOL = {
  href: ATS_CHECKER_PATH,
  name: 'Free ATS score checker',
  summary:
    'Get an ATS score out of 100 from your resume alone, with the exact lines to fix. No sign-in.',
};

/** Every feature and the free tool, as cards: name, one line, where it leads. */
export function featureCards(except?: string): { href: string; name: string; summary: string }[] {
  return [
    ATS_TOOL,
    ...FEATURE_PAGES.filter((page) => page.slug !== except).map((page) => ({
      href: featurePath(page.slug),
      name: page.name,
      summary: page.summary,
    })),
  ];
}

export function featurePath(slug: string): string {
  return `/features/${slug}`;
}
