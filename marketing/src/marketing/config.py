"""Settings, read from the environment (or marketing/.env) once at start-up."""

from functools import lru_cache
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]

Channel = Literal[
    "instagram", "facebook", "youtube", "x", "linkedin", "reddit_reply", "reddit_post"
]
CHANNELS: tuple[Channel, ...] = (
    "instagram",
    "facebook",
    "youtube",
    "x",
    "linkedin",
    "reddit_reply",
    "reddit_post",
)
# Reddit bans accounts for automated self-promotion, so a person always reads these first.
NEVER_AUTO: frozenset[Channel] = frozenset({"reddit_reply", "reddit_post"})


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    data_dir: Path = ROOT / "data"
    brand_dir: Path = ROOT / "brand"
    studio_dir: Path = ROOT / "studio"

    # Channels the agent writes for. One that is not connected still gets drafts,
    # to post by hand from the preview.
    channels: list[Channel] = list(CHANNELS)
    timezone: str = "Asia/Kolkata"
    # Local time each channel publishes at. Approved later than that, it goes out at the next tick.
    slots: dict[str, str] = {
        "linkedin": "09:30",
        "youtube": "18:00",
        "instagram": "19:00",
        "facebook": "19:15",
        "x": "20:00",
        "reddit_post": "20:30",
    }
    # Hour (local) after which the day's content is planned, if it has not been yet.
    plan_hour: int = 7
    # The weekday (0 = Monday) the weekly Reddit project post is written.
    reddit_post_weekday: int = 6
    reddit_replies_per_day: int = 3
    # Drafts the agent may write for one channel on one day, counting redos and critic rejections.
    max_attempts_per_channel: int = 3

    llm_api_key_1: str | None = None
    llm_api_key_2: str | None = None
    # gemini-2.5-flash is closed to new API projects (2026-11), so it is not in the list.
    llm_models: list[str] = ["gemini-flash-latest", "gemini-3.5-flash", "gemini-flash-lite-latest"]
    llm_timeout_seconds: float = 60.0

    tts_voice: str = "en-IN-PrabhatNeural"
    # Browser tabs drawing frames at once. Fewer is slower but survives a busy or small
    # machine (an 8 GB laptop with other apps open); empty lets Remotion choose.
    render_concurrency: int | None = None

    telegram_bot_token: str | None = None
    telegram_chat_id: str | None = None
    auto_approve: list[Channel] = []

    r2_account_id: str | None = None
    r2_access_key_id: str | None = None
    r2_secret_access_key: str | None = None
    r2_bucket: str | None = None

    meta_graph_version: str = "v23.0"
    meta_page_token: str | None = None
    instagram_user_id: str | None = None

    youtube_client_id: str | None = None
    youtube_client_secret: str | None = None

    # X: an OAuth 2.0 app; the secret is set for "confidential" (web/bot) apps.
    x_client_id: str | None = None
    x_client_secret: str | None = None

    linkedin_api_version: str = "202608"
    linkedin_access_token: str | None = None

    reddit_client_id: str | None = None
    reddit_client_secret: str | None = None
    reddit_username: str | None = None
    reddit_password: str | None = None

    http_timeout_seconds: float = 30.0

    # --- The reel server (`marketing serve`), used from the admin panel ---------
    # Firebase project of the admin panel's sign-in, and who may use the server.
    firebase_project_id: str | None = None
    admin_emails: list[str] = []
    # Pages allowed to call the server from a browser.
    admin_origins: list[str] = ["http://localhost:3003"]
    # Signs short-lived video links. Set it on a server, so links survive a restart.
    server_secret: str | None = None
    # Largest video a person may upload, in megabytes.
    max_upload_mb: int = 300

    @field_validator("auto_approve")
    @classmethod
    def _reddit_is_never_automatic(cls, value: list[Channel]) -> list[Channel]:
        refused = [c for c in value if c in NEVER_AUTO]
        if refused:
            raise ValueError(f"{', '.join(refused)} cannot be auto-approved; Reddit bans for it.")
        return value

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.timezone)

    @property
    def db_path(self) -> Path:
        return self.data_dir / "marketing.db"

    @property
    def llm_keys(self) -> list[str]:
        return [k for k in (self.llm_api_key_1, self.llm_api_key_2) if k]

    def channel_ready(self, channel: Channel) -> bool:
        """True when the keys a channel needs to publish are all set."""
        if channel in ("instagram", "facebook"):
            return bool(
                self.meta_page_token
                and (channel == "facebook" or self.instagram_user_id)
                and self.r2_account_id
                and self.r2_access_key_id
                and self.r2_secret_access_key
                and self.r2_bucket
            )
        if channel == "youtube":
            return bool(self.youtube_client_id and self.youtube_client_secret)
        if channel == "linkedin":
            return bool(self.linkedin_access_token)
        if channel == "x":
            return bool(self.x_client_id)
        return bool(
            self.reddit_client_id
            and self.reddit_client_secret
            and self.reddit_username
            and self.reddit_password
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
