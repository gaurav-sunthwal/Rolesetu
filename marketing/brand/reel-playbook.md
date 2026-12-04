# Reel playbook: how every Rolesetu reel is made

Decided 2026-11-22. Every reel from now on follows this format. The earlier format
(fully animated product screens from the first frame, English voice) got ~0% average
watch time: people recognised an ad and swiped. The POV reel with real footage
(`reels/04-job-hunt-pov`) is the one people watched, so this playbook is built on it.

Working examples: `reels/06-raat-ke-2-baje`, `reels/07-subah-ka-email`, `reels/08-purani-job`.

## The rule (decided 2026-11-22): short reels only

Reel 09 (12 s) was watched for 19.7 s on average: people watched it again. Long reels (20 s+)
lost people at ~3 s. So every reel is now **10–13 seconds**:

| Part | Time | What |
|---|---|---|
| Hook | 0–2 s | A face mid-reaction + a white title with one emoji; the voice says the pain in 2–5 words |
| (Optional) twist | 2–4 s | One more face, one line |
| Proof | ~3 s | ONE product scene, one plain line |
| Payoff | ~1.5 s | A happy face, 3–5 words |
| CTA | ~2 s | `signup`, voice "Free. Link bio mein." |

Template: `reels/10-phir-se-rejection/reel.json`. Voice rate `+22%`.

## How reels spread (research, 2026-11-22)

What Instagram says ranks a reel (Adam Mosseri): **watch time / completion**, then **sends per
reach** (people sending it in DMs), then likes per reach. Shares matter most for reaching
non-followers, which is all of our reach today.

- The first 1–2 s decide it: no intro, the pain on screen as text (many watch muted) and in
  the voice at once.
- Short and loopable: the end leads back to the start; a replay counts as watch time.
- Make it worth sending: a pain every job seeker has ("this is so me"), said in their words.
  The reel itself should make people want to share it; never ask for it (voice.md bans bait).
- **Three reels a day, 3 hours apart: 14:00, 17:00, 20:00 IST** (owner's rule, 2026-11-22).
  India evenings around 7:30–8 pm are reported best, so the day builds to 20:00. Each reel is
  scheduled in the admin panel's Reels queue; the hourly wake-up posts it on the hour.
- Read each reel's average watch time after 24 h (Reels → Stats in the admin panel) and keep
  the hooks that hold people.

Sources (vendor blogs; treat numbers as starting points): socialpilot.co Reels algorithm
guide, later.com Reels algorithm, searchenginejournal.com "why sends matter", buffer.com and
recurpost.com best times to post.

## What the numbers say (Instagram insights, 2026-11-22)

Every reel so far, animated or story, loses viewers at about **3 seconds** (avg watch
time 2.3–3.4 s). The account has 4 followers, so Instagram tests each reel on ~100
strangers and only pushes it further when that group watches most of it and shares it.
So the first 3 seconds decide everything, and a short reel makes 3 s a bigger share.

- Aim: average watch time above 6 s and at least one share per 100 views, before reach grows.
- Length: **10–14 s**. Reel 09 (`reels/09-form-40-short`, 12 s) is the reference cut.
- The first frame is the most intense moment: a shocked or upset face mid-reaction, never
  someone asleep or still. First voice line under 1.5 s, first cut by 2 s.

## The shape (10–14 seconds; 22 s only for a story that earns it)

| Part | Time | What is on screen | What the voice does |
|---|---|---|---|
| 1. Hook | 0–3s | Real footage, a **face** showing the feeling, plus a white "POV: …" title with one emoji | Starts on frame 0. Names the pain in the viewer's words |
| 2. Pain | 3–7s | 1–2 more real clips, different people, same feeling | Makes it worse: the detail everyone knows ("wahi naam, wahi email") |
| 3. Turn | ~1s | A surprised / curious face | "Phir aaya Rolesetu." or "Sach ye hai: …" |
| 4. Proof | 4–7s | 1–2 product scenes (`oneclick`, `aiwrite`, `jobpage`, `panel`, `fresh`, `matches`, `sources`) | Says what the feature does in one plain line |
| 5. Payoff | ~2s | A happy / relieved face | The new normal in 3–5 words ("Typing kam, apply zyada.") |
| 6. CTA | ~2s | `signup` scene | "Free Chrome extension. Link bio mein." |

Rules:
- **Story first, product second.** No product screen until the pain has landed (about second 4 in a 12 s reel). The first half must
  feel like a meme the viewer relates to, not an ad.
- **A face in the first frame.** Check the crop (`focus`): a clip showing only hair, hands
  or a back is a weak hook. Footage is landscape cropped to 9:16.
- **Voice from frame 0, no silence.** Short lines, one idea each. A line over ~3 s is too long.
- **One pain, one feature per reel.** Never a feature tour.
- **Short end card.** People swipe during long CTAs, which lowers completion.
- **Loop.** The last line should lead back into the first ("Link bio mein." → "40th job
  form... phir se?"), so a replay feels natural; replays count as watch time.

## Voice and captions (Hinglish)

- Voice: `hi-IN-MadhurNeural`, `rate: "+18%"` (free, Edge). An ElevenLabs voice can replace
  it if a voice id is provided.
- Write `voice` in **Devanagari with English words in Latin** (so it is pronounced naturally):
  `"एक click, पूरा form भर गया."`
- Write `caption` in **Roman Hinglish with exactly the same number of words**:
  `"Ek click, poora form bhar gaya."` The render stops if the counts differ, so every
  caption word lands exactly when it is spoken.
- Avoid quotes, hyphens and symbols inside `voice`; they change the word count.

## Footage and music

- Free Mixkit clips in `reels/stock/media` (list and download command in `reels/stock/SOURCES.md`).
  Each reel folder links it: `ln -sfn ../stock/media media`.
- Pain clips: 25575, 5601, 23727, 45953, 45922, 39780, 51392. Turn: 32845, 4508.
  Payoff: 14830, 9075, 48960, 5754.
- Do not reuse the same opening clip on two reels in a row.
- A real song under the voice: `song` from `media/m*.mp3`, `music_volume` 0.16–0.18.

## Honesty (unchanged)

- Product claims only from `brand/facts.md`. Fake users, numbers or testimonials are never used.
- POV lines about the viewer ("50th rejection", "2 ghante, bas 6 applications") are
  relatable scenarios, never presented as statistics.
- Demo data is fictional (Aarav Kumar, Nimbus Labs, Brightloop).

## Making one

```bash
cd marketing
mkdir reels/NN-name && ln -sfn ../stock/media reels/NN-name/media
# write reels/NN-name/reel.json (copy 07 as the template)
uv run marketing render-reel reels/NN-name/reel.json
# check frames: a face on frame 0, readable captions, length under 22 s
```

## Posting

- **Three a day at 14:00, 17:00 and 20:00 IST**, never two at the same time.
- Caption: Hinglish hook line + 2–3 short lines + "Free Chrome extension, link in bio." +
  3–5 hashtags. At most two emojis. No engagement bait ("Comment YES").
- YouTube title: the POV hook + `#shorts`, under 100 characters.
- Post from the admin panel: Social → **New post or reel** → upload the mp4 from
  `marketing/data/media/`, caption, YouTube title, tick Instagram and YouTube, save, then
  **Approve…** for 8 pm. Its numbers (with watch time) show under **Posted**.
  The terminal way still works: `uv run marketing add-video <mp4> --from-json <texts.json>`
  then `uv run marketing post <ids>`.
- Post at 7–9 pm IST, the same time every day.
- In the first hour: reply to every comment, share the reel to the Rolesetu story.
- Optional, by hand: posting from the Instagram app with a trending sound at low volume
  gets extra reach; the API cannot attach Instagram's library sounds.
- After a day, read average watch time in Instagram Insights / YouTube Studio and note what
  worked here, so the next batch improves.
