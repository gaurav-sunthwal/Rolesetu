# Marketing agent: setup and daily use

The agent lives in `marketing/`. It writes one Reel/Short, one LinkedIn post and up to
three Reddit replies a day (plus a weekly Reddit project post), fact-checks them against
`marketing/brand/facts.md`, renders the video, and asks you before anything goes live.

Every channel is optional. A channel without keys still gets drafts, which you can copy
and post by hand from the dashboard. Set them up in this order: the first two are enough
to start.

## 0. Install (once)

```bash
cd marketing
uv sync
cd studio && pnpm install && cd ..
cp .env.example .env
uv run marketing doctor        # shows what is still missing
uv run marketing sample-video  # renders a fixed sample to check voice + video (no AI)
```

## 1. Gemini (required, ~2 minutes)

Put a key in `LLM_API_KEY_1`. Use a **separate key from the backend's**: the agent makes
about 10–15 calls a day, and on a shared key they come out of the same free quota your
users' AI features use. Get one at https://aistudio.google.com/apikey.

## 2. Telegram approvals (recommended, ~3 minutes)

1. In Telegram, message `@BotFather`, send `/newbot`, and copy the token into `TELEGRAM_BOT_TOKEN`.
2. Send your new bot any message.
3. `uv run marketing telegram-chat-id` prints the line to add as `TELEGRAM_CHAT_ID`.

Each draft then arrives with ✅ Approve / ❌ Reject / 🔁 Another. Send `/status` to the bot
for today's summary. Only your chat is listened to.

## 3. Instagram Reels (~20 minutes)

You need an Instagram **professional** account (business or creator) linked to a Facebook Page.

1. Use the Meta app the backend already has (or create one at developers.facebook.com,
   type "Business"). While the app is in Development mode it can post to accounts of
   people who have a role on the app, which includes you. No App Review is needed for
   your own account.
2. In the Graph API Explorer, pick the app, add permissions `pages_show_list`,
   `pages_read_engagement`, `pages_manage_posts` (for Facebook), `instagram_basic`, `instagram_content_publish`,
   `instagram_manage_insights`, and generate a user token.
3. Exchange it for a long-lived user token (Access Token Debugger → "Extend").
4. `GET /me/accounts` with that token. The Page's `access_token` does not expire:
   put it in `META_PAGE_TOKEN`.
5. `GET /<page-id>?fields=instagram_business_account`: put the id in `INSTAGRAM_USER_ID`.
6. Instagram fetches the video from a link, so fill the `R2_*` settings (the backend's
   bucket is fine; files live under `marketing/reels/` and are deleted after posting).

The same token posts each reel to the Facebook Page too (channel `facebook`, same
caption). A token made before `pages_manage_posts` was added must be made again.

Limit: 50 API posts per 24 hours, far above what the agent does.

## 4. YouTube Shorts (~15 minutes, plus an audit for public uploads)

1. In Google Cloud (a new project is cleaner than the backend's), enable **YouTube Data API v3**.
2. OAuth consent screen: add the scopes `youtube.upload` and `youtube.readonly`, then
   press **Publish app** ("In production"). In "Testing" the sign-in expires every 7 days.
   Google will show an "unverified app" warning when you sign in; continue, it is your app.
3. Credentials → Create OAuth client → **Desktop app**. Copy the id and secret into
   `YOUTUBE_CLIENT_ID` / `YOUTUBE_CLIENT_SECRET`.
4. `uv run marketing connect-youtube` and sign in with the channel's Google account.

**Important:** projects Google has not audited can upload only *private* videos. Until
the audit is approved, every Short is uploaded private, and the agent sends you a
YouTube Studio link to make it public (one tap). Apply for the audit with the "YouTube
API Services Audit and Quota Extension" form. Quota: 10,000 units a day, an upload
costs 1,600.

## 4b. X / Twitter (~10 minutes, paid per post)

X has no free API tier for new developers since February 2026. It is pay-per-use:
about $0.015 a post, but $0.20 for a post with a link, so the agent never puts links in
X posts ("link in profile"). Adding a card gives a one-time $20 starter credit.

1. https://developer.x.com → sign in with the Rolesetu X account → create a Project and an App.
2. App → **User authentication settings** → Set up:
   - App permissions: **Read and write**
   - Type of App: **Web App, Automated App or Bot** (confidential client)
   - Callback URI: `http://127.0.0.1:8766/callback`
   - Website URL: `https://rolesetu.tech`
3. **Keys and tokens** → OAuth 2.0 Client ID and Client Secret → `X_CLIENT_ID`, `X_CLIENT_SECRET`.
4. Billing: add a card and buy or claim credits (pay-per-use).
5. `uv run marketing connect-x` and approve in the browser.
6. Add `"x"` to `CHANNELS` in `.env`.

## 5. LinkedIn (~10 minutes, renew every 60 days)

1. Use the backend's LinkedIn app (it has "Share on LinkedIn" and "Sign In with LinkedIn
   using OpenID Connect").
2. Developer portal → Docs and tools → **OAuth Token Tools** → generate a token with
   `openid`, `profile`, `w_member_social`. Put it in `LINKEDIN_ACCESS_TOKEN`.
3. It lasts 60 days. When it expires, posts fail with "Renew its token" in Telegram and
   on the dashboard; generate a new one.

Posts go to your personal profile. A company page needs LinkedIn's Community Management
approval (see ADR 0008). LinkedIn does not share post statistics with apps, so LinkedIn
posts are not measured.

## 6. Reddit (~10 minutes, and read the rules)

1. https://www.reddit.com/prefs/apps → "create another app" → type **script**,
   redirect URI `http://localhost`. Copy the id (under the name) and secret.
2. Fill `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USERNAME`, `REDDIT_PASSWORD`.
   Script apps cannot log in to accounts with two-factor authentication.
3. If Reddit asks you to register for Data API access, do it; a personal script on your
   own account is the use it is meant for.
4. Read the rules of each subreddit in `marketing/brand/reddit.json`. Set
   `allow_mention: true` only where mentioning your own tool is allowed. Everywhere
   else the agent only helps, with no mention and no link.

Reddit is never auto-approved: accounts that post promotion automatically get banned.
A brand-new account's comments are often filtered, so use the account by hand for a
while first.

## 7. The reel server

> The admin panel's reel page was removed in December 2026; its Marketing page now holds
> Reddit posts to copy by hand. The server below still runs, but nothing in the panel
> uses it. To make reels, use `uv run marketing web`; the old page is in git history.

Make reels from any device: open the admin panel's **Marketing** page, type an idea (or
nothing), optionally upload a clip, and watch each step live: thinking → script →
fact-check → voice → video → your OK → posted. "Repost my video" posts an uploaded mp4
as it is, with fresh captions.

### Run it on this Mac

```bash
cd marketing
uv run marketing serve            # http://127.0.0.1:8770
cd ../admin && pnpm dev           # http://localhost:3003/marketing
```

`marketing/.env` needs `FIREBASE_PROJECT_ID` (the admin panel's) and `ADMIN_EMAILS`
(the same list as the backend's). Only those verified Google accounts can use it.

### Deploy it (free: Oracle Cloud Always Free)

1. Oracle Cloud → Compute → Create instance: Ubuntu 24.04, shape **VM.Standard.A1.Flex**
   (4 OCPU, 24 GB), "Generate a key pair" and download it. Boot volume 100 GB.
   "Out of capacity" is common on the free tier: retry later or try another
   availability domain.
2. Subnet → Default Security List → Add Ingress Rules: TCP 80 and TCP 443 from 0.0.0.0/0.
3. From this Mac (the key path is where you saved it):
   ```bash
   chmod 600 ~/keys/oracle.key
   ssh -i ~/keys/oracle.key ubuntu@<IP> 'git clone <repo> rolesetu'
   scp -i ~/keys/oracle.key marketing/.env ubuntu@<IP>:rolesetu/marketing/.env
   scp -i ~/keys/oracle.key marketing/data/marketing.db ubuntu@<IP>:rolesetu/marketing/data/
   ssh -i ~/keys/oracle.key ubuntu@<IP> 'cd rolesetu/marketing && bash deploy/setup.sh'
   ```
   The database carries the YouTube and X sign-ins, so nothing has to be connected again.
   Stop `marketing serve` and the hourly schedule on the Mac afterwards, so two machines
   never post the same thing.
4. The script prints the server's address (`https://<ip-with-dashes>.sslip.io`). On the
   server, in `marketing/.env`:
   ```
   ADMIN_ORIGINS=["https://<admin panel address>","http://localhost:3003"]
   SERVER_SECRET=<a long random string: openssl rand -hex 32>
   ```
   then `sudo systemctl restart rolesetu-marketing`.
5. Vercel → admin project → Environment Variables: `NEXT_PUBLIC_MARKETING_URL=https://<that address>`,
   then redeploy the admin panel.

### Look after it

| Do | Command (on the server) |
|---|---|
| See its log | `journalctl -u rolesetu-marketing -f` |
| Restart | `sudo systemctl restart rolesetu-marketing` |
| Update the code | `cd ~/rolesetu && git pull && cd marketing && uv sync --no-dev && (cd studio && pnpm install) && sudo systemctl restart rolesetu-marketing` |
| Backups | daily at 03:30 to R2 `marketing/backups/<date>.db` (`uv run marketing backup` runs one now) |
| Restore | stop the service, put a backup at `marketing/data/marketing.db`, start it |

A reel that was posting when the server restarted is marked failed, never posted twice:
check the platforms, then use "Retry posting where it failed".

## Daily use

```bash
uv run marketing web               # dashboard: live run log, drafts, approvals, numbers
uv run marketing install-schedule  # run `tick` every hour on this Mac
uv run marketing tick --plan-now   # write today's drafts right now
uv run marketing review            # approve in the terminal instead of Telegram
uv run marketing unschedule        # stop the hourly runs
```

- Drafts are written after 07:00 (India time), then published at their slot:
  LinkedIn 09:30, YouTube 18:00, Instagram 19:00, Reddit project post 20:30 on Sundays.
  Reddit replies go out at least 90 minutes apart. Change these in `.env` (`SLOTS`,
  `PLAN_HOUR`, `REDDIT_POST_WEEKDAY`).
- Once you trust a channel, let it post without asking:
  `AUTO_APPROVE=["linkedin","youtube","instagram"]`.
- Drafts nobody reviews for two days expire.
- The schedule runs only while the Mac is awake; launchd catches up on wake.

## Keeping it honest

- `brand/facts.md` is the only source of claims. When a feature or price changes,
  change it there. Add your real founder story there; until then no post tells one.
- `brand/voice.md` sets the tone and the content pillars.
- Changing a prompt: copy `prompts/<name>.vN.md` to `vN+1`, edit, and bump
  `PROMPT_VERSIONS` in `llm.py`. Every AI call is logged with its prompt version
  (dashboard → AI calls).

## When something goes wrong

| You see | Do |
|---|---|
| "Set LLM_API_KEY_1" | Fill it in `marketing/.env` |
| "The video studio is not installed" | `cd marketing/studio && pnpm install` |
| "…no longer accepts our login. Renew its token." | Regenerate that platform's token (LinkedIn every 60 days) |
| "…stopped answering while publishing. Check whether it is live." | Look on the platform; the agent never retries these, to avoid double posts |
| "Dropped by fact-check" | Read the note: the claim was not in facts.md. Add the fact if it is true |
| A run shows "failed" with no steps | The laptop slept or the process was killed mid-run; the next tick carries on |
