# The 30-day reel run (22 Nov – 22 Dec 2026)

**The deal:** for 30 days we post and do not change course. Three short reels a day, every
day, at 14:00, 17:00 and 20:00 IST. We look at the numbers once, on 23 Dec, and decide.

## What goes out

| Batch | Reels | Dates | Where |
|---|---|---|---|
| First short batch | 10 (`reels/10-…` to `19-…`) | 22–25 Nov | already in the queue |
| The month | 80 (`reels/month/m01-…` to `m80-…`) | 26 Nov – 22 Dec | queued by `schedule_month.py` |

Every reel follows the short rule in `reel-playbook.md`: under 10 seconds, a face mid-reaction
on frame 0 with a white POV title, Hinglish voice (Madhur) with matching Roman captions, ONE
product scene, a happy face, "Free. Link bio mein."

27 topics, each one pain and one feature from `facts.md`, 3 different hooks each. Topics come
back about 9 days apart (round 1: every topic's first hook, round 2 the second, round 3 the
third):

autofill · saved answers · Write with AI · skill check · arithmetic score · experience check ·
score next to Apply (LinkedIn, Naukri, Indeed) · missing keywords · your own PDF · never adds
skills · resume assistant · tracker · Gmail updates · rejection patterns · fresh jobs (7 days) ·
company career sites · jobs that fit your experience · biggest boost · city/work-mode filters ·
apply on the company site · score in seconds · only empty fields · multi-step forms · learns
new answers · side panel · free plan · interview time to calendar

18 opening faces, 12 closing faces and 6 songs rotate, so no two reels in a row look alike.
Regenerate with `uv run python reels/month/make_month.py`; check captions with
`uv run python reels/month/check_month.py` before rendering.

## What "working" looks like (honest targets)

Today (4 followers): a reel gets 100–300 views, people watch about 3 seconds.

| Signal | Now | Good by 23 Dec | Great |
|---|---|---|---|
| Average watch time (Instagram) | ~3 s | 5 s+ | 7 s+ (most viewers finish) |
| Views per reel (typical) | 100–300 | 300–600 | one reel past 5,000 |
| Shares (sends) per 100 views | ~0.3 | 1+ | 3+ |
| Followers | 4 | 150+ | 500+ |
| Total views, 90 reels | — | 25,000+ | 100,000+ |

90 reels at today's ~200 views each is about 18,000 views even if nothing improves; the point of
volume is that a few hooks will land and get pushed far past the test audience.

## During the month

- Nothing to do: the hourly GitHub job posts each reel on the hour. The admin panel's
  **Reels** page shows the queue and the numbers.
- Only act if something breaks: a post shows "failed" in the queue (Retry where it failed),
  or Instagram/YouTube asks to reconnect.
- YouTube uploads may need switching to Public in YouTube Studio until Google audits the app.

## On 23 Dec

1. **Reels → Stats**: sort by views; note the 10 best hooks and their watch time.
2. Make the next month only from the topics and hook styles of the top 10.
3. If average watch time is still ~3 s everywhere: the stock-footage opening is the limit;
   switch to selfie hooks (the owner on camera for the first 2 seconds).
