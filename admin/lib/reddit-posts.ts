/**
 * Reddit posts and replies to copy and post by hand (the Reddit page).
 *
 * In posting order: the ones with December numbers come first, and no community
 * comes up again in the next three posts. Those numbers are from our own job listings
 * first seen 10–17 December 2026. Every comment that links to us says who built it,
 * or sits under a post that does; nothing here is a made-up story.
 */
export const NUMBERS_FROM = '10–17 December 2026';

export type RedditPost = {
  id: string;
  /** One community per post: the same text in several is removed as spam. */
  subreddit: string;
  title: string;
  text: string;
  /** Our link, posted as the first comment under the post. */
  comment: string;
  /** Quotes the December numbers, so it goes out of date. */
  dated?: true;
};

export type RedditReply = {
  id: string;
  when: string;
  /** Finds recent threads this reply fits. */
  search: string;
  text: string;
};

export const REDDIT_POSTS: RedditPost[] = [
  {
    id: 'one-in-twenty',
    subreddit: 'developersIndia',
    title:
      'I went through 3,460 live job posts from Indian company career pages. Only about 1 in 20 accept a year or less of experience',
    text: `If you're a fresher wondering whether it's just you: it isn't.

These are India jobs listed on 45 companies' own careers sites in mid-December. I collect them for a job tool I'm building. 2,741 of them state how much experience they want:

- 1 year or less: 135 jobs (5%)
- 3 years or more: 2,518 jobs (92%)
- 5 years or more: 1,914 jobs (70%)

One big caveat: Accenture, Wipro and IBM are about three quarters of the list. Without those three it's 10%, so better, but not by much.

It also only covers careers sites. Campus hiring, referrals and small startups aren't in here, and that may be where most freshers actually get in.

If you got your first job in the last year or two, how did you get it?`,
    comment:
      "For anyone asking for the list: the fresher jobs are at https://rolesetu.tech/jobs-for-freshers. I built the site, so I'm biased, but browsing is free and needs no account. Each job links to the company's own page.",
    dated: true,
  },
  {
    id: 'ml-vs-analyst',
    subreddit: 'cscareerquestionsIN',
    title: '"Analyst" jobs are far more open to juniors than AI/ML jobs. The gap surprised me',
    text: `I compared job titles across live India job posts from company careers pages in mid-December (I collect them for a job tool I'm building).

Posts that accept 2 years of experience or less:

- Titles with "analyst": 34 of 124
- AI/ML and data science titles: 1 of 132
- DevOps and SRE titles: 0 of 60

"Analyst" here covers data, business and IT support analysts, so it's a mixed bag. And three services companies make up most of the data.

Still, if you're aiming for ML with no experience, an analyst role first looks like a much wider door.

Has anyone here moved from analyst to ML? How long did it take?`,
    comment:
      'I keep a page of what data analyst jobs in India are asking for right now, if it helps: https://rolesetu.tech/skills/data-analyst. My own project, free to read.',
    dated: true,
  },
  {
    id: 'salary-missing',
    subreddit: 'IndianWorkplace',
    title: 'I checked 3,460 Indian job posts for pay. Almost none of them mention it',
    text: `Out of 3,460 live India job posts on company careers pages in mid-December, I found six that mention pay in the description. Six.

I collect these for a job tool I'm building, and I searched for ₹, LPA, CTC and "salary range". Maybe I missed a few worded differently, but it won't change the picture.

So you write a resume, fill in a form, do three rounds, and then find out it's below what you earn now.

At what stage do you ask about salary? And has asking early ever cost you the job?`,
    comment:
      "The posts come from https://rolesetu.tech/jobs, which I built. It shows jobs from companies' own careers sites. I can't show you salaries nobody publishes, sadly.",
    dated: true,
  },
  {
    id: 'sap-16',
    subreddit: 'ITCareerQuestions',
    title:
      'SAP is in 16% of the Indian job posts I checked, about the same as Python. Nobody talks about it',
    text: `From 3,460 live posts on company careers pages in India in mid-December (collected for a job tool I'm building): SAP is mentioned in 539, Python in 582.

Every career thread is about Python, AI and cloud. Meanwhile there's a huge, quiet pile of SAP work.

Most of it comes from large services companies and wants experience, so it isn't an easy way in.

Anyone here working in SAP? Would you recommend it to someone starting now?`,
    comment:
      'The job list behind the count is here: https://rolesetu.tech/jobs. I built it, free to browse.',
    dated: true,
  },
  {
    id: 'bangalore-half',
    subreddit: 'bangalore',
    title:
      'Half the tech jobs I found on Indian company career pages are in Bengaluru. Only 43 of 1,779 accept freshers',
    text: `I collect live job posts from 45 companies' careers pages for a job tool I'm building. In mid-December:

- All India: 3,460
- Bengaluru: 1,779 (51%)
- Bengaluru jobs accepting a year or less of experience: 43

So the city has half the jobs and very few of them are for beginners. It's mostly large companies, so smaller startups here aren't counted.

People who moved here without a job in hand: did being in the city actually help?`,
    comment:
      'The Bengaluru list is here, with a freshers filter: https://rolesetu.tech/jobs/bengaluru. I built it, browsing is free.',
    dated: true,
  },
  {
    id: 'genai-15',
    subreddit: 'cscareerquestionsIN',
    title:
      'GenAI now shows up in 15% of the Indian job posts I checked. Python is in 17% and SQL in 10%',
    text: `I counted a few words across 3,460 live India job posts from company careers pages in mid-December. I collect them for a job tool I'm building.

- "Communication": 33%
- Python: 17%
- GenAI or LLMs: 15%
- SQL: 10%
- Java: 9%
- AWS: 8%

It's all kinds of roles, not only developer jobs, and services companies are most of the list.

What surprised me is GenAI sitting nearly level with Python.

If you're interviewing right now: do they actually ask about GenAI, or is it only in the job description?`,
    comment:
      "If you want this for one role instead of everything, I publish the skills each role asks for here: https://rolesetu.tech/skills. I built it, it's free and updates as jobs change.",
    dated: true,
  },
  {
    id: 'remote-one-percent',
    subreddit: 'IndianWorkplace',
    title:
      'Remote work is mentioned in about 1% of the Indian job posts I checked. Hybrid is in 22%',
    text: `From 3,460 live job posts on company careers pages in mid-December, which I collect for a job tool I'm building:

- Mentions hybrid: 744 (22%)
- Mentions remote or work from home: 50 (1%)

Big companies dominate this list, so startups hiring remotely are mostly missing from it.

Is your company actually checking office days, or is hybrid just a word in the offer letter?`,
    comment:
      'I built the job list these numbers come from: https://rolesetu.tech/jobs. You can browse it by city without signing up.',
    dated: true,
  },
  {
    id: 'dsa-two-percent',
    subreddit: 'developersIndia',
    title:
      'Only 2% of developer job posts I checked mention data structures. Interviews are another story',
    text: `I looked at 1,044 live developer job posts in India from company careers pages in mid-December (collected for a job tool I'm building). 18 of them mention data structures.

Agile is in 51%. "Problem solving" is in 26%.

So the job post says Agile and stakeholder management, and then round one is a graph problem.

Services companies are most of this data, so product company posts may differ.

For people who switched this year: how much of your interview matched the job description?`,
    comment:
      'Source, since someone will ask: I build https://rolesetu.tech/skills/software-engineer, which lists what software engineer job posts ask for and how often. Free, no login.',
    dated: true,
  },
  {
    id: 'hyderabad-count',
    subreddit: 'hyderabad',
    title: 'Hyderabad has the second most tech jobs in my list of Indian company career pages',
    text: `I collect live job posts from 45 large companies' careers pages for a job tool I'm building. Mid-December count by city:

- Bengaluru: 1,779
- Hyderabad: 617
- Pune: 530
- Mumbai: 380
- Chennai: 260

Some jobs list several cities, so they count more than once.

Does it feel that way on the ground? Is hiring here picking up, or is it the same few companies reposting?`,
    comment:
      "Here's the Hyderabad list if you're looking: https://rolesetu.tech/jobs/hyderabad. It's my project, free to browse, and every job links to the company's page.",
    dated: true,
  },
  {
    id: 'pune-count',
    subreddit: 'pune',
    title: '530 live tech jobs in Pune from big company career pages. Most want experience',
    text: `I collect job posts from 45 companies' careers sites for a job tool I'm building. In mid-December, 530 listed Pune. Only 31 of those asked for two years or less.

It's mostly large companies, so smaller Pune firms aren't in the count.

If you're working in IT here: which companies are genuinely hiring juniors right now? I'd like to add ones I've missed.`,
    comment:
      "The Pune jobs are here: https://rolesetu.tech/jobs/pune. I built it and it's free to browse. Tell me a company that's missing and I'll look at adding it.",
    dated: true,
  },
  {
    id: 'mumbai-count',
    subreddit: 'mumbai',
    title:
      'Looking at tech jobs in Mumbai: 380 live posts from big companies, 28 open to people with two years or less',
    text: `I collect job posts from companies' own careers sites for a job tool I'm building. Mumbai had 380 in mid-December, well behind Bengaluru's 1,779.

For people in tech who chose to stay in Mumbai: was it worth it for your career, or did you have to look outside the city eventually?`,
    comment:
      "If you're searching here, this is the Mumbai list: https://rolesetu.tech/jobs/mumbai. My own project, no account needed to browse.",
    dated: true,
  },
  {
    id: 'chennai-count',
    subreddit: 'Chennai',
    title:
      '260 live tech jobs in Chennai from big company career pages, and 16 for people with two years or less',
    text: `That's a mid-December count from 45 companies' careers sites, which I collect for a job tool I'm building. Smaller local companies aren't in it.

For those in IT here: is most junior hiring in Chennai happening through campus and referrals? The public job posts barely show any.`,
    comment:
      "The Chennai list is here: https://rolesetu.tech/jobs/chennai. I built it. Free to browse and each job links to the company's own site.",
    dated: true,
  },
  {
    id: 'kolkata-count',
    subreddit: 'kolkata',
    title: 'I found 196 live tech jobs in Kolkata on big company career pages',
    text: `It's a mid-December count from 45 companies' careers sites, collected for a job tool I'm building. Only 9 asked for two years of experience or less.

For comparison, Bengaluru had 1,779.

If you work in tech and stayed in Kolkata: what does the job market here really look like for juniors?`,
    comment:
      "Here's the Kolkata list: https://rolesetu.tech/jobs/kolkata. I built it, and it's free to browse.",
    dated: true,
  },
  {
    id: 'junior-degree',
    subreddit: 'EngineeringStudents',
    title:
      'Half of the junior job posts I checked mention a degree. For experienced roles it drops a lot',
    text: `From live India job posts on company careers pages in mid-December (I collect them for a job tool I'm building):

- Jobs asking for 2 years or less: 50% mention a degree
- All jobs: 18% mention one

So the degree matters most at the start, when you have nothing else to show, and fades after that.

For people a few years in: when was the last time anyone asked about your college or CGPA?`,
    comment:
      "If you're looking for that first job, I keep a list of ones open to freshers in India: https://rolesetu.tech/jobs-for-freshers. I built it, it's free.",
    dated: true,
  },
  {
    id: 'junior-words',
    subreddit: 'careerguidance',
    title: 'What junior job posts ask for, counted. The soft stuff beats the tech stuff',
    text: `I looked at 222 live India job posts asking for two years of experience or less (mid-December, from company careers pages, for a job tool I'm building).

- Communication: 35%
- Problem solving: 30%
- Teamwork: 17%
- Python: 15%
- SQL: 9%
- Java: 9%

It's a mix of roles, not only software.

Most beginner resumes I see described online are a wall of tech skills with nothing that shows communication or teamwork.

How would you show "good communication" on a resume without writing "good communication"?`,
    comment:
      "I publish the skills jobs ask for, by role: https://rolesetu.tech/skills. I built it, so I'm biased, but it's free and the counts come from live posts.",
    dated: true,
  },
  {
    id: 'post-length',
    subreddit: 'recruitinghell',
    title: 'The typical job post is 519 words long and still does not tell you the salary',
    text: `I counted. 3,460 live posts from company careers pages in mid-December. Median length: 519 words. The longest: 1,830.

Posts mentioning pay: 6.

1,830 words and not one of them is a number with a currency sign in front.

What's the longest job post you've read that told you nothing?`,
    comment:
      "I know this because I build a tool that reads job posts so you don't have to: https://rolesetu.tech/features/job-match-score. It pulls out the skills a job really asks for and checks them against your resume.",
    dated: true,
  },
  {
    id: 'tuesday',
    subreddit: 'jobsearchhacks',
    title: 'Jobs get posted Tuesday to Friday. Weekends are almost dead',
    text: `I checked the posting date of about 3,400 live jobs on Indian company careers pages (mid-December, one week, so treat it as a hint):

- Tuesday was the busiest day
- Monday to Friday had about 93% of posts
- Saturday and Sunday together had 7%

So if you only job hunt on Sunday night, you're reading jobs that have already been up for days. Ten minutes on weekday mornings probably beats two hours on Sunday.

Does anyone here apply on a schedule? What works for you?`,
    comment:
      'I built something for exactly this: https://rolesetu.tech/features/fresh-jobs. It lists jobs posted in the last week and sorts them by how well they fit your resume.',
    dated: true,
  },
  {
    id: 'associate-means',
    subreddit: 'IndianWorkplace',
    title: '"Associate" means nothing any more. Some of these job posts want 10 years',
    text: `Titles from live job posts on company careers pages in mid-December:

- "Associate" at a bank: minimum 5 years
- "Associate Consultant": 3 to 5 years
- "Senior Associate": 4 years
- "Associate Manager": 10 to 14 years
- "New Associate": 0 to 1 year

Same word, anywhere between a fresher and someone with a decade behind them. If you filter jobs by title, you're probably hiding ones that fit you.

What's the most misleading job title you've seen or been given?`,
    comment:
      "This is why the tool I'm building ignores the title and reads the years of experience in the post itself: https://rolesetu.tech/features/job-match-score. Biased, obviously, since I made it.",
    dated: true,
  },
  {
    id: 'agile-half',
    subreddit: 'cscareerquestionsIN',
    title: 'Agile is in 51% of developer job posts. React is in 15%. What are we even learning?',
    text: `Counted from 1,044 live developer posts in India, mid-December, from company careers pages (I collect them for a job tool I'm building):

- Agile: 51%
- Stakeholder: 42%
- Python: 22%
- Java: 21%
- SQL: 18%
- React: 15%
- Docker: 6%

Services companies are most of this list, which explains some of it.

If you had three months before a job hunt, would you spend it on one more framework, or on being able to talk about how you work with other people?`,
    comment:
      "You can see the same breakdown for full stack roles here: https://rolesetu.tech/skills/full-stack-developer. I built it, it's free, no login.",
    dated: true,
  },
  {
    id: 'indie-no-users',
    subreddit: 'indiehackers',
    title:
      '116 visits in a week, 22 from search. What I learned launching a job tool with no audience',
    text: `Real numbers from a small product, because most posts here start at $10k a month.

I build a resume and job matching tool for people in India. One week in December:

- 116 visits
- 22 from Google and Bing
- 0 from ChatGPT or any other AI

What I got wrong:

- I added features when the problem was that nobody knew the site existed.
- I went after "ATS checker", which big companies already own. Google sent that page one visitor all week.
- Of 9 sign-ups, 7 added a resume and only 1 went on to score a job. I was chasing traffic while new users were getting stuck.

If you started with no audience, what brought your first 100 real users?`,
    comment:
      "It's https://rolesetu.tech if you want to look and tell me what's confusing. Blunt feedback is welcome.",
    dated: true,
  },
  {
    id: 'cloud-azure',
    subreddit: 'ITCareerQuestions',
    title: 'Azure shows up in more Indian job posts than AWS in my data. Did not expect that',
    text: `Across 3,460 live posts on company careers pages in India in mid-December, which I collect for a job tool I'm building:

- Azure: 373
- AWS: 291
- Google Cloud: 238

Large services companies dominate the list and many of their clients run Microsoft, so that's probably why.

If you're picking a first cloud certification for jobs at big companies, would this change your choice?`,
    comment:
      'I publish the skills DevOps jobs ask for, with counts: https://rolesetu.tech/skills/devops-engineer. My own project and free to read.',
    dated: true,
  },
  {
    id: 'ats-myth',
    subreddit: 'resumes',
    title: 'There is no universal "ATS score". Here is what is worth checking instead',
    text: `You can run one resume through three checkers and get three different numbers. Each site makes up its own scoring, and employers don't see any of those numbers. I build one of these checkers, so I'm including mine.

What's worth checking:

1. Copy all the text out of your PDF into a plain text file. If it comes out jumbled or empty, software will struggle to read it too.
2. Use the job's exact words for skills you really have. A recruiter searching "PostgreSQL" may not find "Postgres".
3. Show each important skill in a bullet, not only in the skills list.
4. Put a number in a bullet when you have a real one. Don't invent it.

Treat any score as a to-do list. Nobody is rejected for getting 74 instead of 80 on a website.

Anything you'd add or disagree with?`,
    comment:
      "Mine is at https://rolesetu.tech/tools/ats-resume-checker. It's free, needs no account and shows the exact lines to fix. It does keep a copy of the resume you upload, so take your phone number out first if that bothers you.",
  },
  {
    id: 'same-form',
    subreddit: 'recruitinghell',
    title: 'Upload your resume. Now type everything in your resume.',
    text: `Then make an account with a 12-character password you'll use once.

Then pick your college from a list that doesn't have your college.

Then "How did you hear about us?" is a required field.

Then the session times out.

What's the worst application form you've actually finished?`,
    comment:
      'I build something that fills these forms from your resume: https://rolesetu.tech/features/autofill-job-applications. It never presses submit, that part is still yours.',
  },
  {
    id: 'fresher-projects',
    subreddit: 'developersIndia',
    title: 'Freshers: your project section is your experience section. Write it like one',
    text: `"Made an e-commerce website using React" could be a tutorial.

Better:

- What it does and for whom
- The part you built yourself
- One problem you hit and how you solved it
- A link that works

Two projects you can explain for ten minutes beat six you can't.

Drop your project description below and I'll tell you what I'd ask about it.`,
    comment:
      'When the resume is ready, fresher jobs from company careers pages are listed here: https://rolesetu.tech/jobs-for-freshers. I built it, free to browse.',
  },
  {
    id: 'tell-me',
    subreddit: 'interviews',
    title: '"Tell me about yourself" is not asking for your life story',
    text: `A structure that takes 60 to 90 seconds:

1. What you do now, in one line
2. One thing you've done that matters for this job
3. Why you're talking to them

Stop there. They'll ask about what interested them.

The usual mistake is starting from school and running out of time before the good part.

Share your version and let's tighten each other's.`,
    comment:
      'For step 2, choose the skill the job post repeats most. I built a tool that shows which ones your resume already proves: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'notice-90',
    subreddit: 'IndianWorkplace',
    title: 'The 90-day notice period is the most expensive line in your contract',
    text: `You find a job you like. They want someone in 30 days. Your company says 90, no buyout.

The new company "will get back to you".

Has anyone negotiated this down, either before joining or while leaving? What did you say, and did it work?`,
    comment:
      "If you're searching while serving notice, keep track of who accepted your dates. I built a free application tracker for this: https://rolesetu.tech/features/job-application-tracker",
  },
  {
    id: 'copy-paste-test',
    subreddit: 'resumes',
    title: 'The 30-second test every resume should pass before you send it',
    text: `Open your PDF. Select all. Copy. Paste it into a plain text editor.

Now read it.

- Are the lines in the right order?
- Is your email there, or did it vanish with the header?
- Did your skills turn into one long run-on line?
- Is anything missing because it was an image or an icon?

If it's a mess, the software reading it probably sees a mess too. Two-column designs and text boxes are the usual cause.

What did yours look like?`,
    comment:
      'I built a free checker that does this test and a few more, and shows you the lines to fix: https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'entry-level-5',
    subreddit: 'recruitinghell',
    title: 'Entry level position. Requirements: 5 years of experience.',
    text: `Also required: experience with a tool that came out two years ago, a "passion for excellence", and availability on weekends.

Pay: "competitive".

Post the worst "entry level" requirement you've seen.`,
    comment:
      "The tool I build shows how far off a job's years of experience are from yours before you waste an evening on it: https://rolesetu.tech/features/job-match-score",
  },
  {
    id: 'service-to-product',
    subreddit: 'developersIndia',
    title: 'Moving from a service company to a product company: what actually made the difference?',
    text: `The advice online is always "do DSA", but people who made the jump often mention other things: a referral, a project they could explain in depth, changing how their work was described, or just timing.

If you switched:

- How long did it take?
- What did you change that worked?
- What was a waste of time?

It would help a lot of people reading this.`,
    comment:
      "One thing that helps is wording: client work often hides real skills. I built a tool that shows which of a job's skills your resume already proves: https://rolesetu.tech/features/job-match-score",
  },
  {
    id: 'linkedin-vs-site',
    subreddit: 'jobsearchhacks',
    title: 'Found a job on a job board? Apply on the company website instead',
    text: `Why it's worth the extra five minutes:

- The company site shows whether the job is still open
- You avoid reposts and old listings
- Your application goes straight into their system

Use job boards to find jobs and the company site to apply.

Anyone compared the two? Did one get more replies?`,
    comment:
      "I built a job list that only reads companies' own careers pages, so the link always goes to the source: https://rolesetu.tech/jobs. India only for now.",
  },
  {
    id: 'weakness',
    subreddit: 'interviews',
    title: '"I am a perfectionist" is the weakness answer everyone has heard',
    text: `What tends to work better: something real, small, and already being fixed.

"I used to start coding before asking enough questions. Now I write down what I think the task is and check it first."

It's honest, it isn't fatal for the job, and it shows you learn.

What's yours, and how did it land?`,
    comment:
      'Interviewers also pick at gaps between your resume and the job, so know them beforehand. I built a free tool that lists them: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'bullet-rewrite',
    subreddit: 'resumes',
    title: '"Responsible for" is the weakest way to start a bullet. A quick fix',
    text: `Compare:

- Responsible for maintaining the reporting system
- Rebuilt the monthly sales report so it runs in minutes instead of a day

The first says what you were supposed to do. The second says what changed because you were there.

Formula: verb + what you did + what got better. If you have a true number, use it. If you don't, say what people could do afterwards that they couldn't before.

Paste one weak bullet below and let's fix each other's.`,
    comment:
      "If you'd rather check the whole resume at once, I built a free tool that points at weak bullets line by line: https://rolesetu.tech/tools/ats-resume-checker",
  },
  {
    id: 'we-regret',
    subreddit: 'recruitinghell',
    title: '"We were impressed by your profile" is the first line of every rejection',
    text: `If you were impressed, we wouldn't be having this email.

The full set so far:

- "We've decided to move forward with other candidates"
- "We'll keep your resume on file"
- "We encourage you to apply again"
- Nothing. Just nothing.

Honestly, which is worse: the copy-paste rejection or the silence?`,
    comment:
      "I made a tracker that reads application emails and marks these for you, so at least you don't have to open them twice: https://rolesetu.tech/features/job-email-tracker. It only gets read access to Gmail.",
  },
  {
    id: 'job-search-routine',
    subreddit: 'jobsearch',
    title: 'A job search routine you can keep up for three months',
    text: `- Weekday mornings: 20 minutes on new posts, pick two
- Same day: adjust the top of the resume and apply
- Twice a week: message one person at a company you like
- Friday: update your list and chase anything older than ten days
- Weekend: off

Two good applications a day is 40 a month. That beats 200 in one panicked weekend.

What does your week look like?`,
    comment:
      'For the 20 minutes in the morning, I built a list of fresh jobs sorted by how well they fit your resume: https://rolesetu.tech/features/fresh-jobs',
  },
  {
    id: 'hr-call',
    subreddit: 'IndianWorkplace',
    title: '"What is your current CTC?" before they have told you what the job is',
    text: `No job description. No company name. No range. But they'd like your current CTC, expected CTC, notice period, and whether the difference is negotiable.

How do you answer this one? Do you give a number, ask for the range, or dodge?`,
    comment:
      'I built saved answers into my tool because every form asks these same five questions: https://rolesetu.tech/features/autofill-job-applications. What you say is still up to you.',
  },
  {
    id: 'job-tracker-sheet',
    subreddit: 'jobsearchhacks',
    title: 'The five columns your job search spreadsheet needs',
    text: `Most trackers have fifteen columns and get abandoned in a week. These five are enough:

1. Company and role
2. Date applied
3. Where you applied, with the link
4. Who you spoke to
5. Next step and date

Save the job description too. It disappears, and you'll want it before the interview.

What's in yours that you actually use?`,
    comment:
      "If you don't want to keep a sheet, I built a tracker that adds jobs when you apply and updates from your email: https://rolesetu.tech/features/job-application-tracker",
  },
  {
    id: 'no-numbers',
    subreddit: 'resumes',
    title:
      '"Add numbers to your resume" is hard advice when your job had no numbers. What to write instead',
    text: `Not every job comes with a percentage. Don't make one up; it falls apart at the first follow-up question.

Things you can usually say honestly:

- How many: people, shops, tickets, pages, students
- How often: daily, weekly, every release
- How big: team size, budget, number of users
- Before and after in words: "used to be done by hand"
- Who used it: "used by the whole finance team"

What kind of job are you struggling to put into numbers?`,
    comment:
      'The resume editor I built asks you for the number instead of inventing one, because made-up metrics are the worst thing AI does to resumes: https://rolesetu.tech/features/resume-editor',
  },
  {
    id: 'ghost-after-final',
    subreddit: 'recruitinghell',
    title: 'Five rounds, a take-home project, a "culture chat", then silence',
    text: `Not a no. Not a maybe. Just a recruiter whose last message was "you'll hear from us by Friday", and no mention of which Friday.

How long do you wait after a final round before you treat it as a no?`,
    comment:
      'Worth applying elsewhere until something is signed. I built a tracker that shows which applications need a follow-up: https://rolesetu.tech/features/job-application-tracker',
  },
  {
    id: 'questions-for-us',
    subreddit: 'interviews',
    title: '"Do you have any questions for us?" Good ones to keep in your pocket',
    text: `- What would I be working on in the first three months?
- What happened to the last person in this role?
- How do you decide what's urgent?
- What do people here complain about?
- What would make you say in six months that hiring me was a good idea?

The second one gets the most interesting pauses.

Which question told you the most about a company?`,
    comment:
      'It helps to have the saved job in front of you when you pick. I built a tracker that keeps them: https://rolesetu.tech/features/job-application-tracker',
  },
  {
    id: 'cgpa',
    subreddit: 'EngineeringStudents',
    title: 'Low CGPA: where it matters, where it does not, and what to do about it',
    text: `Where it matters: campus drives with a cut-off, some large recruiters, and higher studies.

Where it matters less: referrals, smaller companies, and any job after the first one.

What you can do now:

- Put projects above education on your resume
- Leave the CGPA off if it isn't asked for, and answer honestly if it is
- Get one internship or real piece of work

Seniors with a low CGPA: where did you end up?`,
    comment:
      'To see how your resume reads with projects at the top, I built a free checker: https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'first-offer',
    subreddit: 'developersIndia',
    title: 'First offer is low. Do you take it?',
    text: `For taking it: experience is the hardest thing to get, and the second job is much easier to find.

Against: the next company may base its offer on this one, and a bond can trap you.

Two things to check before deciding: is there a bond, and will you do real work or sit on the bench?

What did you do, and how did it turn out two years later?`,
    comment:
      "While you decide, it's worth seeing what else is open. I built a list of fresher jobs from company careers pages: https://rolesetu.tech/jobs-for-freshers",
  },
  {
    id: 'two-page',
    subreddit: 'resumes',
    title: 'One page or two? A simple way to decide',
    text: `Under about five years of experience: one page is usually enough. If it doesn't fit, the problem is often old or weak bullets, not the page limit.

More than that: two pages is fine, as long as the first page could stand alone.

The test: cover page two with your hand. Would you still get the call? If not, something important is in the wrong place.

What did you cut that you were scared to cut?`,
    comment:
      'I built a resume editor that lets you trim lines in your own PDF and keeps the design: https://rolesetu.tech/features/resume-editor. Free to start.',
  },
  {
    id: 'career-30',
    subreddit: 'careeradvice',
    title: 'Changing careers at 30: what transfers more than you think',
    text: `- Explaining things to people who don't care yet
- Handling someone who's upset
- Finishing something boring on time
- Knowing when to ask for help

Put those next to one piece of proof in the new field and you're not starting from zero.

If you switched late, what helped, and what did you overestimate?`,
    comment:
      'A way to see what transfers: compare your current resume with a job in the new field. I built a free tool for that: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'tailor-10min',
    subreddit: 'jobsearch',
    title: 'How to adjust your resume for a job in ten minutes',
    text: `1. Read the post and write down the five things it repeats
2. Check each one is on your resume, in the same words
3. Move the two best-matching bullets to the top of your latest job
4. Change the summary line to match the role
5. Save it with the company name

Don't rewrite everything, and never add what you haven't done.

Do you adjust for every job or only the ones you really want?`,
    comment:
      "I built a tool that does steps 1 and 2 for you and edits your own PDF: https://rolesetu.tech/features/resume-keyword-match. You tick what's true and it never adds skills by itself.",
  },
  {
    id: 'one-way-video',
    subreddit: 'recruitinghell',
    title: 'Recording yourself answering questions to nobody is not an interview',
    text: `A countdown, a webcam, and your own face looking back at you while you explain your biggest weakness to a progress bar.

You can't ask anything. You can't tell if anyone will ever watch it.

Do you do these, or do you drop out when you get one?`,
    comment:
      'If you do one, prepare from the job post itself. I built a free tool that shows which skills a job asks for and which ones your resume already proves: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'naukri-calls',
    subreddit: 'IndianWorkplace',
    title: 'Why do recruiters call you for a city you did not pick and a skill you do not have?',
    text: `It's usually keyword search. One word somewhere in your profile matches, and you get the call.

Things worth trying:

- Remove old skills you don't want work in
- Put your preferred city in the headline, not only in settings
- Write the role you want as your title, not the one you have

What cleaned up your calls? Or has anything?`,
    comment:
      "The same thing works in reverse: the right words bring the right calls. I built a free check for what a recruiter's search would find on your resume: https://rolesetu.tech/tools/ats-resume-checker",
  },
  {
    id: 'skills-section',
    subreddit: 'resumes',
    title: 'Your skills section is probably too long',
    text: `Thirty skills in a row tells a reader you've heard of thirty things.

Try this: for each skill, find the bullet that proves it. No bullet? Either write one or drop the skill.

You end up with ten skills you can talk about, and an interview that doesn't wander into something you touched once.

How many did you have before, and how many would survive this?`,
    comment:
      'I built a free checker that marks skills which are only listed and never shown in a bullet: https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'layoff-gap',
    subreddit: 'careerguidance',
    title: 'How to explain a gap on your resume without a speech',
    text: `One line, then move on:

- "Took time off for family, now back full time"
- "My team was cut in March. I've been doing X since"
- "Health reasons, fully resolved"

Then talk about the job. The longer the explanation, the bigger the gap sounds.

On the resume itself, years without months is common, but have an honest answer ready if they ask.

What did you say, and how did they react?`,
    comment:
      "If you're restarting a search, begin with jobs that really fit. I built a free tool that shows your match with a job and what's missing: https://rolesetu.tech/features/job-match-score",
  },
  {
    id: 'save-jd',
    subreddit: 'jobsearchhacks',
    title: 'Save the job description before you apply. Every time',
    text: `The post often comes down before your interview. Then you're preparing from memory for a job you read about three weeks ago.

Copy the text into a note with the company name and date. Ten seconds.

Before the interview, read it again and prepare one example for each thing it asks for.

What else do you save?`,
    comment:
      'The tracker I built keeps each job with your match score: https://rolesetu.tech/features/job-application-tracker',
  },
  {
    id: '100-apps',
    subreddit: 'jobs',
    title: '100 applications and no replies usually means one of three things',
    text: `1. **You're applying to jobs that don't fit.** Check the years of experience on your last ten. Were they close?
2. **Your resume isn't saying it.** You have the skill, but in different words, or buried on page two.
3. **You're late.** The job had been open for weeks.

Work out which one before you send the next hundred. If you get interviews but no offers, it's none of these, and your resume is fine.

Which one do you think is yours?`,
    comment:
      'For the first two, I built a free check: paste a job and it shows which skills match your resume and how far off the years are. https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'dont-know',
    subreddit: 'interviews',
    title: 'What to say when you do not know the answer in a technical interview',
    text: `Silence is the worst option. Bluffing is second.

Try: "I haven't used that. Here's how I'd work it out", then think out loud. Say what you'd check first and what it reminds you of.

Many interviewers care more about this part than the answer.

Have you ever passed after saying "I don't know"?`,
    comment:
      "It helps to know which of the job's skills you're weakest on before you walk in. I built a free tool that shows you: https://rolesetu.tech/features/job-match-score",
  },
  {
    id: 'final-year-plan',
    subreddit: 'EngineeringStudents',
    title: 'Final year and no placement yet? A plan for the next eight weeks',
    text: `- Weeks 1 and 2: one page resume, two projects you can explain, working links
- Weeks 3 and 4: list 40 companies and check their careers pages
- Weeks 5 to 8: apply to five well-matched jobs a week and message two people at each company

The messages matter more than the applications.

What would you change? Anyone who got placed off campus, what got you in?`,
    comment:
      'For the careers page part, I built a list of jobs open to freshers in India, straight from company sites: https://rolesetu.tech/jobs-for-freshers',
  },
  {
    id: 'leetcode-enough',
    subreddit: 'csMajors',
    title: 'When do you stop grinding LeetCode and start applying?',
    text: `A common trap: "I'll apply after 300 problems." Then it's 400.

Applying is also practice. The first few interviews are usually rough no matter how many problems you've done, so get them out of the way with companies you care less about.

When did you start applying, and do you think it was too early or too late?`,
    comment:
      "If you're picking which jobs to start with, I built a free tool that shows how well you match each one: https://rolesetu.tech/features/job-match-score",
  },
  {
    id: 'bench',
    subreddit: 'developersIndia',
    title: 'On the bench: how do you use the time without losing your mind?',
    text: `Ideas that don't need anyone's permission:

- Automate something annoying for a team near you
- Learn the one tool your next project will need
- Write down everything you did on your last project before you forget it
- Update your resume now, while you're calm

How long was your longest bench, and what did you do?`,
    comment:
      'For the resume part, I built an editor that changes your own PDF and keeps the design: https://rolesetu.tech/features/resume-editor',
  },
  {
    id: 'ask-raise',
    subreddit: 'careeradvice',
    title: 'Asking for a raise: bring a list, not a feeling',
    text: `"I feel underpaid" is easy to delay. This is harder to:

- Three things you did that saved time or made money
- What you've taken on since your pay was last set
- The number you want

Then stop talking and let them answer.

What did you say that worked? And if it was a no, what did you do next?`,
    comment:
      'That same list is most of your next resume. When you want to see how it reads, I built a free checker: https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'under-review',
    subreddit: 'jobsearch',
    title: 'What "under review" really means (as far as anyone can tell)',
    text: `It might be:

- A person is reading it
- Nobody has opened it
- The job was filled and nobody closed it
- It's just the default label

Two weeks with no change usually means keep moving.

People who work in recruiting: what does it mean in your system?`,
    comment:
      "I built something that reads the emails companies send and updates your list, so you don't have to check portals: https://rolesetu.tech/features/job-email-tracker. Read-only access.",
  },
  {
    id: 'side-project',
    subreddit: 'SideProject',
    title: 'I built a free tool that shows how well your resume fits a job, skill by skill',
    text: `Lots of people apply to dozens of jobs without knowing which ones they had a real chance at.

So I built Rolesetu. You add your resume once, then for any job it:

- gives a score out of 100, with every skill marked strong, partial or missing
- shows which part of your resume each verdict came from
- tells you plainly if the job wants more years than you have
- helps you add the job's keywords to your own PDF, only the ones you confirm are true
- fills in application forms, but never presses submit

The score is arithmetic, not an AI guess, so you can check it line by line.

It's just me building it, mostly for job seekers in India. The main features are free, and there's a paid plan for heavier AI use.

Is a score out of 100 helpful, or does it just make people anxious?`,
    comment:
      "Link: https://rolesetu.tech. If something confuses you in the first minute, that's the feedback I want most.",
  },
  {
    id: 'easy-apply',
    subreddit: 'recruitinghell',
    title: '"Easy Apply" that opens a 9-page form',
    text: `Page 1: your name.
Page 4: your name again.
Page 7: upload the resume you uploaded on page 2.
Page 9: "Why do you want to work here?"

By page 9 I don't think anybody does.

What's the most pointless question you've been asked on an application form?`,
    comment:
      'I build a browser extension that fills the repeated parts and leaves the submit button to you: https://rolesetu.tech/features/job-search-extension',
  },
  {
    id: 'same-words',
    subreddit: 'resumes',
    title:
      'If the job says "stakeholder management" and your resume says "worked with clients", you may be invisible',
    text: `Recruiters often search a database by keyword. If your resume describes the same work in different words, the search can miss you.

Easy fix, no lying involved:

1. Read the job post and mark the skills it repeats
2. Find where you've really done each one
3. Use their wording for it

If you haven't done it, leave it out. This is about translation, not decoration.

Do you change your resume per job, or send the same one everywhere?`,
    comment:
      "I made a tool that finds these mismatches and puts the job's wording into your own PDF, only for skills you confirm are true: https://rolesetu.tech/features/resume-keyword-match",
  },
  {
    id: 'apply-60',
    subreddit: 'careerguidance',
    title: 'Should you apply when you only meet 60% of the requirements?',
    text: `Usually yes, with two exceptions.

Don't bother when:

- You're far short on years (they want 8, you have 2)
- You're missing the one skill the whole job is about

Go for it when the gaps are nice-to-haves, tools you could learn in weeks, or a degree "or equivalent".

Job posts are often a wish list. Where do you draw your line?`,
    comment:
      'I built a tool that splits a job into must-haves and nice-to-haves and shows where you stand: https://rolesetu.tech/features/job-match-score. Checking jobs is free.',
  },
  {
    id: 'early-apply',
    subreddit: 'jobsearchhacks',
    title: 'Applying early matters more than applying perfectly',
    text: `Recruiters often start reading when the first good batch comes in. If you're number 400, your perfect resume may never be opened.

A routine that keeps you early:

- One good base resume per type of role
- Check new posts on weekday mornings
- Change only the top third of the resume for each job
- Send it the same day

How old is too old for you? I'd skip anything over two weeks unless I had a referral.`,
    comment:
      'I built a list of jobs posted in the last seven days, matched to your resume, for exactly this: https://rolesetu.tech/features/fresh-jobs',
  },
  {
    id: 'fake-jobs',
    subreddit: 'jobs',
    title: 'How to spot a fake job offer in under a minute',
    text: `Walk away if:

- They ask for money, for anything: training, a laptop, "verification"
- The offer comes without a real interview
- The email is from a free address, or a domain that's one letter off
- The job isn't on the company's own careers page
- They want your bank details or ID before an offer letter

The careers page check is the quickest. If a big company is hiring, it's on their site.

Have you run into one? What gave it away?`,
    comment:
      "That's why the job list I build reads only companies' own careers pages and links straight to them: https://rolesetu.tech/jobs",
  },
  {
    id: 'follow-up-mail',
    subreddit: 'interviews',
    title: 'A follow-up email after an interview that does not sound desperate',
    text: `"Hi [name], thanks for your time today. I enjoyed talking about [specific thing]. One thing I didn't mention: [useful detail]. Happy to share more if it helps. You mentioned a decision by [date], so I'll check in then."

Short, specific, and it gives you a reason to write again.

Do you send these? Has anyone ever told you it helped?`,
    comment:
      'The hard part is remembering who to follow up with and when. I built a tracker for that: https://rolesetu.tech/features/job-application-tracker',
  },
  {
    id: 'club-work',
    subreddit: 'EngineeringStudents',
    title: 'Your college fest work belongs on your resume. Just not the way you wrote it',
    text: `"Volunteer, Tech Fest" says nothing.

"Handled registration for 600 people and ran a team of 8" says you can organise things under pressure.

Use your real numbers. If you don't remember them, ask the person who does.

What have you done in college that you think doesn't count? Post it and let's see if it does.`,
    comment:
      'The resume editor I built can help reword a line like that, and it asks you for the number instead of making one up: https://rolesetu.tech/features/resume-editor',
  },
  {
    id: 'github-empty',
    subreddit: 'csMajors',
    title: 'Does anyone actually look at your GitHub?',
    text: `My guess: rarely before the interview, sometimes during it.

If someone does look, they see your pinned repos and the first one's README. So:

- Pin two or three you can explain
- Write what it does in the first line
- Add a screenshot or live link

Green squares don't matter much.

Interviewers here: do you click the link?`,
    comment:
      "Do check that the link on your resume survives as text, since icons often don't. I built a free checker that catches this: https://rolesetu.tech/tools/ats-resume-checker",
  },
  {
    id: 'switch-hike',
    subreddit: 'developersIndia',
    title: 'Switching jobs for a bigger salary: what do you check besides the number?',
    text: `A bigger CTC can hide:

- Variable pay that never pays in full
- A joining bonus with a clawback
- A longer commute, or five days in office
- A 90-day notice period that makes the next move harder

What did you miss in an offer that you always check now?`,
    comment:
      'When comparing offers it helps to have every application in one place. I built a tracker for it: https://rolesetu.tech/features/job-application-tracker',
  },
  {
    id: 'testing-career',
    subreddit: 'cscareerquestionsIN',
    title: 'Is manual testing still a good way into IT?',
    text: `It gets you in the door. The worry is getting stuck there.

People who got out usually did one of these:

- Learned automation on the job, starting with the dullest test
- Moved sideways into support, DevOps or business analysis
- Became the person who knows the product best

If you started in testing, where are you now?`,
    comment:
      "Here's what QA jobs in India are asking for at the moment, with counts: https://rolesetu.tech/skills/qa-engineer. I built that page.",
  },
  {
    id: 'cert-worth',
    subreddit: 'ITCareerQuestions',
    title: 'Which certification actually changed something for you?',
    text: `Not which one you have. Which one got you a call, a raise or a project you wouldn't have got otherwise?

They seem to help most when you're changing fields or working for a partner company that needs certified people, and least when you already have the experience.

Which was worth the money, and which wasn't?`,
    comment:
      "If you're picking one, look at what the jobs you want ask for first. I keep counts for security roles here: https://rolesetu.tech/skills/security-engineer",
  },
  {
    id: 'two-offers',
    subreddit: 'careeradvice',
    title: 'Two offers: one pays more, one teaches more. How did you choose?',
    text: `One way to decide: imagine looking for your next job in two years. Which of these gives you a better story and better people to call?

That said, rent is real, and "you'll learn a lot" is sometimes code for "we pay badly".

What did you pick, and do you regret it?`,
    comment:
      'It helps to have both offers and their dates in one place. I built a free tracker for job applications: https://rolesetu.tech/features/job-application-tracker',
  },
  {
    id: 'quality-quantity',
    subreddit: 'jobsearch',
    title: 'Mass applying or picking carefully? Share your real numbers',
    text: `There are two camps: 300 applications and hope, or 30 careful ones with referrals.

Post yours:

- How many you sent
- How many replied
- How many interviews
- Referral or cold

I think the numbers will say more than any advice here.`,
    comment:
      "If you don't know your numbers, I built a tracker that counts them for you: https://rolesetu.tech/features/job-application-tracker",
  },
  {
    id: 'wfh-return',
    subreddit: 'IndianWorkplace',
    title: 'Back to office five days a week. Did anyone actually quit over it?',
    text: `Plenty of people say they would. Fewer seem to do it when the commute is two hours but the job market is slow.

If you left: did you find something better? If you stayed: what made it bearable?`,
    comment:
      "If you're looking around, I built a list of current openings by city so you can at least pick a shorter commute: https://rolesetu.tech/jobs",
  },
  {
    id: 'side-ext',
    subreddit: 'SideProject',
    title: 'A browser extension that puts your match score next to the Apply button',
    text: `I'm building this for people applying to jobs on LinkedIn, Naukri and Indeed.

Open a job and it shows how well your resume fits, which skills are missing, and whether you have the years they want. It can also fill the application form, and you press submit yourself.

Nothing loads until it finds a job on the page, because I didn't want to slow down browsing.

Would you want the score on the search results too, or is that too much?`,
    comment:
      "It's here: https://rolesetu.tech/features/job-search-extension. Free, and it works in Chrome, Edge and Brave. Tell me which job site I should support next.",
  },
  {
    id: 'beta-first-min',
    subreddit: 'alphaandbetausers',
    title: 'Looking for testers: can you tell what this does in the first minute?',
    text: `I'm building a tool for job seekers in India. Most people add their resume and then stop, and I want to find out why.

What I'd like you to do:

1. Open the site and say out loud what you think it does
2. Add a resume (a fake one is fine)
3. Tell me where you got stuck or bored

Be as blunt as you like. Happy to test yours in return.`,
    comment:
      'Link: https://rolesetu.tech. Even "I closed it after ten seconds because..." helps a lot.',
  },
  {
    id: 'indie-free',
    subreddit: 'indiehackers',
    title: 'Job seekers are the hardest people to charge. How would you price this?',
    text: `They need help most when they have the least money, and if the product works, they leave.

I build a job search tool. The main parts are free, and there's a ₹199 a month plan for people who use a lot of AI.

Options I'm thinking about:

- Keep it as is
- One-time payment for a month of searching
- Free for job seekers, paid for colleges

Has anyone built for customers who leave when you succeed? What worked?`,
    comment: 'For context, this is the product: https://rolesetu.tech. Pricing is on the page.',
  },
  {
    id: 'rejection-2am',
    subreddit: 'recruitinghell',
    title: 'Nothing says "we read your resume" like a rejection at 2:14 in the morning',
    text: `Nobody read that. Nobody was awake.

Most likely it was a screening question: notice period, years of experience, location or work permit. One answer outside the range and the form says no by itself.

Has anyone changed one answer, applied again and got through?`,
    comment:
      "Usually it's a form question, not the resume. To check the resume side too, I built a free checker that shows the exact lines to fix: https://rolesetu.tech/tools/ats-resume-checker",
  },
  {
    id: 'ai-resume-sound',
    subreddit: 'resumes',
    title: 'How to tell a resume was written by AI (and how to fix yours)',
    text: `The signs:

- "Spearheaded", "leveraged" and "orchestrated" in a row
- Every bullet ends with a suspicious percentage
- It could belong to anyone with your job title

The fix is to add what only you know: the name of the system, what was broken, who complained, what you tried first.

Using AI to fix grammar is fine. Using it to invent a career isn't.

Do recruiters here notice?`,
    comment:
      "I build an AI resume editor and spent a lot of time stopping it from inventing things. It asks you when it doesn't know: https://rolesetu.tech/features/resume-editor",
  },
  {
    id: 'bored-at-job',
    subreddit: 'careerguidance',
    title: 'You do not hate your career. You might just hate your manager',
    text: `Before changing fields, try this: imagine the same work with a boss who listens, at a company that pays fairly.

If that sounds fine, you need a new job, not a new career. Much cheaper.

If it still sounds awful, that's useful to know too.

Which one was it for you?`,
    comment:
      "If it's the job and not the career, it's free to see what else is out there. I built a list of fresh jobs from company careers pages: https://rolesetu.tech/jobs",
  },
  {
    id: 'referral-message',
    subreddit: 'jobsearchhacks',
    title: 'A referral message that is easy to say yes to',
    text: `Most people write a life story. Try this:

"Hi, I'm applying for [role, link] at [company]. I've done [one relevant thing]. Would you be comfortable referring me? My resume is attached and here's a short note you can paste."

It works because it has the link, the proof, and no work for them. "Would you be comfortable" also makes it easy to say no.

What message worked for you?`,
    comment:
      'For the "one relevant thing", pick the skill the job repeats most. I built a tool that shows which of those your resume proves: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'sunday-scaries',
    subreddit: 'jobs',
    title: 'The worst part of job hunting is not rejection. It is not knowing',
    text: `A no is fine. You close the tab and move on.

It's the twelve applications that are still "under review" after two months that wear you down.

What do you do to stop thinking about them? I like the idea of a personal deadline: three weeks with no word and it's a no, unless they prove otherwise.`,
    comment:
      'I built a tracker that keeps every application in one list and shows which ones need a follow-up: https://rolesetu.tech/features/job-application-tracker',
  },
  {
    id: 'take-home',
    subreddit: 'interviews',
    title: 'How long is too long for a take-home assignment?',
    text: `Two hours: fine. A weekend: hmm. "Build a full app with login, tests and deployment": that's a project, and projects get paid.

Some people ask for a time limit up front. Others offer to walk through past work instead.

Where's your line, and have you ever said no?`,
    comment:
      'Before giving up a weekend, check the job fits at all. I built a free tool for that, it takes seconds: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'core-vs-it',
    subreddit: 'EngineeringStudents',
    title: 'Mechanical, civil or electrical, and everyone tells you to learn Java. Did you?',
    text: `Some switched to IT and are happy. Some switched and miss their field. Some stayed in core and waited longer for a decent salary.

If you made this choice, which way did you go, and would you do it again?

Students reading this need real answers more than another salary chart.`,
    comment:
      "If it helps to compare, I publish what software jobs in India actually ask for: https://rolesetu.tech/skills/software-engineer. I built it and it's free.",
  },
  {
    id: 'tutorial-hell',
    subreddit: 'csMajors',
    title: 'A way out of tutorial hell: build something boring for someone you know',
    text: `A bill splitter for your flat. Attendance for a coaching class. Stock tracking for a shop.

It's boring, but someone uses it, complains about it, and asks for changes. That's the job.

And "used by a shop every day" is a better resume line than another movie app.

What's the most boring useful thing you've built?`,
    comment:
      'When you write it up, a checker I built will tell you if the bullet is doing its job: https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'resume-roast',
    subreddit: 'developersIndia',
    title: 'Post your summary line and I will tell you what it says about you',
    text: `Only the top line of your resume. No names, no companies.

I'll reply with what a stranger would understand from it, and one way to make it clearer.

To start, here's one that says nothing: "Passionate software engineer with strong problem-solving skills."

And one that says something: "Backend developer, 2 years, Java and Postgres, built payment APIs."

Your turn.`,
    comment:
      'For the rest of the resume, this is the free checker I built. It points at the exact lines to fix: https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'support-to-dev',
    subreddit: 'cscareerquestionsIN',
    title: 'Moving from support to development without starting from zero',
    text: `You already have things freshers don't: you know production, you've read real logs, and you've talked to angry users.

Use it:

- Write a script that kills your most repeated ticket
- Ask to fix one small bug in the product you support
- On your resume, lead with what you automated, not how many tickets you closed

Who here made the move? What finally got you through?`,
    comment:
      'To see how far you are from a dev job, I built a free tool that compares your resume with a job post: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'helpdesk',
    subreddit: 'ITCareerQuestions',
    title: 'What to put on a help desk resume besides "resolved tickets"',
    text: `Things that stand out:

- What you fixed for good, so the tickets stopped coming
- Guides you wrote that others still use
- The tools you looked after: Active Directory, Intune, a ticketing system
- How many people you supported

"Wrote the VPN guide that new joiners follow" beats "handled 40 tickets a day".

What's yours?`,
    comment:
      'To check your bullets, I built a free resume checker that flags the ones that only list duties: https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'manager-no',
    subreddit: 'careeradvice',
    title: 'Is it career suicide to turn down a manager role?',
    text: `Some companies have a real path for people who want to stay technical. Many say they do.

Before saying no, ask who the most senior non-manager is and what they're paid. The answer tells you whether the path exists.

Anyone turned it down? What happened after?`,
    comment:
      "If the path isn't there, it may be somewhere else. I built a list of current jobs from company careers pages in India: https://rolesetu.tech/jobs",
  },
  {
    id: 'recruiter-read',
    subreddit: 'jobsearch',
    title: 'Recruiters of Reddit: what makes you stop scrolling on a resume?',
    text: `Everyone says you have a few seconds. So what do your eyes go to first?

Job title? Company names? Years? Skills? The layout?

And what makes you close it straight away?

Job seekers guess about this all day. I'd love real answers.`,
    comment:
      'Until we get answers, the free checker I built covers the basics: readable text, clear bullets and provable skills. https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'appraisal',
    subreddit: 'IndianWorkplace',
    title: '"Meets expectations" after the hardest year of your career',
    text: `You covered two roles, worked weekends and fixed the thing nobody else would touch.

Rating: 3. Hike: 6%. Reason: "bell curve".

What did you do after a rating like that: push back, switch, or quietly do less?`,
    comment:
      "Switching? Write down what you did this year while it's fresh. I built a resume editor for exactly that: https://rolesetu.tech/features/resume-editor",
  },
  {
    id: 'side-ats',
    subreddit: 'SideProject',
    title: 'I built a resume checker that shows its working instead of just a score',
    text: `Most resume checkers give you a number and a sign-up page. I wanted one that explains itself.

It runs 14 checks, shows which passed, and quotes the exact lines to fix. No account needed.

What I learned building it: if the scoring is too kind, people leave happy and fix nothing. If it's too harsh, they leave.

How would you balance that?`,
    comment:
      'Try it here: https://rolesetu.tech/tools/ats-resume-checker. It does keep a copy of the resume you upload, so remove anything private first.',
  },
  {
    id: 'imade-tracker',
    subreddit: 'IMadeThis',
    title: 'I made a job tracker that updates itself from your email',
    text: `You apply as usual, and the job is saved. When a rejection, interview or offer email arrives, the status changes by itself.

It asks for read-only Gmail access and stores the sender, subject and date, not the email body.

Would you connect your email to something like this, or is that a hard no?`,
    comment:
      'More about how it works: https://rolesetu.tech/features/job-email-tracker. I\'d really like to hear from the "hard no" people too.',
  },
  {
    id: 'beta-ats',
    subreddit: 'alphaandbetausers',
    title: 'Testers wanted: does this resume checker give advice you agree with?',
    text: `It's a free checker that scores a resume and quotes the lines to fix. No account needed.

I'm unsure about two things:

- Is any of the advice wrong for your field?
- Does the score feel fair?

People outside software would help the most, since I know that side least. I'll gladly test something of yours.`,
    comment:
      'Here it is: https://rolesetu.tech/tools/ats-resume-checker. It keeps a copy of what you upload, so use a version without your phone number if you prefer.',
  },
  {
    id: 'indie-seo-crowded',
    subreddit: 'indiehackers',
    title: 'I picked a keyword that giant companies already own. What I would do instead',
    text: `I made a good free tool, then pointed it at a search term with twenty established sites on it. Almost nobody came.

What I think works better for a small site:

- Publish something only you have, like your own data
- Answer narrow questions the big sites skip
- Go where people already talk, and be useful there

If you've grown without ads, which one moved the needle for you?`,
    comment:
      'The "only you have" part for me is counts from live job posts: https://rolesetu.tech/skills. Does it look useful to you, or just interesting?',
  },
  {
    id: 'startup-hire',
    subreddit: 'indianstartups',
    title: 'Founders: how do you hire your first junior without a hundred irrelevant resumes?',
    text: `Job seekers say "nobody replies". Founders say "nobody relevant applies".

Both are probably true.

What worked for you: referrals, a small paid task, college groups, posting on X? And what makes a fresher stand out when you have no time to read?`,
    comment:
      "I'm building on the job seeker side, showing people whether they fit before they apply: https://rolesetu.tech/features/job-match-score. I'd love to know if that would help you too.",
  },
  {
    id: 'family',
    subreddit: 'recruitinghell',
    title: 'Translating job posts so you do not have to',
    text: `- "Fast-paced environment": two people quit
- "Wear many hats": you are the team
- "We're like a family": there will be guilt
- "Self-starter": no training
- "Competitive salary": we'd rather not say
- "Other duties as assigned": yes

Add yours.`,
    comment:
      'I build a tool that skips all of this and pulls out the skills a job actually asks for: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'objective',
    subreddit: 'resumes',
    title: 'Delete the objective statement. Use those three lines better',
    text: `"Seeking a challenging position in a reputed organisation to utilise my skills."

Everyone applying wants the job. That line tells them nothing.

Use the space for who you are, what you're good at and one proof:

"Backend developer, two years with Python and Postgres. Built the billing service for a logistics company. Looking for product teams in Pune."

Want to share your top three lines and get feedback?`,
    comment:
      'If you want the whole page checked, not just the top, this is the free checker I built: https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'first-90',
    subreddit: 'careerguidance',
    title: 'What do you wish you had done in the first month of your first job?',
    text: `A few that come up a lot:

- Write down every acronym the first time you hear it
- Ask "what does good look like here?" in week one
- Keep a list of what you finished, because you'll need it at review time and on your next resume
- Find out who actually decides things

What would you add for someone starting next week?`,
    comment:
      "The list of finished work is the one I'd underline. It makes your next resume easy. When you get there, I built a free checker: https://rolesetu.tech/tools/ats-resume-checker",
  },
  {
    id: 'reverse-jd',
    subreddit: 'jobsearchhacks',
    title: 'Turn a job description into interview questions in five minutes',
    text: `Take each requirement and put "Tell me about a time you..." in front of it.

- "Works with stakeholders" becomes: tell me about a time two teams wanted different things
- "Strong SQL" becomes: tell me about the hardest query you've written
- "Fast-paced" becomes: tell me about a time everything was urgent

Write two lines for each. You've now prepared for most of the interview.

Want to drop a requirement below and see what question people come up with?`,
    comment:
      'I built a tool that pulls the real requirements out of a job post, which makes this quicker: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'cover-letters',
    subreddit: 'jobs',
    title: 'Does anyone still read cover letters?',
    text: `Some say it's the only reason they got the interview. Others have never had one mentioned.

My guess: small companies read them, big ones mostly don't, and a bad one hurts more than a missing one.

Recruiters and hiring managers here: do you open them? Honestly?`,
    comment:
      "If time is short I'd put it into matching the resume to the job. I built a tool that shows which keywords you're missing: https://rolesetu.tech/features/resume-keyword-match",
  },
  {
    id: 'panel-nerves',
    subreddit: 'interviews',
    title: 'Interview nerves: what actually helps on the day?',
    text: `Things people often mention:

- Saying the first two answers out loud beforehand, not in your head
- Keeping water nearby and using it to buy three seconds
- Writing down three stories you can bend to fit most questions
- Remembering they want you to be good, so they can stop interviewing

What works for you? Odd ones welcome.`,
    comment:
      'For the three stories, start from what the job asks for. I built a tool that pulls that list out of a job post: https://rolesetu.tech/features/job-match-score',
  },
  {
    id: 'internship-cert',
    subreddit: 'EngineeringStudents',
    title: 'Paying for an internship certificate: please do not',
    text: `If you pay them, you're the customer, not the intern.

Recruiters have seen those names hundreds of times. One small project for a real person (a shop, a relative's business, a college department) gives you much more to talk about.

Has a paid "internship" ever helped anyone here? I'd honestly like to know.`,
    comment:
      'Once you have that one real project, put it at the top. I built a free check that shows how your resume reads: https://rolesetu.tech/tools/ats-resume-checker',
  },
  {
    id: 'ai-taking-junior',
    subreddit: 'csMajors',
    title: 'Is AI shrinking junior jobs, or are companies just hiring less?',
    text: `Both get blamed and it's hard to separate them.

One side: one developer with AI does what used to need two. The other: companies over-hired, and AI is a nicer reason to give.

If you're inside a company that hires juniors: has the number really changed, and what reason were you given?`,
    comment:
      "I track which skills job posts ask for in India, AI included, and it's free to look at: https://rolesetu.tech/skills. I built it.",
  },
  {
    id: 'weekend-project',
    subreddit: 'developersIndia',
    title: 'What side project actually helped you get hired?',
    text: `Not the one you were proudest of. The one the interviewer asked about.

Was it a clone, a tool for yourself, an open source fix, something for a client?

And what did they ask: how it works, why you built it, or what broke?

I think this would help people choose what to build next.`,
    comment:
      'Whatever you build, describe it in the words job posts use. These are the most common ones by role: https://rolesetu.tech/skills. I put that list together, free to use.',
  },
  {
    id: 'java-python',
    subreddit: 'cscareerquestionsIN',
    title: 'Java or Python for a first job in India? It depends on who you are applying to',
    text: `Rough rule:

- Large services companies and banks: Java is everywhere
- Data, automation and AI work: Python
- Web startups: often JavaScript before either

Pick the one the jobs you want ask for, then go deep. Switching later takes weeks, not years.

Which did you start with, and did it matter?`,
    comment:
      'You can check the demand yourself, role by role: https://rolesetu.tech/skills. It counts what live job posts ask for. I built it, free.',
  },
  {
    id: 'cloud-first',
    subreddit: 'ITCareerQuestions',
    title: 'Learning cloud with no cloud job: what counts as experience?',
    text: `A certificate says you studied. A small running system says you did it.

For example: host a site, put it behind a load balancer, break it on purpose, restore it from a backup, and write down the cost.

One page about what went wrong will carry an interview.

Hiring people: would this count for you?`,
    comment:
      'These are the skills DevOps job posts ask for most, so you can choose what to include: https://rolesetu.tech/skills/devops-engineer. I built the page.',
  },
  {
    id: 'quit-without',
    subreddit: 'careeradvice',
    title: 'Quitting without another job: what people forget to plan for',
    text: `- Health insurance ends sooner than you think
- Your notice period may be your best job hunting time
- The search often takes longer than your guess
- "Why did you leave?" needs a calm one-line answer

It can still be the right call. Some jobs cost more than the salary.

If you did it, how many months of savings did you have, and was it enough?`,
    comment:
      "If you're using the notice period to search, I built a tracker so nothing slips: https://rolesetu.tech/features/job-application-tracker",
  },
  {
    id: 'salary-expect',
    subreddit: 'jobsearch',
    title: 'How to answer "What are your salary expectations?" without losing money',
    text: `Options, from safest to boldest:

- "What range have you set for this role?"
- "I'm looking at X to Y, depending on the whole package"
- One number, slightly above what you want, then stop talking

Know your lowest number before the call, and don't say it.

Which one do you use, and has it ever backfired?`,
    comment:
      'Forms ask this too, of course. The autofill tool I built lets you save your answer once and reuse it: https://rolesetu.tech/features/autofill-job-applications',
  },
  {
    id: 'sir-maam',
    subreddit: 'IndianWorkplace',
    title: 'Things in Indian offices that would confuse an outsider',
    text: `- "Do the needful"
- Leave "requests" that need a backup, a reason and a blessing
- The 6:55 pm "quick call"
- "Any doubts?" meaning "please have none"
- Cake cutting as a retention policy

What would you add?`,
    comment:
      "Completely off topic: if you're quietly planning your exit, I built a list of current jobs from company careers pages: https://rolesetu.tech/jobs",
  },
  {
    id: 'side-counts',
    subreddit: 'SideProject',
    title: 'I count what skills job posts ask for, so people know what to learn',
    text: `Every day my side project reads job posts from 45 companies' careers pages in India and counts the skills, by role and city.

The hardest part wasn't reading the pages. It was experience: "3+ years", "0-2 yrs", "minimum 3 year(s)", and some posts that never say.

What would you want to see from this data that job sites don't show you?`,
    comment:
      'The free pages are here: https://rolesetu.tech/skills. Ideas for other cuts of the data are very welcome.',
  },
  {
    id: 'imade-editor',
    subreddit: 'IMadeThis',
    title: 'I made a resume editor that changes your PDF without breaking the design',
    text: `Most resume builders make you start again in their template. This one edits the PDF you already have, in the same fonts and layout.

You can change a line yourself or ask for it in plain words. If it needs a number, it asks you instead of making one up.

What's your resume built in right now: Word, Canva, LaTeX, something else?`,
    comment:
      "It's here if you want to try breaking it: https://rolesetu.tech/features/resume-editor. Odd PDFs are the best test.",
  },
  {
    id: 'beta-ext',
    subreddit: 'alphaandbetausers',
    title: 'Testers wanted for a job application extension (Chrome, Edge, Brave)',
    text: `It shows your match with a job and fills in the form from your profile. It never submits for you.

I need to find forms that break it. If you're applying anyway, try it on a company careers page and tell me which fields it got wrong.

What I'd need: the site's name and the field. Nothing personal.`,
    comment:
      'Install link and details: https://rolesetu.tech/features/job-search-extension. Send me the worst form you know.',
  },
  {
    id: 'indie-onboarding',
    subreddit: 'indiehackers',
    title: 'Most of my new users do one step and stop. How did you fix yours?',
    text: `In my product people sign up, upload a resume, and leave before seeing the useful part.

My plan is to show them five matching jobs straight after upload, so they don't need to know what to do next.

If you've fixed a drop like this: what did you change, and how much did it help?`,
    comment: 'The product is https://rolesetu.tech, if you want to see the drop for yourself.',
  },
  {
    id: 'startup-solo',
    subreddit: 'indianstartups',
    title: 'Building alone in India: what do you do when nobody has heard of your product?',
    text: `Product works. A handful of users. No ad budget. No audience.

The usual advice: post every day, write for search, talk to colleges, launch on directories, find ten users and call them.

If you've been here, which one would you do first, and which was a waste of time?`,
    comment:
      'The product is a job search tool for India: https://rolesetu.tech. Happy to return the favour and look at yours.',
  },
];

export const REDDIT_REPLIES: RedditReply[] = [
  {
    id: 'no-replies',
    when: 'Someone applied to many jobs and heard nothing',
    search: 'applied 100 jobs no response India',
    text: `Before you change the resume again, work out where it's breaking.

No replies at all usually means a mismatch or a resume problem. Interviews but no offers is a different problem, and your resume is fine.

Take your last 10 applications and check two things for each: how many years they asked for, and how many of the must-have skills are written on your resume in the same words. If most wanted 2+ years more than you have, it's the job selection. If the years fit but the words don't, it's the resume.

Then apply to fewer, sooner after they're posted, and ask for a referral where you can.`,
  },
  {
    id: 'resume-no-experience',
    when: 'A fresher asks what to put on an empty resume',
    search: 'fresher resume no experience projects',
    text: `Treat your projects like jobs. For each one: what it does, what you personally built, what you used, and one thing that shows it works (a live link, users, speed, test coverage, whatever is true).

"Made an e-commerce website using React" tells them nothing. "Built the cart and checkout for a React store, with payments in test mode and a live demo" gives them something to ask about.

Two projects you can explain deeply beat six you followed from a tutorial. Keep it to one page.`,
  },
  {
    id: 'good-ats-score',
    when: 'Someone worries about a low ATS score',
    search: 'ATS score low resume',
    text: `Don't panic about the number. Every checker makes up its own scoring, and employers don't see it.

Use it only to find fixes: can the text be copied cleanly out of your PDF, are the job's skills there in the same words, and do your bullets say what you did? If those three are fine, going from 75 to 90 on a website won't change much.`,
  },
  {
    id: 'asks-for-tool',
    when: 'Someone directly asks for a tool, and the community allows links',
    search: 'tool to match resume with job description free',
    text: `I built one, so I'm biased: rolesetu.tech. You add your resume, paste a job link, and it marks each skill the job wants as strong, partial or missing, and shows where in your resume it found it. Job checks are free.

If you'd rather not use a tool: highlight every skill in the job post, then tick the ones that appear in your resume in the same words. Takes about five minutes and gets you most of the way.`,
  },
];
