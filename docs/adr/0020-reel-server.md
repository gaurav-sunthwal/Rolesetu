# 0020: Reels made from the admin panel, on a free Oracle server

## Context

The marketing agent (ADR 0019) runs on the owner's Mac. The owner wants to make and post
reels from anywhere: open the admin panel, give an idea or nothing (or upload a clip), and
watch every step until it is posted. Rendering needs a headless browser and ~2 GB of memory
for a minute or two, which Render's free plan and Vercel functions cannot give. The budget
is zero.

## Decision

- A second entry point in `marketing/`: `marketing serve`, a FastAPI "reel server" with a
  single background worker. It keeps the agent's own SQLite store; it never touches the
  product's Postgres.
- Each request is a **reel job** saved whole (JSON) after every change: steps with state,
  detail and render progress. The admin page polls it every 1.5 s while something is
  moving. Polling over SSE/WebSockets: simpler through proxies, and one admin is the load.
- The model chooses the story (scenes, order, voice lines, captions); what each scene shows
  comes from fixed presets in code. Every script passes the code rules and the critic
  against `brand/facts.md`, with up to two rewrites, before anything is rendered.
- Review by default: the person watches the video and presses Post. "Post without asking"
  is a per-reel opt-in. A post interrupted by a restart is marked failed, never retried by
  itself, so nothing is posted twice.
- Sign-in is the admin panel's Firebase token, checked against Google's public keys and
  `ADMIN_EMAILS`, the same rule as the API's admin routes. Video links carry a 2-hour HMAC
  signature because a `<video>` tag cannot send a header.
- Hosting: an Oracle Cloud Always Free Ampere VM (4 cores, 24 GB), Caddy for HTTPS on an
  `sslip.io` name (no domain needed, see the postponed-domain decision), systemd, and a
  daily SQLite backup to R2.

## Consequences

- ₹0 a month. Oracle can reclaim idle Always Free VMs and free capacity is sometimes short;
  the database backup and `deploy/setup.sh` make a rebuild about 20 minutes.
- One render at a time; a second request waits in the queue. Enough for one person.
- Scripts written on the server use Gemini; reels hand-written in a session are still
  possible with `marketing render-reel`.
- The daily hourly `tick` (ADR 0019) stays on the Mac for now: its review page is
  local-only. Moving it to the server needs the same admin sign-in on its routes.
