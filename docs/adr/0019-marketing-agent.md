# 0019: A local marketing agent that writes, fact-checks, renders and posts daily

## Context
Rolesetu needs steady posting on Instagram, YouTube, LinkedIn and Reddit, and one person
cannot write, film and post on four platforms every day. ADR 0008 added approve-first
posting of text and images to LinkedIn and Meta from the admin panel. It has no video,
no YouTube, no Reddit and no writer, and it runs inside the API against the production
database, which local development also points at.

## Decision
- **A separate tool in `marketing/`**, not a module of the API. It touches no user data
  and keeps its state (drafts, results, metrics, run log) in a local SQLite file, so it
  can never write to the production database. It reuses the backend's choices (Gemini
  through one client, httpx, R2, the same LinkedIn and Meta API versions) but not its code.
- **One LangGraph run per day**: gather → plan → write → check → revise (up to twice) →
  produce → queue. The planner reads what was posted, how it performed and what the
  owner rejected, so the mix shifts towards what works.
- **Grounding is enforced twice.** Code rules (lengths, banned hype words, statistics not
  in the facts file, Reddit disclosure) and a critic model that matches every claim
  against `brand/facts.md`. A draft that still fails after two rewrites is dropped and
  shown as dropped, never published.
- **Free media.** Voice with edge-tts (Microsoft's free online voices, with word timings
  for captions); video and image cards drawn by Remotion in `marketing/studio`.
- **Approve first, by default.** Drafts go to the owner's Telegram (or the local
  dashboard) with Approve / Reject / Another. Channels can be switched to auto-approve
  once trusted. Reddit never can: automated self-promotion gets accounts banned. Reddit
  replies only mention Rolesetu where the subreddit allows it, with a disclosure.
- **Official APIs only**: Instagram Graph API, YouTube Data API, LinkedIn Posts API,
  Reddit API, Telegram Bot API. No browser automation: it breaks the platforms' terms and
  risks the accounts.
- **Runs hourly on the owner's Mac** (launchd). A `tick` reads approvals, publishes what
  is due, writes what today still needs, and refreshes metrics. A file lock stops two
  runs from overlapping.
- **A local dashboard** (`marketing web`, FastAPI on 127.0.0.1) shows every run step as it
  happens, the drafts with their video or image, approvals and edits, numbers and AI calls.

## Consequences
- Nothing runs while the Mac sleeps. Moving to a server later means moving the SQLite
  file or swapping the store; the rest does not change.
- YouTube uploads stay private until Google audits the API project; the owner makes each
  Short public from a link until then.
- The LinkedIn token is renewed by hand every 60 days, and LinkedIn posts are not measured.
- Two posting paths exist (admin panel from ADR 0008, and this agent). The admin panel
  stays for one-off posts; the agent owns the daily schedule.
- Setup: `docs/runbooks/marketing-agent.md`.
