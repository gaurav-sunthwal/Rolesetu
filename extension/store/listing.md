# Chrome Web Store listing

The text for the store's developer dashboard. Nothing here is uploaded automatically:
paste it in when a release changes the listing. Steps around it are in
[docs/runbooks/publishing-the-extension.md](../../docs/runbooks/publishing-the-extension.md).

| Field | Value |
|---|---|
| Name | `Rolesetu – Job Match Score, Resume Checker & Autofill` (from the manifest) |
| Category | Workflow & Planning |
| Language | English |
| Homepage URL | https://rolesetu.tech (also the manifest's `homepage_url`) |
| Support URL | https://rolesetu.tech/privacy (it carries the contact address) |
| Privacy policy URL | https://rolesetu.tech/privacy |

**How the store ranks a listing.** Mostly on the name, the summary and the first lines of
the description, then on installs, active users and ratings. So the phrases job seekers
type ("job match score", "resume checker", "ATS resume keywords", "autofill job
applications", "job tracker", the job sites) sit in those places, each one beside a feature
the extension really has. Never add a bare list of keywords, or sites the extension does
not support: Chrome's spam policy rejects keyword stuffing. Before naming a new site, check
that the code handles it (`lib/job-detect.ts`, `lib/autofill/`).

## Summary (127 / 132 characters)

This is the manifest `description`, so the store shows it as the summary.

```
Job match score & resume checker for LinkedIn, Naukri & Indeed: see your skill gaps, autofill applications and track every job.
```

## Description

```
Rolesetu is a job match score and resume checker for LinkedIn, Naukri, Indeed,
Internshala and company career pages. Open any job and see how well your resume fits,
which skills you are missing, and which resume keywords an ATS would look for, before you apply.

Your match score out of 100 appears right beside the Apply button. Click it and every
skill the job asks for is marked strong, partial or missing, with the line from your
resume that proves it. No copying job descriptions into another tab, and no hour spent
on an application that was never a fit.

WHAT YOU GET
• Job match score on every job page, with the skills you have and the ones you are missing.
• Resume checker (ATS keyword check): see which keywords from the job description are
  missing from your resume, the way an applicant tracking system reads it.
• Tailored resume: add the skills you really have to a copy of your resume for this job,
  and download it as a PDF.
• Autofill job applications: fill application forms on Workday, Greenhouse, Lever and
  company sites from your profile, and reuse your answers to common questions.
• Job application tracker: the jobs you apply to are added to your tracker by themselves.
• Invite friends with a link from the score panel.

WHAT IT NEVER DOES
• It never submits an application. You review the form and press Submit yourself.
• It never replaces something you have already typed.
• It sends nothing from pages that are not job listings or application forms.

GET STARTED IN A MINUTE
1. Add Rolesetu to Chrome. A page opens for you to upload your resume (PDF).
2. Create your free account. The extension connects by itself.
3. Open any job on LinkedIn, Naukri or Indeed. Your match score appears on the Apply button.

Free for job seekers, freshers and experienced professionals, for full-time jobs and
internships. Learn more at https://rolesetu.tech
```

## Screenshots (1280×800)

Uploaded in this order. The store doesn't index image text, but each caption is the
headline drawn on the screenshot, and it is what makes someone press Install.

1. **Your match score, right on the Apply button**: the score pill on a job page. (`screenshots/1-score-on-job-page.png`)
2. **See which skills match and which are missing**: the panel with strong / partial / missing skills and the resume line behind each. (`screenshots/2-skills-and-gaps.png`)
3. **Missing keywords? Add the ones you really have**: the resume keyword check with skills ticked and the score going up. (not taken yet)
4. **Fill long application forms in one click**: the autofill offer on an application form. (`screenshots/3-autofill-offer.png`)
5. **You review, you press Submit**: the filled form, nothing sent for you. (`screenshots/4-form-filled.png`)

A 440×280 small promo tile is still missing. It's optional, but listings without one rank lower.

## What's new in 1.5.2

```
• Rolesetu has moved to rolesetu.tech. Sign-in and connecting work on the new address
  (the old one still works too).
• "Share my match score" on the score panel copies a link to Rolesetu you can send to friends.
• A quieter way to leave a review from the popup, shown once after you have checked a few jobs.
```
