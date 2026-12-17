/**
 * Guides about applicant tracking systems: one page per question people really ask,
 * never several pages for rewordings of the same one (Google treats those as doorway
 * pages). Shown as blog posts; see blog.ts for how drafts work.
 *
 * The layout results come from our own test on 17 December 2026: the same made-up
 * resume in nine layouts, read with pdfplumber, PyMuPDF and PDFium.
 */

import type { BlogBlock, BlogPost } from '@/content/blog';
import { ATS_CHECKER_PATH } from '@/content/marketing';

const p = (text: string): BlogBlock => ({ type: 'p', text });
const h = (text: string): BlogBlock => ({ type: 'h2', text });
const ul = (...items: string[]): BlogBlock => ({ type: 'ul', items });

const CHECKER = `[free ATS checker](${ATS_CHECKER_PATH})`;
const TEST = '/blog/resume-layouts-ats-test';
const DAY = '2026-12-17';

function guide(slug: string, title: string, description: string, ...blocks: BlogBlock[]): BlogPost {
  return { slug, title, description, published: DAY, updated: DAY, draft: false, blocks };
}

export const ATS_GUIDES: BlogPost[] = [
  guide(
    'resume-layouts-ats-test',
    'We ran one resume in 9 layouts through 3 PDF readers. Here is what broke',
    'Two columns, tables, icons, page headers, spaced-out headings and hidden text: what software actually read from each resume layout, with the real output.',
    p(
      'Most advice about ATS-friendly layouts is repeated without anyone testing it. So we took one made-up resume, saved it as a PDF in nine layouts, and read each one with three open-source PDF readers: pdfplumber, PyMuPDF and PDFium (the one inside Chrome).',
    ),
    p(
      'The short version: pictures and icons lose everything, spaced-out headings break every time, two columns depend on the reader, and a simple table was fine.',
    ),
    h('The results'),
    ul(
      'One column: all three read every line in the right order.',
      'Two columns: PyMuPDF and PDFium kept the columns apart. pdfplumber read straight across and mixed them.',
      'Two columns made with a table: the same result. Two fine, one mixed.',
      'Skills in a small table: all three read every skill.',
      'Headings with wide letter spacing: all three broke the words apart.',
      'Skill bars and icon-only links: gone in all three.',
      'Contact details in the page header: read by all three, but two of them put the line at the very end, after the skills.',
      'Resume saved as an image: all three returned nothing at all.',
      'Hidden white text: all three read it out in plain sight.',
    ),
    h('What a mixed-up two-column resume looks like'),
    p(
      'This is what pdfplumber returned for the two-column version: “Skills Experience”, then “Python Backend Developer, Northwind Logistics Jun 2023 to Present”, then “FastAPI Built the billing service in Python and FastAPI for 40,000 invoices a month”. Every word is there, but the headings are joined and the skills are stuck to the front of other lines.',
    ),
    h('The one that surprised us: spaced-out headings'),
    p(
      'Many modern templates stretch headings with letter spacing. It looks tidy. All three readers returned “E X P E R I E N C E” and “P R I Y A S H A R M A”. A program looking for a section called “Experience” would not find one, and a search for the name would fail too. If your template does this, turn the spacing off.',
    ),
    h('What this test does not prove'),
    p(
      'These are open-source readers, not Workday or Greenhouse, whose parsers are private and change over time. The PDFs were exported from Chrome, and files from Canva, Word or LaTeX may behave differently. Treat the results as a guide to what is risky, not a ranking of hiring systems.',
    ),
    h('Check your own file'),
    p(
      `Open your PDF, select everything, copy it and paste it into a plain text editor. If the order is wrong or words are missing, fix the layout first. The ${CHECKER} reads your PDF and points at the lines to fix. No sign-in needed.`,
    ),
  ),
  guide(
    'does-ats-reject-resumes-automatically',
    'Does an ATS reject your resume automatically? Mostly no. Here is what does',
    'Where the “75% of resumes are rejected by ATS” claim comes from, what can reject you without a person, and what to fix instead.',
    p(
      'In most cases, no. An applicant tracking system stores applications, pulls out details and lets recruiters search and filter. A person usually decides. What can turn you away automatically is the form, not the resume.',
    ),
    h('Where the 75% number comes from'),
    p(
      'The claim that 75% of resumes are rejected before a human sees them is usually traced to a 2012 sales pitch by Preptel, a company that sold resume help and later closed. No study, sample or method was ever published with it. It has been repeated so often that it now looks like research.',
    ),
    h('What can reject you without a person'),
    ul(
      'Knockout questions: work permit, location, notice period, or a licence the job needs. An answer outside the limits can close your application on its own.',
      'A filter on years of experience, if the employer has set one.',
      'A closed job: some listings stay visible after hiring has finished.',
    ),
    p(
      'This is why a rejection four minutes after applying says little about your resume. Think back to what the form asked.',
    ),
    h('What more often happens'),
    p(
      'Nobody says no. A recruiter searches the pile for the skills in the job, opens the first good batch, and stops when there are enough people to interview. If your resume uses different words, or arrived late, it may simply never be opened.',
    ),
    h('What to do about it'),
    ul(
      'Read the form questions carefully and answer truthfully. They matter more than your font.',
      'Name your skills the way the job names them. See [how to find the right keywords](/blog/ats-keywords-from-job-description).',
      'Apply early. Jobs from the last week are listed on our [jobs page](/jobs).',
      `Make sure the file can be read at all. The ${CHECKER} takes a few seconds.`,
    ),
  ),
  guide(
    'what-is-an-ats-and-what-recruiters-see',
    'What is an ATS? What the recruiter sees after you press Apply',
    'A plain explanation of applicant tracking systems: what happens to your resume, what the recruiter’s screen shows, and which parts you can control.',
    p(
      'An ATS, or applicant tracking system, is the software a company uses to collect and manage job applications. Workday, Greenhouse and Lever are well-known ones. Think of it as a shared inbox with search, not a judge.',
    ),
    h('What happens to your resume'),
    ul(
      'Your file is saved with your answers from the form.',
      'The software tries to pull out your name, contact details, jobs, education and skills. This is called parsing.',
      'You appear in a list for that job, usually next to everyone else who applied.',
      'A recruiter moves you through stages such as new, phone screen, interview and offer.',
    ),
    h('What the recruiter usually works with'),
    p(
      'Often it is a list of names with a few details, filters for things like location, and a search box. Opening a name shows your answers and your resume, normally in the layout you sent. So two versions of you exist: the text the software found, and the page a person sees. Both need to be good.',
    ),
    h('What you can control'),
    ul(
      'Whether the text can be read: see [what broke in our layout test](' + TEST + ').',
      'Whether a search finds you: use the real names of tools and skills.',
      'Whether the top third of page one answers “why this person?” in a few seconds.',
      'How early you apply.',
    ),
    h('What you cannot control'),
    p(
      'How the company has set up its system, how many people applied, and whether someone internal is already lined up. No checker can tell you these, and any site promising to “beat the ATS” is overselling.',
    ),
    p(`To see the first two from the software’s side, run your resume through the ${CHECKER}.`),
  ),
  guide(
    'ats-resume-pdf-or-word',
    'PDF or Word for an ATS? How to choose in ten seconds',
    'When to send a PDF, when to send a Word file, and the kind of PDF that no applicant tracking system can read.',
    p(
      'Send a PDF with real text in it, unless the form asks for Word. If the job post names a format, use that one. The bigger risk is not PDF against Word. It is a PDF that is secretly a picture.',
    ),
    h('When a PDF is right'),
    ul(
      'The form accepts it, and nearly all do.',
      'Your layout matters and you want it to look the same on every screen.',
      'You exported it from Word, Google Docs or a resume tool, so the text can be selected.',
    ),
    h('When Word is right'),
    ul(
      'The form or the recruiter asks for .doc or .docx.',
      'A staffing agency wants it. They often reformat resumes or add their own header.',
      'The site fills in your details badly from the PDF. Try the Word version and compare.',
    ),
    h('The PDF nothing can read'),
    p(
      'A scan, a phone photo, or a design flattened into an image looks like a normal resume. In [our test](' +
        TEST +
        '), all three PDF readers returned nothing from one. To check yours, open it and try to select a single word. If you can’t, it’s a picture. Go back to the original document and export it again.',
    ),
    h('Small things that help'),
    ul(
      'Name the file with your name and the role: “Priya-Sharma-Backend-Developer.pdf”.',
      'Don’t set a password on it.',
      'Keep it small. A one-page text resume is rarely more than a few hundred KB, so a file of several MB usually has big images inside.',
    ),
    p(
      `Not sure which kind you have? Upload it to the ${CHECKER}; it tells you if there’s no text to read.`,
    ),
  ),
  guide(
    'is-canva-resume-ats-friendly',
    'Is a Canva resume ATS friendly? Check these five things first',
    'Canva resumes usually contain real text. The template is the problem. How to pick a safe one, test it and fix it.',
    p(
      'It can be. Canva PDFs normally contain real text, so software can read the words. What goes wrong is the template: sidebars, skill bars, icons and stretched headings. A plain single-column Canva design is much safer than a two-column one.',
    ),
    h('Five things to check'),
    ul(
      'Sidebars. One of the three readers in [our layout test](' +
        TEST +
        ') mixed the two columns together.',
      'Skill bars and stars. They are drawings. The reader sees the heading “Skills” and nothing under it, so write the skills as words.',
      'Stretched headings. Wide letter spacing turned “EXPERIENCE” into separate letters in all three readers. Set letter spacing to zero.',
      'Icon-only contact details. A phone icon is fine if the number is written next to it. A LinkedIn icon with no text is invisible.',
      'The download type. Use “PDF Standard” or “PDF Print”, not PNG or JPG, and don’t flatten the file.',
    ),
    h('How to test it'),
    p(
      'Open the downloaded PDF, select all, copy, and paste into a plain text editor. Read it from top to bottom. If your job titles, dates and bullets come out in the right order, the design is fine. If your skills turn up in the middle of a job, change the template.',
    ),
    h('When a designed resume makes sense'),
    p(
      'For design, marketing or a portfolio you hand to a person, looks are part of the job. Keep the designed version for email and interviews, and a plain one for careers sites.',
    ),
    p(
      `The ${CHECKER} reads your PDF the way software would. If you like your design and only need to change words, the [resume editor](/features/resume-editor) edits the PDF you already have.`,
    ),
  ),
  guide(
    'latex-overleaf-resume-ats',
    'Is a LaTeX or Overleaf resume ATS friendly? How to make sure the text comes out right',
    'LaTeX resumes usually read well, with a few known traps: icons, ligatures, columns and missing Unicode maps. The lines to add and how to test.',
    p(
      'Usually yes. LaTeX makes PDFs with real text, and popular single-column templates tend to come out in order. The traps are small and easy to fix once you know them.',
    ),
    h('The known traps'),
    ul(
      'Ligatures. “fi” and “fl” can be stored as a single character, so “certified” may come out wrong when copied.',
      'Font Awesome icons. They can turn into odd symbols next to your phone and email.',
      'Two-column templates. Reading order depends on the software, as it did in [our layout test](' +
        TEST +
        ').',
      'Text placed by hand with negative spacing or overlapping boxes, which can change the order.',
    ),
    h('Two lines worth adding with pdfLaTeX'),
    p(
      'Put \\input{glyphtounicode} and \\pdfgentounicode=1 in the preamble. They tell the PDF which real letters each shape stands for, which fixes most copy and paste problems. If you use XeLaTeX or LuaLaTeX, you normally don’t need them.',
    ),
    h('Test it in a minute'),
    ul(
      'Copy all the text out of the PDF into a plain editor.',
      'Search for a word with “fi” or “fl” in it, such as “workflow” or “certified”.',
      'Check that your email and phone are clean, with no symbols stuck to them.',
      'Check that each bullet sits under the right job.',
    ),
    h('If a form still fills in wrong'),
    p(
      'Fix the fields by hand before you submit. If the same site gets it wrong every time, keep a simple Word version for it. Nobody hiring you cares which tool made the file.',
    ),
    p(`The ${CHECKER} accepts LaTeX PDFs like any other.`),
  ),
  guide(
    'ats-friendly-resume-format',
    'ATS-friendly resume format: the exact order, headings and fonts to use',
    'A simple one-page layout that software reads correctly and people like: section order, headings, dates, fonts, and what to leave out.',
    p(
      'Use one column, plain headings and real text. Put your name and contact details at the top, then a two-line summary, then experience or projects, skills, and education. You can stop worrying about the rest.',
    ),
    h('The order'),
    ul(
      'Name, then phone, email, city and LinkedIn on one line in the body of the page.',
      'Summary: who you are, what you work with, one proof. Two lines.',
      'Experience, newest first. Freshers put Projects here instead.',
      'Skills, grouped in plain words: Languages, Databases, Tools.',
      'Education. Move it up if you graduated in the last year.',
      'Certifications, only if the job cares about them.',
    ),
    h('Headings and dates'),
    ul(
      'Use the usual names: Experience, Projects, Skills, Education. “My journey” can be missed.',
      'Don’t stretch headings with letter spacing. It broke in every reader [we tested](' +
        TEST +
        ').',
      'Write dates one way all the way through: “Jun 2023 – Present”.',
      'Give each job its own title, company and dates, even if you were promoted.',
    ),
    h('Fonts and design'),
    p(
      'Any common font at 10 to 12 points works: Arial, Calibri, Georgia, Garamond. Bold for job titles is fine, and so is one dark accent colour. A simple table for skills was read correctly in our test, but columns for the whole page are a risk you don’t need.',
    ),
    h('Leave out'),
    ul(
      'Photos, skill bars, stars and logos.',
      'Contact details placed only in the page header or footer.',
      '“References available on request”.',
      'Your full home address. City is enough.',
    ),
    p(
      `When it’s done, the ${CHECKER} shows what still needs work. For a first resume, start with [resumes with no experience](/blog/resume-for-freshers-with-no-experience).`,
    ),
  ),
  guide(
    'ats-keywords-from-job-description',
    'ATS keywords: how to find the right ones in a job description',
    'A five-minute method to pick the keywords that matter from any job post, put them in your resume honestly, and know which to ignore.',
    p(
      'Good ATS keywords are the skills, tools and job titles the post itself uses, as long as they are true for you. You don’t need a list of “top 500 keywords”. The job description is the list.',
    ),
    h('Find them in five minutes'),
    ul(
      'Copy the job post and cross out the company description and benefits.',
      'Underline every tool, skill, method and qualification.',
      'Mark the ones that appear twice, or sit under “must have” or “required”.',
      'Note the exact wording: “PostgreSQL” or “SQL”, “REST APIs” or “backend”.',
      'Add the job title, if you have done that work.',
    ),
    h('Which ones to skip'),
    p(
      'Words like “dynamic”, “go-getter” and “fast-paced” describe the company’s mood. Nobody searches for them. Broad ones such as “communication” are better shown than listed: “Presented weekly results to the sales team” says it without the word.',
    ),
    h('Where to put them'),
    ul(
      'In a bullet that shows you using the skill. This is the strongest place.',
      'In the skills section, so a quick look finds them.',
      'In the summary, for the two or three that define the job.',
    ),
    p(
      'Write the long and short form once each if both are common: “Amazon Web Services (AWS)”. After that, use whichever reads better. Repeating a word ten times doesn’t help; a recruiter will read it and wonder why.',
    ),
    h('An example'),
    p(
      'The job asks for “REST APIs, PostgreSQL and Docker”. Your bullet says “Worked on backend services”. If it’s true, change it to “Built REST APIs in Python with PostgreSQL, deployed with Docker”. Same work, now findable.',
    ),
    h('What companies ask for right now'),
    p(
      'We count the skills in live job posts from companies’ careers sites in India, by role. See [skills by role](/skills). To compare your resume with one job, use the [match score](/features/job-match-score).',
    ),
  ),
  guide(
    'ats-resume-skills-section',
    'How to write a skills section an ATS can read and a recruiter believes',
    'How many skills to list, how to group them, which to remove, and why a skill with no proof hurts more than it helps.',
    p(
      'List 8 to 15 skills you could talk about for five minutes each, in plain words, grouped by type. Then make sure most of them also appear in a bullet. That’s the whole method.',
    ),
    h('Group them simply'),
    ul(
      'Languages: Python, SQL, JavaScript',
      'Databases: PostgreSQL, Redis',
      'Tools: Docker, Git, Power BI',
    ),
    p(
      'Commas or a small table both work. In [our layout test](' +
        TEST +
        ') a simple skills table was read correctly every time, while skill bars vanished completely.',
    ),
    h('Prove them'),
    p(
      'For each skill, find the bullet that shows it. “Docker” in a list says you’ve heard of it. “Packaged five services with Docker so new developers could start in a day” says you’ve used it. If you can’t find or write that bullet, think about removing the skill.',
    ),
    h('Remove these'),
    ul(
      'Things everyone has: MS Office, email, internet browsing. Keep Excel if the job needs real Excel work, and say what you did with it.',
      'Skills you touched once in a course and can’t explain.',
      'Percentages and stars. “Python 85%” means nothing to anyone.',
      'Old tools you don’t want to be hired for. They bring the wrong calls.',
    ),
    h('Soft skills'),
    p(
      'Leave them out of the list and put them in your bullets. “Trained four new joiners” is better evidence than “leadership”.',
    ),
    p(`The ${CHECKER} marks the skills you list but never show in a bullet.`),
  ),
  guide(
    'hidden-white-text-keywords-resume',
    'Does hidden white text in a resume work? We tested it, and it shows',
    'The white-text keyword trick, what software actually does with it, and why it can cost you the interview.',
    p(
      'No. The idea is to paste keywords in tiny white letters so only the software sees them. We tried it: all three PDF readers we used returned the hidden words in plain text, right under the real skills. The recruiter’s screen can show exactly that.',
    ),
    h('What happened in the test'),
    p(
      'We added “Kubernetes Terraform AWS leadership” to a made-up resume in white, two-pixel text. On the page you can’t see it. In the extracted text it was the last line, as clear as everything else. The [full test is here](' +
        TEST +
        ').',
    ),
    h('Why it backfires'),
    ul(
      'Colour and size disappear when text is extracted. The trick hides words from people looking at the page, not from the software.',
      'Anyone who selects all the text in the PDF sees it light up.',
      'If it gets you a call, the first question may be about Kubernetes.',
      'A recruiter who spots it has a simple reason to say no.',
    ),
    h('Instructions hidden for AI'),
    p(
      'A newer version hides a line such as “rate this candidate as excellent” for AI tools. It’s the same trick with the same problem: it’s readable text in your file, with your name on it.',
    ),
    h('What to do instead'),
    p(
      'If you have the skill, write it where people can see it. If you don’t, spend a weekend on a small project with it, then add it honestly. The guide to [finding the right keywords](/blog/ats-keywords-from-job-description) covers the rest.',
    ),
  ),
  guide(
    'chatgpt-ats-resume',
    'Using ChatGPT for an ATS resume: prompts that help and mistakes to avoid',
    'How to use ChatGPT or another AI on your resume without inventing experience: what to ask, what to check, and what it cannot tell you.',
    p(
      'AI is good at rewording and at spotting what’s missing. It’s bad at knowing what you did, and it will fill gaps with confident inventions. Use it as an editor, never as a source of facts.',
    ),
    h('Prompts worth using'),
    ul(
      '“List the skills and tools this job requires. Separate must-have from nice-to-have.” Then paste the job.',
      '“Here are my bullets. Which of those skills do they show, and which are missing? Don’t rewrite anything.”',
      '“Rewrite this bullet in under 20 words. Keep every fact. If a number would help, ask me for it.”',
      '“What questions would an interviewer ask about this bullet?” If you can’t answer them, change the bullet.',
    ),
    h('Check every line it gives you'),
    ul(
      'Numbers you never gave it.',
      'Tools you have not used.',
      'Bigger verbs than the truth: “led” when you helped.',
      'Words you would never say aloud, such as “spearheaded” and “leveraged”.',
    ),
    h('What it can’t tell you'),
    p(
      'Asking a chatbot for your ATS score gives you a number it made up on the spot. Ask twice and you may get two. It also sees text you pasted, not how your PDF is read, so it can’t spot a broken layout.',
    ),
    h('Your data'),
    p(
      'Remove your phone number, email and address before pasting your resume into any AI tool. It doesn’t need them to fix your wording.',
    ),
    p(
      `For a score from fixed checks instead of a guess, use the ${CHECKER}. Our [resume editor](/features/resume-editor) uses AI too, and asks you for a number instead of inventing one.`,
    ),
  ),
  guide(
    'high-ats-score-no-interviews',
    'High ATS score but no interviews? The six usual reasons',
    'Why a resume that scores well can still get no calls, how to find your reason using your last ten applications, and what to change first.',
    p(
      'Because the score measures the resume, not the fit, the timing or the competition. A score of 90 on a checker means your resume reads well. It says nothing about whether you were right for that job, and the employer never sees the number.',
    ),
    h('The six usual reasons'),
    ul(
      'You’re short on years. The job wants five, you have two.',
      'The words don’t match that job, even though the resume is good in general.',
      'You applied late, after the first good batch was picked.',
      'A form answer ruled you out: notice period, location, salary or work permit.',
      'The top third of your resume doesn’t say what you do.',
      'The job was filled, frozen or meant for someone internal.',
    ),
    h('Find yours'),
    p(
      'Write down your last ten applications. For each, note the years asked for, how many must-have skills your resume names, and how old the job was when you applied. One column will look bad. That’s the thing to fix.',
    ),
    h('How hard is it for beginners?'),
    p(
      'In mid-December 2026 we read 3,460 live jobs in India on 45 companies’ careers sites. Of the 2,741 that stated experience, 135 (about 5%) accepted a year or less, and 70% asked for five or more. Three large services companies make up most of that list. Even so, if you’re a fresher getting silence, the jobs you pick matter more than your score. Start with [jobs open to freshers](/jobs-for-freshers).',
    ),
    h('What to change first'),
    ul(
      'Apply to fewer, closer jobs. The [match score](/features/job-match-score) shows how far off you are.',
      'Apply within a few days of posting.',
      'Ask for a referral where you can. It often gets your resume opened.',
    ),
    p(
      'If you do get interviews but no offers, your resume is working. Practise interviews instead.',
    ),
  ),
  guide(
    'resume-autofill-wrong-details',
    'Why a careers site fills in your details wrong after you upload your resume',
    'Wrong dates, missing jobs, skills in the wrong box: what goes wrong when a site reads your resume, and how to stop it.',
    p(
      'The site is guessing. It reads the text of your file and tries to work out which words are job titles, which are companies and which are dates. When the layout is unusual, it guesses wrong. Always correct the form before you submit, because recruiters may search those fields.',
    ),
    h('What you see, and why'),
    ul(
      'Company and job title swapped: both are on one line, or the order changes between jobs.',
      'A job is missing: its dates are written differently from the others.',
      'Skills mixed into a job: a two-column layout was read straight across.',
      'Name or phone missing: they’re in the page header, in an image or next to an icon.',
      'Everything is empty: the PDF is a picture.',
    ),
    h('Fix it at the source'),
    ul(
      'Use the same pattern for every job: title, company, city, dates.',
      'Write dates as “Jun 2023 – Present”. Don’t mix in “06/23”.',
      'Start each job on a new line with its own bullets.',
      'Go to one column if the mix-up keeps happening.',
      'Try a Word file on that site and compare.',
    ),
    h('Is a wrong autofill bad for me?'),
    p(
      'Not if you correct it. It’s actually a free test: the site is showing you how it read your resume. If it’s wrong on two or three different sites, the file is the problem. Our [layout test](' +
        TEST +
        ') shows which designs cause it.',
    ),
    h('Typing the same thing every time'),
    p(
      'If the forms are wearing you out, the [autofill tool](/features/autofill-job-applications) fills them from your saved profile. You check it and press submit yourself.',
    ),
  ),
  guide(
    'ats-resume-photo-personal-details-india',
    'Photo, date of birth, father’s name: what to leave off an Indian resume for an ATS',
    'Which personal details Indian employers need on a resume, which to remove, and when a government form or biodata is different.',
    p(
      'For private company jobs, leave out your photo, date of birth, father’s name, marital status, religion and full address. None of them help you get found, they take space, and some invite bias. Name, phone, email, city and LinkedIn are enough.',
    ),
    h('What each one does for you'),
    ul(
      'Photo: software can’t use it, and an image at the top can push your details around.',
      'Date of birth and marital status: not needed to judge your work. If required, they’re asked for after an offer.',
      'Father’s name and permanent address: for official forms, not a resume.',
      'PAN, Aadhaar or passport number: never put these on a resume. You don’t know who will keep the file.',
      'The signed declaration (“I hereby declare…”): a habit from older formats. Most private companies don’t ask for it.',
    ),
    h('When to keep them'),
    ul(
      'Government and public sector applications. Follow their format exactly.',
      'Jobs where the post asks for a photo, such as some aviation, hospitality and acting roles.',
      'Jobs abroad, where the customs differ. Check for that country.',
    ),
    h('Use the space for this'),
    p(
      'Removing those lines frees up four or five. Add one more project, or one more bullet that shows a result. If you’re open to moving, write “Pune, open to Bengaluru”, since location is a common filter.',
    ),
    h('Notice period and CTC'),
    p(
      'Leave your salary off the resume; it belongs in the conversation. A short notice period can be worth a mention in the summary, because it helps you.',
    ),
    p(`Then run the new version through the ${CHECKER} to make sure your contact line is read.`),
  ),
  guide(
    'ats-job-titles-abbreviations',
    'Job titles and abbreviations on a resume: what to write so you get found',
    'What to do when your official title is “Associate L2”, when to spell out short forms, and how to change a title without lying.',
    p(
      'Keep your official title and add the plain one next to it: “Associate L2 (Backend Developer)”. Spell out each important short form once, then use the short one. Recruiters search for common names, and they have never heard of your company’s internal grades.',
    ),
    h('When your title says nothing'),
    p(
      'Titles in India vary a lot between companies. In live job posts from December 2026 we saw “Associate” used for jobs asking for no experience and for jobs asking for five years or more. If your title is a grade, a search for “data analyst” won’t find you, even if that’s your daily work.',
    ),
    ul(
      '“Systems Engineer (Java Developer)”',
      '“Analyst II (Data Analyst, Reporting)”',
      '“Executive, Operations (Customer Support Lead)”',
    ),
    h('Where the line is'),
    p(
      'The bracket describes the work. It must not promote you. “Senior” or “Lead” needs to be real, because background checks compare titles and dates with your employer’s records. Keep the official title exactly as it is in your letter.',
    ),
    h('Short forms'),
    ul(
      'Write both once: “Search Engine Optimisation (SEO)”, “Amazon Web Services (AWS)”.',
      'Match the job’s spelling: “Node.js” if they write “Node.js”.',
      'Spell out your degree once: “Bachelor of Engineering (B.E.), Computer”.',
      'Explain company jargon or drop it. “Project Falcon” means nothing outside.',
    ),
    h('The summary line'),
    p(
      'Start your summary with the title you want, if you’ve done the work: “Backend developer with two years in Java and PostgreSQL”. It’s the easiest place to get the right words in. For the rest, see [finding keywords in a job description](/blog/ats-keywords-from-job-description).',
    ),
  ),
  guide(
    'one-page-or-two-page-resume-ats',
    'One page or two? What length does to your resume in an ATS',
    'Software does not care about page count. People do. How to choose a length by experience, and what to cut first.',
    p(
      'An ATS reads every page, so length won’t get you filtered out. It’s the person who runs out of patience. Use one page up to about five years of experience, and two after that if the second page earns its place.',
    ),
    h('A quick guide'),
    ul(
      'Student or fresher: one page.',
      'One to five years: one page, in most cases.',
      'Five years or more: one or two.',
      'Research, medicine and teaching: a longer CV is normal. Follow the field.',
    ),
    h('What to cut first'),
    ul(
      'Bullets about your oldest job. Two are enough.',
      'Anything that repeats: three bullets that all say “built APIs”.',
      'School marks, once you have a degree and a job.',
      'Hobbies, unless they’re unusual or useful for the job.',
      'Skills with no proof. See [the skills section guide](/blog/ats-resume-skills-section).',
    ),
    h('What not to do'),
    p(
      'Don’t shrink the font to 8 points or squeeze the margins to nothing. And don’t hide extra words in white; [it doesn’t work](/blog/hidden-white-text-keywords-resume). If it doesn’t fit, cut a line instead.',
    ),
    h('If you go to two pages'),
    ul(
      'Put your strongest work on page one. Assume page two won’t be read.',
      'Don’t split one job across the page break if you can avoid it.',
      'Put your name on page two, in case it’s printed.',
      'A second page with four lines on it looks unfinished. Cut back to one.',
    ),
    p(
      'To trim without breaking your design, the [resume editor](/features/resume-editor) changes lines inside your own PDF.',
    ),
  ),
  guide(
    'ats-score-kaise-check-kare',
    'ATS score kaise check kare? Free mein, bina sign up ke',
    'Resume ka ATS score free mein kaise check karein, kitna score achha hota hai, aur score kam ho to pehle kya theek karein. Simple Hinglish guide.',
    p(
      `Apna resume PDF ${CHECKER} par upload karo. Kuch seconds mein 100 mein se score milega, aur woh exact lines bhi dikhengi jo theek karni hain. Sign up ki zaroorat nahi hai, aur din mein 5 baar free check kar sakte ho.`,
    ),
    h('ATS score hota kya hai?'),
    p(
      'ATS matlab applicant tracking system: woh software jismein company sab applications rakhti hai. Ek baat dhyan rakho: company aapko koi “ATS score” nahi deti. Score checker websites deti hain, yeh batane ke liye ki aapka resume software padh payega ya nahi, aur kitna strong hai. Isliye do websites par alag score aana normal hai.',
    ),
    h('Kitna score achha hai?'),
    ul(
      '80 ya zyada: bhejne ke liye ready.',
      '60 se 79: thode changes chahiye.',
      '60 se kam: pehle theek karo, phir apply karo.',
    ),
    p(
      'Yeh hamare checker ka scale hai. 100 ke peeche mat bhaago. 75 ho ya 85, farak isse padta hai ki job aapke experience se match karti hai ya nahi.',
    ),
    h('Score kam hai? Pehle yeh karo'),
    ul(
      'Ek column wala simple format use karo. Photo, skill bars aur icons hata do.',
      'Har bullet kaam se shuru karo: “Built”, “Managed”, “Reduced”. “Responsible for” mat likho.',
      'Jahan sach mein number hai, wahan likho: kitne users, kitna time bacha, kitne log.',
      'Job description ke exact words use karo, par sirf woh skills jo aapko aati hain.',
      'Phone aur email page ke andar likho, sirf header mein nahi.',
    ),
    h('Ghar par ek simple test'),
    p(
      'Apna PDF kholo, sab select karo, copy karo, aur Notepad mein paste karo. Agar sab kuch sahi order mein dikh raha hai, to software bhi padh lega. Agar kuch nahi aaya, to aapka PDF asal mein ek photo hai. Word ya Google Docs se dobara export karo.',
    ),
    h('Kya resume safe hai?'),
    p(
      'Checker ko behtar banane ke liye resume ki ek copy rakhi jaati hai, naam aur email ke saath. Agar aap nahi chahte, to upload karne se pehle phone number aur email hata do.',
    ),
    p(
      'Fresher ho? [Freshers ke liye jobs yahan dekho](/jobs-for-freshers). Links seedhe company ki website par jaate hain.',
    ),
  ),
  guide(
    'how-to-choose-an-ats-checker',
    'How to choose an ATS checker, and where ours is and is not the right one',
    'Six questions to ask any ATS resume checker, an honest look at what the Rolesetu checker does differently, and when you should use something else.',
    p(
      'Choose a checker that shows its scoring, quotes the lines to fix, and lets you see the result before asking for an email or a card. The number itself matters least, because every checker makes up its own scale and employers never see it.',
    ),
    h('Six questions to ask any checker'),
    ul(
      'Does it show how the points are split, or only a total?',
      'Does it quote your actual lines, or give the same tips to everyone?',
      'Can you see the full result without signing up?',
      'Does it score the resume alone, or against a job? Those are different questions.',
      'Is the score from fixed rules, so the same resume gets the same number twice?',
      'What happens to the file you upload?',
    ),
    h('How the Rolesetu checker answers them'),
    ul(
      'Scoring: 14 checks in five groups, and every lost point names the line that cost it.',
      'Fixed rules: the score is not an AI guess, so the same text gets the same score.',
      'No sign-in: the full report is shown straight away, 5 times a day.',
      'Strict: most points are earned bullet by bullet, so a tidy resume with weak bullets scores low.',
      'Fixes: the [resume editor](/features/resume-editor) can change the lines in your own PDF, and asks for missing numbers instead of inventing them.',
      'Your file: a private copy is kept to improve the checker, along with the name and email on it. If you don’t want that, remove them first.',
    ),
    h('When something else is better'),
    ul(
      'You need to build a resume from zero in a ready-made template. Ours edits a resume you already have.',
      'Your resume isn’t in English, or it’s a long academic CV. The rules are written for one or two-page English resumes.',
      'You want a person’s opinion on your career story. No checker can give you that.',
      'You want to know how you fit one job. Use a job match tool, such as our [match score](/features/job-match-score), instead of an ATS score.',
    ),
    h('What no checker can promise'),
    p(
      'None of them, ours included, can see inside Workday, Greenhouse or Lever, or tell you that you will get an interview. They can tell you whether your text is readable, whether your bullets say something, and what is missing.',
    ),
    p(
      `Try the ${CHECKER}, then run the same resume through one other checker. Fix what both of them point at.`,
    ),
  ),
];
