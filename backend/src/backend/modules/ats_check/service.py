"""Scores how well a resume will read to an applicant tracking system (ATS) and
the recruiter behind it, from the resume alone, with code.

Modelled on what the established checkers publish (Resume Worded, Enhancv,
Rezi): 14 checks in 5 groups, weighted by how much they matter. Most points are
earned bullet by bullet (numbers, action verbs, length, filler, pronouns), so a
resume only scores high when most of its lines are strong, not when it merely
has the right headings. A check earns points in proportion to how much of the
resume passes it, and says which lines cost them.

Scored in memory; a copy of what was sent is kept in R2 for admins (uploads.py).
"""

import asyncio
import hashlib
import re
import uuid
from collections import Counter
from dataclasses import dataclass
from datetime import timedelta

from backend.core.exceptions import PlanLimitError, RateLimitedError, ValidationFailedError
from backend.modules.ats_check import leads, uploads
from backend.modules.ats_check.schemas import AtsCheck, AtsItem, AtsSkill, Group, Status
from backend.modules.feature_usage import service as usage
from backend.modules.matches.local.catalog import find_skills
from backend.modules.resumes import service as resumes_service
from backend.modules.resumes.extraction.lines import Line, strip_bullet
from backend.modules.resumes.extraction.parser import MIN_TEXT_CHARACTERS, parse_lines
from backend.modules.resumes.extraction.sections import split_sections
from backend.modules.resumes.parsed import ParsedResume
from backend.modules.throttle import service as throttle

MAX_PDF_BYTES = 2 * 1024 * 1024
MAX_TEXT_CHARS = 20_000
# Checks a day on the ATS checker; the resume editor's own ATS bar is not counted.
FREE_CHECKS_PER_DAY = 5
PRO_CHECKS_PER_DAY = 50
MAX_TIPS = 5
MAX_SKILLS = 24
MAX_EXAMPLES = 3
_EVIDENCE_LIMIT = 160

SIGNED_OUT_LIMIT = (
    f"You've used today's {FREE_CHECKS_PER_DAY} free ATS checks. Sign up free for "
    f"{FREE_CHECKS_PER_DAY} more every day, or go Pro for {PRO_CHECKS_PER_DAY} a day."
)
FREE_LIMIT = (
    f"You've used today's {FREE_CHECKS_PER_DAY} free ATS checks. Go Pro to check "
    f"{PRO_CHECKS_PER_DAY} times a day, or come back tomorrow."
)
# Signing up doesn't reset a resume's count, so this one offers Pro, not sign-up.
RESUME_LIMIT = (
    f"This resume has been checked {FREE_CHECKS_PER_DAY} times today. Go Pro to check it "
    f"{PRO_CHECKS_PER_DAY} times a day, or come back tomorrow."
)
PRO_LIMIT = (
    f"You've run {PRO_CHECKS_PER_DAY} ATS checks today, Pro's daily limit. Come back tomorrow."
)

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")
_LINKEDIN = re.compile(r"linkedin\.com/", re.IGNORECASE)
_NUMBER = re.compile(r"\d")
# "June 2022 – Present": a date line that sits among a project's bullets.
_DATE_LINE = re.compile(
    r"^[A-Za-z]{3,9}\.?\s+\d{4}\s*[–—-]\s*(?:[A-Za-z]{3,9}\.?\s*\d{0,4}|\d{4})$"
)
_WORD = re.compile(r"[A-Za-z][A-Za-z'+#.-]*")

# Verbs that open a bullet with what the person did.
_ACTION_VERBS = frozenset(
    """accelerated achieved added analysed analyzed architected authored automated boosted
    built championed coached conducted configured consolidated containerised containerized
    created cut debugged decreased
    defined delivered deployed designed developed directed doubled drove earned enabled
    engineered established expanded generated grew guided halved hired identified implemented
    improved increased initiated integrated introduced launched led lowered maintained managed
    mentored migrated modernised modernized negotiated optimised optimized orchestrated
    organised organized overhauled owned pioneered planned produced prototyped published raised
    rebuilt redesigned reduced refactored resolved restructured revamped saved scaled secured
    shipped simplified solved spearheaded standardised standardized streamlined taught tested
    trained transformed tripled upgraded won wrote""".split()  # noqa: SIM905 (readable as prose)
)
# Phrases that describe a duty instead of a result.
_DUTY_PHRASES = (
    "responsible for", "duties included", "duties include", "tasked with", "worked on",
    "helped", "assisted", "involved in", "participated in", "in charge of",
)  # fmt: skip
# Words that take room and add nothing.
_FILLER = frozenset(
    [
        "very",
        "really",
        "various",
        "successfully",
        "effectively",
        "several",
        "etc",
        "basically",
        "actually",
        "just",
        "quite",
        "extremely",
        "highly",
    ]
)
# Claims every resume makes, which recruiters skip.
_BUZZWORDS = (
    "hardworking", "hard-working", "team player", "go-getter", "detail-oriented",
    "detail oriented", "results-driven", "results driven", "self-motivated", "self motivated",
    "think outside the box", "synergy", "dynamic", "passionate", "proactive", "go-to person",
    "fast learner", "quick learner", "excellent communication skills", "best of breed",
    "ninja", "rockstar", "guru", "motivated individual",
)  # fmt: skip
_PRONOUNS = frozenset({"me", "my", "mine", "myself", "we", "our", "ours"})


@dataclass(frozen=True)
class Checker:
    """Who is checking: a signed-out visitor (by hashed address) or a signed-in user."""

    client_hash: str
    user_id: uuid.UUID | None = None
    pro: bool = False


async def _record(who: Checker, action: str, **extra: str | int | None) -> None:
    await usage.record(
        "ats",
        action,
        user_id=who.user_id,
        # Signed in, the account is who it is; the address would only add a guess.
        client_hash=None if who.user_id else who.client_hash,
        **extra,  # type: ignore[arg-type]
    )


# Saves that outlive their request; held here so they aren't garbage-collected mid-save.
_saving: set[asyncio.Task[None]] = set()


def _record_later(who: Checker, action: str, **extra: str | int | None) -> None:
    """Logs a use after the answer has gone out: one database write fewer to wait for."""
    task = asyncio.create_task(_record(who, action, **extra))
    _saving.add(task)
    task.add_done_callback(_saving.discard)


def _keep_contact_later(who: Checker, resume: "_Resume", score: int) -> None:
    """The name and email on the resume, saved after the answer has gone out. The page
    tells people this; nothing else from the resume is kept."""
    email = _email_on(resume.text)
    if not email:
        return
    task = asyncio.create_task(
        leads.remember_from_resume(
            email=email,
            name=(resume.parsed.full_name or "").strip()[:60] or None,
            score=score,
            client_hash=who.client_hash,
        )
    )
    _saving.add(task)
    task.add_done_callback(_saving.discard)


def _keep_upload_later(
    who: Checker,
    data: bytes,
    kind: str,
    outcome: str,
    text: str,
    resume: "_Resume | None" = None,
    score: int | None = None,
) -> None:
    """A copy of what was sent, in R2, for the admin's ATS uploads page."""
    uploads.keep_later(
        data=data,
        kind=kind,
        outcome=outcome,
        client_hash=who.client_hash,
        user_id=who.user_id,
        score=score,
        email=_email_on(text),
        name=((resume.parsed.full_name or "").strip()[:60] or None) if resume else None,
    )


def _email_on(text: str) -> str | None:
    found = _EMAIL.search(text)
    return found.group(0).lower()[:254] if found else None


async def _limit(who: Checker, email: str | None = None) -> None:
    """5 a day, 50 on Pro, counted three ways so a new tab, browser profile or account
    doesn't start over: per network signed out, per account signed in, and (once the
    resume is read, with `email`) per email address on the resume, whoever checks it.
    Past the free limit the API answers 402, so the site offers sign-up or Pro."""
    if email is not None:
        # write_counters.scope is varchar(8): "ats-email" broke every check with an email.
        scope, subject = "ats-mail", hashlib.sha256(email.encode()).hexdigest()
    elif who.user_id is None:
        scope, subject = "ats-out", who.client_hash
    else:
        scope, subject = "ats-user", str(who.user_id)
    if who.pro:
        limit, message = PRO_CHECKS_PER_DAY, PRO_LIMIT
    else:
        limit = FREE_CHECKS_PER_DAY
        if email is not None:
            message = RESUME_LIMIT
        else:
            message = FREE_LIMIT if who.user_id else SIGNED_OUT_LIMIT
    try:
        await throttle.count_write(scope, subject, limit, per=timedelta(days=1), message=message)
    except RateLimitedError:
        await _record(who, "limit", detail="pro" if who.pro else "free")
        if who.pro:
            raise
        raise PlanLimitError(message) from None


@dataclass(frozen=True)
class _Resume:
    text: str
    parsed: ParsedResume
    headings: frozenset[str]
    # Each role (and, without roles, each project) with its bullets.
    roles: list[tuple[str, list[str]]]
    # Experience and project bullets (the line, where it is from).
    bullets: list[tuple[str, str]]
    # Bullets plus the summary: the lines written in the person's own voice.
    prose: list[str]


def _lines_of(description: str | None) -> list[str]:
    lines = [strip_bullet(line) for line in (description or "").splitlines()]
    return [line for line in lines if len(line.split()) >= 3 and not _DATE_LINE.match(line)]


def _read(text: str) -> _Resume:
    """Pasted text has no fonts, so headings are found by their words alone."""
    lines = [Line(text=line) for line in text.splitlines() if line.strip()]
    parsed = parse_lines(lines)
    sections = split_sections(lines)
    jobs = [
        (
            " at ".join(p for p in (job.title, job.company) if p) or "A role",
            _lines_of(job.description),
        )
        for job in parsed.experience
    ]
    projects = [
        (f"{project.name} project" if project.name else "A project", _lines_of(project.description))
        for project in parsed.projects
    ]
    bullets = [(line, where) for where, lines_ in jobs + projects for line in lines_]
    summary = [line.flat for line in sections.get("summary", []) if line.flat]
    return _Resume(
        text=text,
        parsed=parsed,
        headings=frozenset(sections),
        roles=jobs or projects,
        bullets=bullets,
        prose=[line for line, _ in bullets] + summary,
    )


def _scaled(worth: int, share: float, full_at: float) -> float:
    """Points in proportion to how much passes, full once `full_at` of it does."""
    return worth * min(share / full_at, 1.0) if full_at else float(worth)


def _item(
    key: str,
    group: Group,
    label: str,
    earned: float,
    worth: int,
    detail: str,
    fix: str,
    examples: list[str] | None = None,
) -> AtsItem:
    points = max(0, min(worth, round(earned)))
    status: Status = "pass" if points >= worth else "warn" if points >= worth * 0.4 else "fail"
    return AtsItem(
        key=key,
        group=group,
        label=label,
        status=status,
        points=points,
        max_points=worth,
        detail=detail,
        fix=None if status == "pass" else fix,
        examples=[] if status == "pass" else (examples or [])[:MAX_EXAMPLES],
    )


def _no_bullets(key: str, group: Group, label: str, worth: int) -> AtsItem:
    return _item(
        key,
        group,
        label,
        0,
        worth,
        "No experience or project bullets found.",
        "Describe each role and project in 2 to 6 bullets, one result per bullet.",
    )


# A strong one-page resume has 10 or more bullets. Line-by-line checks earn in
# proportion up to that, so a resume can't score well by having little to judge.
FULL_DEPTH_BULLETS = 10
_LINE_CHECKS = frozenset(
    {"numbers", "verbs", "repetition", "duties", "bullet_length", "buzzwords", "pronouns", "filler"}
)


def _judged_on(item: AtsItem, bullets: int) -> AtsItem:
    depth = min(bullets / FULL_DEPTH_BULLETS, 1.0)
    if item.key not in _LINE_CHECKS or depth == 1.0 or not bullets:
        return item
    return _item(
        item.key,
        item.group,
        item.label,
        item.points * depth,
        item.max_points,
        f"{item.detail} Judged on only {bullets} bullets, so it earns up to "
        f"{round(item.max_points * depth)} of {item.max_points}.",
        item.fix
        or "Write more bullets: aim for 10 or more across your roles and projects, "
        "each with one result.",
        item.examples,
    )


def _first_word(line: str) -> str:
    return line.split()[0].lower().strip(",.:;()") if line.split() else ""


# --- Impact: what the bullets prove --------------------------------------------


def _quantified(resume: _Resume) -> AtsItem:
    if not resume.bullets:
        return _no_bullets("numbers", "impact", "Quantified results", 15)
    missing = [line for line, _ in resume.bullets if not _NUMBER.search(line)]
    total = len(resume.bullets)
    measured = total - len(missing)
    return _item(
        "numbers",
        "impact",
        "Quantified results",
        _scaled(15, measured / total, 0.7),
        15,
        f"{measured} of {total} bullets have a number. Strong resumes quantify most of them.",
        "Add a number to each bullet that can carry one: users, time saved, money, % change, "
        "team size.",
        missing,
    )


def _verbs(resume: _Resume) -> AtsItem:
    if not resume.bullets:
        return _no_bullets("verbs", "impact", "Bullets start with an action", 10)
    weak = [line for line, _ in resume.bullets if _first_word(line) not in _ACTION_VERBS]
    total = len(resume.bullets)
    return _item(
        "verbs",
        "impact",
        "Bullets start with an action",
        _scaled(10, (total - len(weak)) / total, 0.9),
        10,
        f"{total - len(weak)} of {total} bullets start with a strong verb.",
        "Open every bullet with what you did, like “Built”, “Led” or “Reduced”.",
        weak,
    )


def _repetition(resume: _Resume) -> AtsItem:
    openers = Counter(
        _first_word(line) for line, _ in resume.bullets if _first_word(line) in _ACTION_VERBS
    )
    repeated = {verb: count for verb, count in openers.items() if count > 2}
    extra = sum(count - 2 for count in repeated.values())
    return _item(
        "repetition",
        "impact",
        "Varied action verbs",
        5 - extra,
        5,
        "No verb opens more than two bullets."
        if not repeated
        else f"{len(repeated)} verbs open three or more bullets.",
        "Vary your verbs: the same opener on every line reads as a template.",
        [f"“{verb.capitalize()}” opens {count} bullets" for verb, count in repeated.items()],
    )


def _results_not_duties(resume: _Resume) -> AtsItem:
    duties = [
        line
        for line, _ in resume.bullets
        if any(phrase in line.lower() for phrase in _DUTY_PHRASES)
    ]
    return _item(
        "duties",
        "impact",
        "Results, not duties",
        5 - 2 * len(duties),
        5,
        "No bullet reads as a job duty."
        if not duties
        else f"{len(duties)} bullets describe a duty instead of a result.",
        "Replace “Responsible for” and “Worked on” with what changed because of you.",
        duties,
    )


# --- Brevity: easy to scan -----------------------------------------------------


def _bullet_length(resume: _Resume) -> AtsItem:
    if not resume.bullets:
        return _no_bullets("bullet_length", "brevity", "Bullet length", 8)
    long = [line for line, _ in resume.bullets if len(line.split()) > 25]
    total = len(resume.bullets)
    return _item(
        "bullet_length",
        "brevity",
        "Bullet length",
        _scaled(8, (total - len(long)) / total, 0.9),
        8,
        f"{len(long)} of {total} bullets run past 25 words." if long else "Every bullet is short.",
        "Keep each bullet to one or two lines, under 25 words: one action, one result.",
        [f"{len(line.split())} words: {line}" for line in long],
    )


def _resume_length(resume: _Resume) -> AtsItem:
    words = len(resume.text.split())
    if 400 <= words <= 800:
        earned = 6.0
    elif words < 400:
        earned = 6 * max(0.0, (words - 200) / 200)
    else:
        earned = 6 * max(0.0, (1300 - words) / 500)
    return _item(
        "length",
        "brevity",
        "Resume length",
        earned,
        6,
        f"{words} words. Most strong one-page resumes run 400 to 800.",
        "Add detail to your recent roles and projects."
        if words < 400
        else "Cut older roles and keep the results that matter.",
    )


def _bullets_per_role(resume: _Resume) -> AtsItem:
    if not resume.roles:
        return _no_bullets("bullets_per_role", "brevity", "Bullets per role", 6)
    off = [(name, len(lines)) for name, lines in resume.roles if not 2 <= len(lines) <= 6]
    total = len(resume.roles)
    return _item(
        "bullets_per_role",
        "brevity",
        "Bullets per role",
        _scaled(6, (total - len(off)) / total, 1.0),
        6,
        f"{total - len(off)} of {total} roles have 2 to 6 bullets.",
        "Give each role 2 to 6 bullets: fewer looks thin, more buries the best ones.",
        [f"{name}: {count} bullets" for name, count in off],
    )


# --- Style: words recruiters skip ----------------------------------------------


def _buzzwords(resume: _Resume) -> AtsItem:
    lower = resume.text.lower()
    found = [phrase for phrase in _BUZZWORDS if re.search(rf"\b{re.escape(phrase)}\b", lower)]
    return _item(
        "buzzwords",
        "style",
        "Buzzwords and clichés",
        5 - len(found),
        5,
        "No clichés found." if not found else f"{len(found)} clichés found.",
        "Cut claims like “hardworking” or “team player” and show them with a result instead.",
        [f"“{phrase}”" for phrase in found],
    )


def _pronouns(resume: _Resume) -> AtsItem:
    with_pronouns = [
        line
        for line in resume.prose
        if any(word == "I" or word.lower() in _PRONOUNS for word in _WORD.findall(line))
    ]
    return _item(
        "pronouns",
        "style",
        "No personal pronouns",
        5 - len(with_pronouns),
        5,
        "No “I”, “my” or “we” found."
        if not with_pronouns
        else f"{len(with_pronouns)} lines use “I”, “my” or “we”.",
        "Drop “I”, “my” and “we”: start the line with the verb.",
        with_pronouns,
    )


def _filler(resume: _Resume) -> AtsItem:
    with_filler = [
        line
        for line in resume.prose
        if any(word.lower().strip(".,") in _FILLER for word in _WORD.findall(line))
    ]
    return _item(
        "filler",
        "style",
        "Filler words",
        5 - len(with_filler),
        5,
        "No filler words found."
        if not with_filler
        else f"{len(with_filler)} lines use words like “various” or “successfully”.",
        "Cut words like “very”, “various” and “successfully”: the result says it better.",
        with_filler,
    )


# --- ATS essentials: can it be read and filed -------------------------------------


def _contact(resume: _Resume) -> AtsItem:
    email = bool(_EMAIL.search(resume.text))
    phone = bool(resume.parsed.phone)
    linkedin = bool(resume.parsed.linkedin or _LINKEDIN.search(resume.text))
    missing = [
        name for name, ok in (("email", email), ("phone", phone), ("LinkedIn", linkedin)) if not ok
    ]
    return _item(
        "contact",
        "essentials",
        "Contact details",
        3 * email + 2 * phone + linkedin,
        6,
        "Email, phone and LinkedIn found." if not missing else f"Missing: {', '.join(missing)}.",
        "Put your email, phone and LinkedIn link at the top as plain text, not in a header "
        "or an image.",
    )


def _sections(resume: _Resume) -> AtsItem:
    has = resume.headings
    work = "experience" in has or "projects" in has
    found = [n for n in ("Experience", "Projects", "Education", "Skills") if n.lower() in has]
    missing = [n for n in ("Education", "Skills") if n.lower() not in has]
    if not work:
        missing.insert(0, "Experience")
    return _item(
        "sections",
        "essentials",
        "Standard section headings",
        4 * work + 2 * ("education" in has) + 2 * ("skills" in has),
        8,
        f"Found {', '.join(found)}." if found else "No standard section headings found.",
        "Add plain headings an ATS knows: " + ", ".join(f"“{n}”" for n in missing) + ".",
    )


def _dates(resume: _Resume) -> AtsItem:
    jobs = resume.parsed.experience
    if not jobs:
        return _item(
            "dates", "essentials", "Dates on every role", 0, 6,
            "No work experience found to date.",
            "Add your roles, internships included, each with a start and end month.",
        )  # fmt: skip
    undated = [
        " at ".join(p for p in (job.title, job.company) if p) for job in jobs if not job.start
    ]
    return _item(
        "dates",
        "essentials",
        "Dates on every role",
        _scaled(6, (len(jobs) - len(undated)) / len(jobs), 1.0),
        6,
        f"{len(jobs) - len(undated)} of {len(jobs)} roles have dates.",
        "Give every role a start and end month, like “Jun 2023 – Present”.",
        undated,
    )


# --- Skills: found, and shown in use -------------------------------------------


def _skills(resume: _Resume) -> tuple[AtsItem, list[AtsSkill]]:
    names = list(dict.fromkeys(mention.skill.name for mention in find_skills(resume.text)))
    proof: dict[str, tuple[str, str]] = {}
    for line, where in resume.bullets:
        for mention in find_skills(line):
            proof.setdefault(mention.skill.name, (line[:_EVIDENCE_LIMIT], where))
    skills = [
        AtsSkill(
            name=name,
            proven=name in proof,
            evidence_text=proof[name][0] if name in proof else None,
            evidence_label=proof[name][1] if name in proof else None,
        )
        for name in names
    ]
    count = len(names)
    proven = sum(skill.proven for skill in skills)
    # Enough skills to be found in a search, and most of them shown in use.
    earned = _scaled(10, proven / count if count else 0, 0.7) * min(count / 8, 1.0)
    item = _item(
        "proof",
        "skills",
        "Skills shown in use",
        earned,
        10,
        f"{count} skills found, {proven} of them shown in your experience or projects.",
        "Name your skills inside your bullets (“Built the API in FastAPI”), not only in the "
        "skills list. A skill shown in use counts for more than a listed one.",
        [f"{skill.name} is only listed" for skill in skills if not skill.proven],
    )
    return item, sorted(skills, key=lambda skill: not skill.proven)[:MAX_SKILLS]


async def check(who: Checker, *, pdf: bytes | None, resume_text: str | None) -> AtsCheck:
    if (pdf is None) == (resume_text is None):
        raise ValidationFailedError(
            "Upload your resume as a PDF or paste its text (one of the two)."
        )
    kind = "pdf" if pdf is not None else "text"
    if pdf is not None:
        if len(pdf) > MAX_PDF_BYTES:
            await _record(who, "failed", detail="too_large")
            raise ValidationFailedError(
                "That file is larger than 2 MB. Export a smaller PDF, or paste your resume's text."
            )
        try:
            resumes_service.validate_pdf(pdf)
        except ValidationFailedError:
            await _record(who, "failed", detail="not_a_pdf")
            raise
    # Counted only once the input is valid, so a mistake doesn't use up a check. The
    # PDF is read while the count is saved: they don't depend on each other.
    if pdf is not None:
        _, text = await asyncio.gather(_limit(who), resumes_service.resume_text(pdf))
    else:
        await _limit(who)
        text = resume_text or ""
    upload = pdf if pdf is not None else text.encode()
    if len(text.strip()) < MIN_TEXT_CHARACTERS:
        _keep_upload_later(who, upload, kind, "too_little_text", text)
        await _record(who, "failed", detail="too_little_text")
        raise ValidationFailedError(
            "There is too little text to check. If you uploaded a PDF, it may be a scan or a "
            "photo, which an ATS can't read either: export it as a text PDF from Word or Google "
            "Docs, or paste the text instead."
        )

    resume = _read(text)
    if not looks_like_resume(resume):
        _keep_upload_later(who, upload, kind, "not_a_resume", text, resume)
        await _record(who, "failed", detail="not_a_resume")
        raise ValidationFailedError(NOT_A_RESUME)
    email = _email_on(resume.text)
    if email:
        await _limit(who, email)
    result = _score(resume)
    _record_later(who, "check", detail=kind, score=result.score)
    _keep_contact_later(who, resume, result.score)
    _keep_upload_later(who, upload, kind, "scored", text, resume, result.score)
    return result


# The sections nearly every resume has; other documents rarely have two of them.
CORE_SECTIONS = frozenset({"experience", "education", "skills", "projects"})
NOT_A_RESUME = (
    "This doesn't look like a resume: we couldn't find sections such as Experience, "
    "Education, Skills or Projects. Upload your resume as a PDF, or paste its text. If it "
    "is your resume, give each section a clear heading; an ATS looks for them too."
)


# Skills named in a document that has contact details but no headings we know.
_SKILLS_WITHOUT_HEADINGS = 3


def looks_like_resume(resume: _Resume) -> bool:
    """Lenient on purpose: turning away a real resume costs more than scoring an odd
    document. One core section is enough; without one, an email or phone number beside
    a few known skills is. Code, invoices and articles still have neither."""
    if resume.headings & CORE_SECTIONS:
        return True
    contact = bool(_EMAIL.search(resume.text) or resume.parsed.phone)
    skills = {mention.skill.name for mention in find_skills(resume.text)}
    return contact and len(skills) >= _SKILLS_WITHOUT_HEADINGS


def score(text: str) -> AtsCheck:
    """The ATS check of a resume's text. Pure code: no model, nothing stored."""
    return _score(_read(text))


def _score(resume: _Resume) -> AtsCheck:
    skills_item, skills = _skills(resume)
    checks = [
        _quantified(resume),
        _verbs(resume),
        _repetition(resume),
        _results_not_duties(resume),
        _bullet_length(resume),
        _resume_length(resume),
        _bullets_per_role(resume),
        _buzzwords(resume),
        _pronouns(resume),
        _filler(resume),
        _contact(resume),
        _sections(resume),
        _dates(resume),
        skills_item,
    ]
    items = [_judged_on(item, len(resume.bullets)) for item in checks]
    assert sum(item.max_points for item in items) == 100
    # The fixes worth the most points come first.
    to_fix = sorted((item for item in items if item.fix), key=lambda i: i.points - i.max_points)
    return AtsCheck(
        score=sum(item.points for item in items),
        headline=resume.parsed.headline,
        checks=items,
        skills=skills,
        tips=list(dict.fromkeys(item.fix for item in to_fix if item.fix))[:MAX_TIPS],
    )
