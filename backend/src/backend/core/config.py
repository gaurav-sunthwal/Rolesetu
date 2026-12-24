from functools import lru_cache
from typing import Literal, Self

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", ".env.local"), env_file_encoding="utf-8", extra="ignore"
    )

    environment: Literal["local", "staging", "production"] = "local"
    debug: bool = True

    # Postgres (Neon) + pgvector
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/rolesetu"
    # Connections one API process keeps open, plus how many more it may open in a burst.
    # Kept small so several processes fit under Neon's connection limit.
    db_pool_size: int = 10
    db_max_overflow: int = 10
    # A request waiting this long for a free connection fails with an error
    # instead of hanging while the database is overloaded.
    db_pool_timeout_seconds: float = 10.0
    # Logs every SQL statement with its values. Off unless asked for: it slows
    # every request and writes user data into the logs.
    db_echo: bool = False

    # Firebase Auth — service account JSON path, used to verify ID tokens
    firebase_service_account_path: str | None = None
    # The same key file's contents, for hosts where an env var is easier than a
    # file (Render). Used to delete a person's sign-in when their account is deleted.
    firebase_service_account_json: str | None = None
    # Verifying ID tokens only needs the project id (Google's public keys do the rest).
    firebase_project_id: str | None = None

    # Google accounts allowed into the admin panel (verified emails). Empty: nobody.
    admin_emails: list[str] = []
    # Told by email each time someone signs in for the first time. Empty: nobody.
    signup_alert_emails: list[str] = []

    # CORS — dashboard origin(s)
    cors_origins: list[str] = ["http://localhost:3000"]
    # Shared with the dashboard's /api proxy (PROXY_SECRET in Vercel). Only a request
    # carrying it has a visitor address worth believing (see client_ip). Unset: the
    # address headers are believed from anyone, which is spoofable.
    proxy_secret: str | None = None

    # PostHog product analytics. The project key (phc_...) is public: with it the API
    # forwards extension events. The personal key (phx_..., scope query:read) lets the
    # admin panel read reports. Either unset: that half is off.
    posthog_project_key: str | None = None
    posthog_ingest_host: str = "https://us.i.posthog.com"
    posthog_personal_api_key: str | None = None
    posthog_project_id: str | None = None
    posthog_app_host: str = "https://us.posthog.com"

    # The admin panel's database switch (runbook: docs/runbooks/database-backup.md).
    # Both addresses in the app's form (postgresql+asyncpg://...?ssl=require). The
    # switch sets DATABASE_URL on Heroku to one of them; Heroku then restarts the app.
    database_url_main: str | None = None
    database_url_backup: str | None = None
    heroku_api_key: str | None = None
    heroku_app_name: str = "rolesetu"

    # The daily job alert goes to this many of the most active users (with a resume).
    # 0 turns it off.
    job_alert_users: int = 5

    # Cloudflare R2 (S3-compatible)
    r2_account_id: str | None = None
    r2_access_key_id: str | None = None
    r2_secret_access_key: str | None = None
    r2_bucket: str | None = None
    r2_public_url: str | None = None

    # Gemini — two server-side keys tried in order before falling back to a
    # user-supplied key (see ai/llm_client.py for the fallback chain).
    llm_api_key_1: str | None = None
    llm_api_key_2: str | None = None
    llm_model: str = "gemini-flash-latest"
    # Tried in order when the primary model is overloaded, timing out or unavailable.
    llm_fallback_models: list[str] = [
        "gemini-3.5-flash",
        "gemini-2.5-flash",
        "gemini-flash-lite-latest",
    ]
    llm_timeout_seconds: float = 30.0
    # For short text a person is waiting on (an answer on a form): fast models, with
    # thinking off. Measured 2026-11-14 on one answer: gemini-2.5-flash without
    # thinking 2.0s; gemini-flash-latest still nothing after 45s.
    fast_llm_models: list[str] = [
        "gemini-2.5-flash",
        "gemini-flash-lite-latest",
        "gemini-2.5-flash-lite",
    ]

    # How job checks are scored. "local" uses the skills dictionary and makes no
    # model call (instant, free). "llm" asks Gemini to read the job and judge it.
    match_engine: Literal["local", "llm"] = "local"
    # A local embedding model that finds skills a profile shows without naming.
    # Off for now: on the jobs measured it changed almost no verdicts while
    # costing about 220 MB of memory. Set SEMANTIC_MATCHING=true to turn it on.
    semantic_matching: bool = False
    # The same model, used to reuse a saved answer for a question asked in other
    # words. Without it, saved answers are matched by their words alone. Both
    # flags share one loaded model. Set SEMANTIC_ANSWERS=true to turn it on.
    semantic_answers: bool = False

    # Context.dev: reads job pages our own fetch cannot (sites that block bots or
    # need JavaScript). Paid per call, so it is only tried after our fetch fails.
    # Keys are tried in order; with none set, the fallback is simply off.
    context_api_keys: list[str] = []
    # How long Context.dev may take over one try, and how many tries a page gets.
    # The same page can take ten seconds one time and stall the next, so two
    # short tries succeed more often than one long one. Together with our own
    # fetch this stays inside the minute the website waits for a job check.
    context_timeout_seconds: float = 15.0
    context_attempts: int = 2
    # Paid reads a day the landing page's job preview may use, across all visitors.
    # Signed-in users have their own allowance, so this cannot starve them.
    preview_rendered_reads_per_day: int = 20

    # Collect jobs from company careers sites once a day inside the API. Unset:
    # on in production only, so a laptop pointed at a shared database does not
    # collect as well. Set CAREER_JOBS_AUTO_COLLECT=true or false to override.
    career_jobs_auto_collect: bool | None = None

    @property
    def collects_career_jobs(self) -> bool:
        if self.career_jobs_auto_collect is not None:
            return self.career_jobs_auto_collect
        return self.environment == "production"

    # Gmail (read-only). Created in Google Cloud Console; without them the
    # "Connect Gmail" button reports that Gmail is not set up.
    google_client_id: str | None = None
    google_client_secret: str | None = None
    google_redirect_uri: str = "http://localhost:8000/api/v1/inbox/gmail/callback"
    # Where the browser is sent back to after Google's consent screen.
    dashboard_url: str = "http://localhost:3000"
    # The extension's page on the Chrome Web Store, linked from emails.
    extension_store_url: str = (
        "https://chromewebstore.google.com/detail/bbpdnhlpapbkiadfdnkhacamojlkfbjl"
    )
    # How far back the first sync of a newly connected inbox looks.
    inbox_lookback_days: int = 15

    # Email (see core/email.py). Gmail is used when its refresh token is set,
    # else Resend when its key is set; with neither, nothing is sent.
    # Gmail sends from the account that signed in to make this token (with the
    # Google client above); get one with `python -m backend.scripts.gmail_sender_token`.
    gmail_sender_refresh_token: str | None = None
    resend_api_key: str | None = None
    # With Gmail: "Rolesetu <that-account@gmail.com>". With Resend: an address on
    # a domain verified in Resend (the default only reaches the Resend account).
    email_from: str = "Rolesetu <onboarding@resend.dev>"
    # Where a reply goes (the email asks people to reply to be taken off the list).
    email_reply_to: str | None = None
    email_timeout_seconds: float = 10.0
    # How long after someone first signs in they get the founder's one-time
    # note (modules/feedback).
    feedback_email_delay_hours: float = 3.0

    # Social posting from the admin panel (modules/social). Each platform's
    # "Connect" button stays disabled until its app id and secret are set.
    # Where the admin panel lives: the browser returns there after a platform's consent screen.
    admin_url: str = "http://localhost:3003"
    # This API's own public address. Instagram and Facebook download post images from it.
    public_api_url: str = "http://localhost:8000"
    linkedin_client_id: str | None = None
    linkedin_client_secret: str | None = None
    linkedin_redirect_uri: str = "http://localhost:8000/api/v1/admin/social/linkedin/callback"
    # LinkedIn's REST API is versioned by month (YYYYMM); each version works for about a year.
    linkedin_api_version: str = "202608"
    meta_app_id: str | None = None
    meta_app_secret: str | None = None
    meta_redirect_uri: str = "http://localhost:8000/api/v1/admin/social/meta/callback"
    meta_graph_version: str = "v23.0"
    # Added to every post's text, so people can click through. Its own setting, so a
    # laptop posting from a local API still links to the real site.
    social_link_url: str = "https://rolesetu.tech"
    # The public site's address. Job page URLs sent to Google's Indexing API are built from it.
    site_url: str = "https://rolesetu.tech"
    # Google Indexing API: a service account's key (the JSON file's contents). The account
    # must be an Owner of the site in Search Console. Unset: Google is not told.
    google_indexing_key: str | None = None
    # Google's default quota for publish calls per day.
    indexing_daily_limit: int = 200
    # IndexNow (Bing, Yandex, Seznam, Naver). Public, not a secret: the site serves it as
    # /<key>.txt from dashboard/public, so changing it means renaming that file. Empty: off.
    indexnow_key: str = "a108cef8870377e89cbf7a04ead49125"
    # Bing Webmaster Tools, Settings -> API access. For the search report in the admin panel.
    bing_webmaster_key: str | None = None
    social_timeout_seconds: float = 20.0
    # Sending a reel's file to YouTube takes longer than an ordinary request.
    social_upload_timeout_seconds: float = 180.0
    # Reels uploaded in the admin panel; Instagram allows up to 300 MB, Render has 512 MB.
    social_video_max_mb: int = 100
    # YouTube Shorts: a Google Cloud "Web application" OAuth client with the
    # YouTube Data API v3 enabled.
    youtube_client_id: str | None = None
    youtube_client_secret: str | None = None
    youtube_redirect_uri: str = "http://localhost:8000/api/v1/admin/social/youtube/callback"
    # Shared with the outside scheduler (GitHub Actions) that wakes the API to post
    # what is due. Unset: the wake-up route is off.
    cron_secret: str | None = None
    # Publish scheduled posts from inside the API. Unset: on in production only,
    # so a laptop pointed at a shared database does not publish as well.
    social_auto_publish: bool | None = None

    @property
    def publishes_social_posts(self) -> bool:
        if self.social_auto_publish is not None:
            return self.social_auto_publish
        return self.environment == "production"

    # Extra folder searched for fonts when a resume's own font lacks a letter.
    font_dir: str | None = None
    model_cache_dir: str = ".model_cache"
    llm_key_check_timeout_seconds: float = 10.0
    # The commit this server runs, set by Render on every deploy. /health reports it.
    render_git_commit: str | None = None

    # Symmetric key (Fernet) used to encrypt user-supplied API keys at rest.
    encryption_key: str | None = None

    # Razorpay. The key id is public (the checkout shows it); the key secret signs
    # and checks payments and never leaves the server. Payments are off unless both
    # are set. The webhook secret is a third value, chosen when the webhook is added
    # in the Razorpay dashboard; without it the webhook route refuses every call.
    razorpay_key_id: str | None = None
    razorpay_key_secret: str | None = None
    razorpay_webhook_secret: str | None = None
    # A Razorpay offer (made in the Razorpay Dashboard: flat ₹50 off, Subscriptions,
    # first payment only) attached to autopay started with a referral reward, so the
    # first charge is ₹149. Unset: referral rewards do not lower autopay.
    razorpay_referral_offer_id: str | None = None
    # One reminder email this long after someone opened the payment window and left.
    payment_reminder_after_minutes: int = 60
    razorpay_timeout_seconds: float = 10.0

    # Observability
    sentry_dsn: str | None = None
    langfuse_public_key: str | None = None
    langfuse_secret_key: str | None = None

    @model_validator(mode="after")
    def production_stays_quiet(self) -> Self:
        # A production process must not echo SQL or leave the debug flag on,
        # even when DEBUG was left unset.
        if self.environment == "production":
            self.debug = False
        return self

    @model_validator(mode="after")
    def razorpay_keys_come_in_pairs(self) -> Self:
        # One without the other would show a checkout whose payments can never be
        # checked, so a half-set pair stops the server at startup.
        if bool(self.razorpay_key_id) != bool(self.razorpay_key_secret):
            raise ValueError("Set both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or neither.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
