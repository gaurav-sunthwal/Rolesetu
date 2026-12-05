# Draft outline: The most requested skills in Indian tech job posts this month

Status: **draft, not published.** To publish, write it up as a `BlogPost` in
`dashboard/src/content/blog.ts` with `draft: false`.

Author: Gaurav Sunthwal

## Before publishing: two blockers

1. **The data is stale.** These numbers come from the job collection that last finished
   on 12–13 Nov 2026. Jobs collection has not run since then. Fix collection, then rerun
   the numbers. A post called "this month" can't use November's week.
2. **Three employers make up most of the data.** Accenture (1,251), IBM (1,072) and Wipro
   (473) account for 2,796 of 3,144 jobs (89%). The post has to say so in its first
   section, or show the numbers per company. Otherwise it reads as "the Indian market"
   when it is really three IT-services firms.

## Numbers this outline is built on

The source is `GET /api/v1/public/job-market`. It counts tech jobs in India on 38 companies'
careers sites. Skills are read with the match score's dictionary, technical skills
only, and each skill counts once per job.

- Jobs counted: 3,144 (week up to 13 Nov 2026)
- Top skills, share of all jobs: Data analysis 30%, LLMs 24%, Security 24%,
  Agile 24%, SQL 19%, Database design 17%, CI/CD 16%, RAG 16%, Python 15%,
  Unit testing 14%, Azure 14%, AWS 13%
- By role (jobs: top skills, share of that role's jobs):
  - Software Engineer (1,009): Agile 55%, LLMs 43%, Unit testing 37%, RAG 34%
  - Data Engineer (243): Data analysis 74%, ETL 59%, Databricks 39%, Snowflake 37%,
    Python 33%, Spark 33%
  - Full Stack Developer (125): CI/CD 57%, React 56%, Microservices 53%, Angular 48%,
    Java 46%, Spring 42%
  - Machine Learning Engineer (98): LLMs 97%, Machine learning 94%, Deep learning 78%
  - DevOps Engineer (79): CI/CD 53%, Security 52%, Azure 30%, Kubernetes 30%, Docker 25%
- By city: Bengaluru 1,480, Hyderabad 586, Pune 464, Chennai 197, Mumbai 196,
  Kolkata 176, Gurugram 161
- Open to freshers (0–1 years): 22 of the jobs filed under a role. That's very few, and
  worth its own paragraph.

## Outline

1. **Hook (2–3 sentences).** We read 3,144 tech job posts on companies' own careers sites
   in one week. Here is what they asked for, counted, not guessed.
2. **How we counted (short, honest).** Company careers sites only, no job boards, no
   reposts. One count per job. A dictionary, not an AI, decides what is a skill. Say
   plainly which companies dominate the data.
3. **The overall top 10.** A table, with one line on each surprise: AI skills (LLMs, RAG)
   are already in a quarter of posts. Agile and testing show up more than any single
   language.
4. **By role.** One short section each for Software Engineer, Data Engineer, Full Stack,
   ML and DevOps. Link each to its `/skills/<role>` page.
5. **By city.** Where the jobs are. Link the `/jobs/<city>` pages.
6. **For freshers.** How few posts were open to 0–1 years, and what that means: check the
   experience line before applying. Link the fresher city pages.
7. **What to do with this.** Check which of these skills your resume actually shows (the
   job match score), and add the true ones with keyword match. No promises about
   getting hired.
8. **Method note and date.** Collection dates, company count, and a link to `/skills`
   for live numbers.

## Rules for the final post

- No numbers beyond the ones above (refreshed). No testimonials. No hiring-rate claims.
- Article JSON-LD, author and dates come from the `BlogPost` fields automatically.
