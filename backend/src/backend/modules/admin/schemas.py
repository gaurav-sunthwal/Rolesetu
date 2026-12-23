import uuid
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from backend.modules.profiles.schemas import ProfileRead


class AccountDeleted(BaseModel):
    # False when the data is gone but the Firebase sign-in still has to be removed by hand.
    sign_in_removed: bool
    note: str | None = None


class AdminRead(BaseModel):
    email: str


class DomainCatalogAdminRead(BaseModel):
    """A skill dictionary generated once for a field and reused for every user in it."""

    field_key: str
    version: int
    source: str
    catalog_text: str
    core_skill_names: list[str]
    created_at: datetime | None


class DayCount(BaseModel):
    day: date
    signups: int
    job_checks: int


class SourceCount(BaseModel):
    label: str | None = Field(description="None: not known (no tag, no referrer, no answer).")
    users: int


class SignupSources(BaseModel):
    """How the people who signed up in the last `days` found Rolesetu."""

    days: int
    signups: int
    heard_about: list[SourceCount]
    utm_source: list[SourceCount]
    referrer: list[SourceCount]


class TrafficCount(BaseModel):
    channel: str | None = Field(default=None, description="search, ai, referral; None: direct.")
    source: str | None = None
    landing: str | None = None
    visitors: int


class SiteTraffic(BaseModel):
    """Where website visitors came from in the last `days`: one per browser per day."""

    days: int
    visitors: int
    channels: list[TrafficCount]
    sources: list[TrafficCount]
    # Pages that search engines and AI assistants sent people to.
    landings: list[TrafficCount]


class TrafficDay(BaseModel):
    day: date
    search: int = 0
    ai: int = 0
    referral: int = 0
    direct: int = 0


class TrafficSource(BaseModel):
    channel: str | None = Field(default=None, description="search, ai, referral; None: direct.")
    source: str | None = None
    visitors: int
    previous: int = Field(description="Visitors from this source in the period before.")
    signups: int = Field(description="Accounts created in the period from this source.")


class TrafficLanding(BaseModel):
    landing: str
    visitors: int
    search: int = 0
    ai: int = 0
    referral: int = 0
    direct: int = 0


class TrafficCampaign(BaseModel):
    source: str | None = None
    medium: str | None = None
    campaign: str | None = None
    content: str | None = None
    visitors: int


class TrafficLabel(BaseModel):
    label: str | None = Field(default=None, description="None: not known.")
    visitors: int


class TrafficReport(BaseModel):
    """Everything about website visitors in the last `days`, one per browser per day.
    With `source` set, the visits are only those from that source."""

    days: int
    source: str | None = None
    day: date | None = Field(
        default=None, description="Set when one day was picked: all but `daily` is that day."
    )
    visitors: int
    previous_visitors: int = Field(
        description="Visitors in the `days` before this period, or the day before `day`."
    )
    today: int
    signups: int
    daily: list[TrafficDay]
    sources: list[TrafficSource]
    landings: list[TrafficLanding]
    campaigns: list[TrafficCampaign]
    devices: list[TrafficLabel]
    countries: list[TrafficLabel]


class CrawlerCount(BaseModel):
    bot: str | None = None
    kind: str | None = Field(default=None, description="ai or search")
    path: str | None = None
    hits: int
    last_day: date | None = None


class CrawlerTraffic(BaseModel):
    """Fetches of public pages by known AI and search crawlers in the last `days`."""

    days: int
    hits: int
    llms_txt_hits: int
    bots: list[CrawlerCount]
    paths: list[CrawlerCount]


class DailyActivity(BaseModel):
    day: date
    signups: int
    job_checks: int
    applications: int


class SiteReads(BaseModel):
    """Job links visitors pasted on the landing page in the last day, by site."""

    host: str
    read: int
    failed: int
    paid: int


class AdminStats(BaseModel):
    users: int
    users_with_profile: int
    job_checks: int
    applications: int
    gmail_connected: int
    # Users whose browser extension is connected to their account, and how many
    # of those it has been used by in the last seven days.
    extension_connected: int
    extension_active_week: int
    waitlist: int
    # The last 24 hours: people who did anything, job checks, applications tracked.
    active_users_today: int
    job_checks_today: int
    applications_today: int
    # Website visitors (one per browser per day), and extension users: signed-in
    # people plus active browsers that are not signed in.
    visitors_today: int
    extension_people_today: int
    extension_browsers_unsigned_today: int
    previews_today: int
    errors_today: int
    # Reads through the paid page reader in the last day, by visitors and by users.
    paid_reads_today: int
    daily: list[DayCount]
    sites: list[SiteReads]


class AdminUserRow(BaseModel):
    id: uuid.UUID
    email: str
    name: str | None
    created_at: datetime
    has_profile: bool
    resumes: int
    job_checks: int
    applications: int
    gmail_connected: bool
    extension_connected: bool
    # When an admin last emailed this person from the panel.
    last_emailed_at: datetime | None
    last_check_at: datetime | None


class AdminJobCheck(BaseModel):
    id: uuid.UUID
    role: str | None
    company: str | None
    url: str | None
    status: str
    score: int | None
    created_at: datetime


class AdminAtsUploadRow(BaseModel):
    """A resume sent to the ATS checker, in the list of everyone's uploads."""

    id: uuid.UUID
    created_at: datetime
    # Set when a signed-in user sent it.
    user_id: uuid.UUID | None
    user_email: str | None
    # The name and email read from the resume, when it had them.
    name: str | None
    email: str | None
    kind: str
    size_bytes: int
    outcome: str
    score: int | None


class AdminJobCheckRow(BaseModel):
    """A job check in the list of everyone's checks."""

    id: uuid.UUID
    created_at: datetime
    user_id: uuid.UUID
    user_email: str
    role: str | None
    company: str | None
    url: str | None
    status: str
    score: int | None
    error: str | None
    # True when the page had to be read through the paid reader.
    paid_read: bool


class AdminApplicationRow(BaseModel):
    """A tracked application in the list of everyone's applications."""

    id: uuid.UUID
    created_at: datetime
    user_id: uuid.UUID
    user_email: str
    role: str
    company: str
    status: str
    match_score: int | None
    applied_at: datetime | None


class AdminPreviewRow(BaseModel):
    """A job link a visitor pasted on the landing page. Belongs to no user."""

    id: uuid.UUID
    created_at: datetime
    host: str | None
    title: str | None
    company: str | None
    read: bool
    # "direct", "rendered" (the paid reader) or None when it was never fetched.
    reader: str | None


class AdminApplication(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role: str
    company: str
    status: str
    match_score: int | None
    applied_at: datetime | None
    created_at: datetime


class AdminResume(BaseModel):
    """About the file. The PDF itself is opened separately."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    filename: str
    size_bytes: int
    status: str
    created_at: datetime


class AdminUserDetail(BaseModel):
    """What support needs to help someone. Deliberately without anything read
    from the user's Gmail (Google's rules do not allow people to read it). The
    resume file is fetched on its own, only when an admin chooses to open it.
    """

    user: AdminUserRow
    profile: ProfileRead | None
    job_checks: list[AdminJobCheck]
    applications: list[AdminApplication]
    resumes: list[AdminResume]
    gmail_last_synced_at: datetime | None
    # Emails admins sent this person from the panel (never anything from their Gmail).
    panel_emails: list["OutreachRead"]


class WaitlistRow(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    created_at: datetime


class ErrorGroup(BaseModel):
    """One problem: every event with the same cause, counted together."""

    fingerprint: str
    source: str
    level: str
    route: str | None
    method: str | None
    status: int | None
    code: str | None
    message: str
    events: int
    first_at: datetime
    last_at: datetime


class ErrorSummary(BaseModel):
    groups: list[ErrorGroup]
    # How many events each source produced in the period, whatever the filter.
    by_source: dict[str, int]


class AiCallSummary(BaseModel):
    total: int
    failed: int
    # Calls paid for by the user's own Gemini key rather than Rolesetu's.
    own_key: int
    input_tokens: int
    output_tokens: int
    # How many calls each source made in the period, whatever the filter.
    by_source: dict[str, int]


class AiCallRead(BaseModel):
    id: uuid.UUID
    created_at: datetime
    user_id: uuid.UUID | None
    user_email: str | None
    source: str
    purpose: str
    model: str | None
    own_key: bool
    ok: bool
    error: str | None
    input_tokens: int | None
    output_tokens: int | None
    duration_ms: int


class ErrorEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source: str
    level: str
    route: str | None
    method: str | None
    status: int | None
    code: str | None
    message: str
    stack: str | None
    created_at: datetime


class OutreachRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    admin_email: str
    kind: str
    subject: str
    status: str
    error: str | None
    created_at: datetime


EmailKind = Literal["extension_nudge", "founder_note"]


class EmailCompose(BaseModel):
    """What the admin wrote. {first_name} is replaced for each person.

    `kind` says what is added after the message: the extension's store link
    and how to connect it (extension_nudge), or only the sign-off (founder_note).
    """

    subject: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=5000)]
    kind: EmailKind = "extension_nudge"


class EmailTemplate(BaseModel):
    """A ready-made email for one person, already filled in with what they have done."""

    id: str
    label: str
    hint: str
    kind: EmailKind
    subject: str
    message: str
    recommended: bool


class EmailDefaults(BaseModel):
    subject: str
    message: str
    placeholder: str
    # People a bulk send would reach now, and the most one send will email.
    recipients: int
    max_per_send: int
    # False when no email provider is set up, so nothing can be sent.
    configured: bool


class BulkQueued(BaseModel):
    queued: int


# The user detail names OutreachRead before it is defined above.
AdminUserDetail.model_rebuild()


# ── PostHog product analytics ─────────────────────────────────────────────────


class PosthogRow(BaseModel):
    label: str
    events: int
    people: int


class PosthogBreakdown(BaseModel):
    """One table: where people came from, which pages, which browsers..."""

    key: str
    title: str
    rows: list[PosthogRow]


class PosthogDay(BaseModel):
    day: str  # YYYY-MM-DD
    people: int
    pageviews: int
    extension_events: int


class PosthogPerson(BaseModel):
    distinct_id: str
    email: str | None
    name: str | None
    first_seen: datetime
    last_seen: datetime
    came_from: str | None
    utm_source: str | None
    country: str | None
    browser: str | None
    pageviews: int
    events: int
    url: str


class PosthogRecording(BaseModel):
    id: str
    person: str | None
    start_time: datetime
    duration_seconds: int
    start_url: str | None
    url: str


class PosthogError(BaseModel):
    """One kind of error, counted: a website exception or an extension failure."""

    source: Literal["website", "extension"]
    error: str
    # The page it happened on (website) or the extension's version.
    detail: str | None
    events: int
    people: int
    last_seen: datetime


class PosthogReport(BaseModel):
    """Everything on the admin panel's analytics page, for one period. When PostHog
    is not connected, `configured` is false and the rest is empty."""

    configured: bool
    project_url: str | None = None
    days: int
    people: int = 0
    signed_in_people: int = 0
    pageviews: int = 0
    sessions: int = 0
    extension_events: int = 0
    daily: list[PosthogDay] = []
    breakdowns: list[PosthogBreakdown] = []
    people_list: list[PosthogPerson] = []
    recordings: list[PosthogRecording] = []
    errors: list[PosthogError] = []
    errors_url: str | None = None
    # Sections that could not be read, with why: the rest of the page still shows.
    problems: list[str] = []


class PosthogFact(BaseModel):
    label: str
    value: str


class PosthogUserEvent(BaseModel):
    at: datetime
    event: str
    where: str | None


class PosthogUser(BaseModel):
    """One Rolesetu user as PostHog knows them: first touch, device, latest events."""

    configured: bool
    found: bool = False
    person_url: str | None = None
    facts: list[PosthogFact] = []
    events: list[PosthogUserEvent] = []
    recordings: list[PosthogRecording] = []
    problems: list[str] = []
