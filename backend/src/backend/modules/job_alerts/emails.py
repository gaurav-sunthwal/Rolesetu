# ruff: noqa: E501  (an HTML email template: its inline-styled tags read better unwrapped)
"""The daily job alert: a person's best fresh jobs, each laid out like the job card on
rolesetu.tech (score tile, skill pills, work mode, place, age), and a link to the rest.

HTML for email clients: tables and inline styles only, since many strip <style>; the
site's colours as hex (its OKLCH tokens converted). Every value from a job posting or
profile is escaped.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from html import escape

from backend.modules.admin.emails import first_name
from backend.modules.career_jobs.schemas import CareerJobRead

SENDER_NAME = "Rolesetu Jobs"

# Wraps a link so a click is counted: (kind, url, job key) -> the link to put in the email.
Track = Callable[[str, str, str], str]


def _untracked(kind: str, url: str, job_key: str) -> str:
    return url


# dashboard/src/app/globals.css, light theme.
FOREGROUND = "#0d0f15"
MUTED_TEXT = "#5a5e66"
SECONDARY = "#f2f3f6"
BORDER = "#dee0e4"
PRIMARY = "#2061f5"
SUCCESS = "#2a904b"
SUCCESS_TINT = "#eaf4ed"
WARNING_TINT = "#fcf0e0"
DESTRUCTIVE = "#da2b2a"
DESTRUCTIVE_TINT = "#fbeaea"
FONT = "'Anek Latin',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
CHIPS_SHOWN = 3
WORK_MODES = {"remote": "Remote", "hybrid": "Hybrid", "onsite": "On-site"}


@dataclass(frozen=True)
class Alert:
    subject: str
    html: str
    text: str


def _score_colour(score: int) -> str:
    """The site's bands (features/matches/score.ts): strong fit, worth a shot, stretch."""
    return SUCCESS if score >= 75 else PRIMARY if score >= 50 else FOREGROUND


def _ago(day: date, today: date) -> str:
    days = (today - day).days
    return "today" if days <= 0 else "yesterday" if days == 1 else f"{days} days ago"


def _pill(label: str, background: str, colour: str) -> str:
    return (
        f'<span style="display:inline-block;margin:0 6px 6px 0;padding:2px 9px;border-radius:999px;'
        f'background:{background};color:{colour};font-size:12px;line-height:18px">{escape(label)}</span>'
    )


def _chips(job: CareerJobRead) -> str:
    have = [s for s in job.skill_results if s.verdict != "missing"]
    missing = [s for s in job.skill_results if s.verdict == "missing" and s.required]
    pills = [
        _pill(s.name, SUCCESS_TINT, SUCCESS)
        if s.verdict == "strong"
        else _pill(s.name, WARNING_TINT, FOREGROUND)
        for s in have[:CHIPS_SHOWN]
    ] + [_pill(f"Missing: {s.name}", DESTRUCTIVE_TINT, DESTRUCTIVE) for s in missing[:CHIPS_SHOWN]]
    hidden = max(len(have) - CHIPS_SHOWN, 0) + max(len(missing) - CHIPS_SHOWN, 0)
    if hidden:
        pills.append(
            f'<span style="font-size:12px;color:{MUTED_TEXT};line-height:18px">+{hidden} more</span>'
        )
    return "".join(pills)


def _score_tile(score: int | None) -> str:
    if score is None:
        inner = f'<div style="font-size:10px;color:{MUTED_TEXT};line-height:12px">No<br>score</div>'
    else:
        inner = (
            f'<div style="font-size:18px;font-weight:700;line-height:20px;color:{_score_colour(score)}">{score}</div>'
            f'<div style="font-size:10px;color:{MUTED_TEXT};line-height:12px">/ 100</div>'
        )
    return (
        f'<table role="presentation" cellpadding="0" cellspacing="0" width="48" height="48" '
        f'style="background:{SECONDARY};border-radius:8px"><tr><td align="center" valign="middle" '
        f'style="height:48px">{inner}</td></tr></table>'
    )


def _job_html(job: CareerJobRead, site: str, today: date, track: Track) -> str:
    apply = escape(track("apply", job.url, job.key))
    match = escape(track("match", f"{site}/app/jobs/{job.key}", job.key))
    places = ", ".join(place for place in job.places if place != "Remote") or job.location
    mode = WORK_MODES.get(job.work_mode)
    meta = [escape(job.company), escape(places)]
    if mode:
        meta.append(mode)
    posted = (
        f"Posted {_ago(job.posted_on, today)}"
        if job.posted_on
        else f"Seen {_ago(job.first_seen, today)}"
    )
    return f"""
<tr><td style="padding:0 0 12px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid {BORDER};border-radius:12px">
  <tr><td style="padding:16px">
   <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    <td valign="top" style="padding-right:12px">
     <a href="{apply}" style="color:{FOREGROUND};font-size:16px;font-weight:600;line-height:22px;text-decoration:none">{escape(job.title)}</a>
     <div style="color:{MUTED_TEXT};font-size:13px;line-height:18px;margin-top:4px">{" · ".join(meta)}</div>
     <div style="color:{MUTED_TEXT};font-size:12px;line-height:16px;margin-top:2px">{posted}</div>
    </td>
    <td valign="top" width="48">{_score_tile(job.score)}</td>
   </tr></table>
   <div style="margin-top:12px">{_chips(job)}</div>
   <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:8px"><tr>
    <td style="background:{PRIMARY};border-radius:8px"><a href="{apply}" style="display:inline-block;padding:8px 14px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none">Apply</a></td>
    <td style="padding-left:8px"><a href="{match}" style="display:inline-block;padding:7px 13px;border:1px solid {BORDER};border-radius:8px;color:{FOREGROUND};font-size:14px;font-weight:500;text-decoration:none">See your full match</a></td>
   </tr></table>
  </td></tr>
 </table>
</td></tr>"""


def _job_text(job: CareerJobRead, site: str, track: Track) -> str:
    have = [s.name for s in job.skill_results if s.verdict == "strong"][:CHIPS_SHOWN]
    missing = [s.name for s in job.skill_results if s.verdict == "missing" and s.required][
        :CHIPS_SHOWN
    ]
    score = f"{job.score}/100" if job.score is not None else "no score"
    lines = [f"{job.title} at {job.company} ({job.location}): {score}"]
    if have:
        lines.append(f"  Matches: {', '.join(have)}")
    if missing:
        lines.append(f"  Missing: {', '.join(missing)}")
    lines.append(f"  Apply: {track('apply', job.url, job.key)}")
    lines.append(f"  Your match: {track('match', f'{site}/app/jobs/{job.key}', job.key)}")
    return "\n".join(lines)


def daily_jobs(
    *,
    full_name: str | None,
    jobs: list[CareerJobRead],
    total: int,
    site: str,
    unsubscribe: str,
    track: Track = _untracked,
    pixel: str | None = None,
    today: date | None = None,
) -> Alert:
    """`track` wraps each link so its click is counted; `pixel` is an image URL whose
    loading counts the email as opened."""
    today = today or date.today()
    name = first_name(full_name)
    best = max((job.score or 0 for job in jobs), default=0)
    subject = f"{len(jobs)} jobs that fit you today (best match {best}/100)"
    more_line = (
        f"See all {total} jobs that fit you" if total > len(jobs) else "Open your Fresh jobs list"
    )
    why = "You get this because you use Rolesetu almost every day."
    all_jobs = track("all", f"{site}/app/jobs", "")
    opened = (
        f'<img src="{escape(pixel)}" width="1" height="1" alt="" style="display:block;border:0">'
        if pixel
        else ""
    )
    html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link href="https://fonts.googleapis.com/css2?family=Anek+Latin:wght@400;500;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;background:{SECONDARY};font-family:{FONT};color:{FOREGROUND}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{SECONDARY}">
<tr><td align="center" style="padding:24px 12px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
  <tr><td style="padding:0 0 20px">
   <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td><img src="{site}/icon.png" width="28" height="28" alt="" style="display:block;border-radius:7px"></td>
    <td style="padding-left:8px;font-size:16px;font-weight:600;letter-spacing:-0.02em;color:{FOREGROUND}">Rolesetu</td>
   </tr></table>
   <div style="font-size:22px;font-weight:600;line-height:28px;margin-top:20px">Today's {len(jobs)} best jobs for you</div>
   <div style="font-size:15px;line-height:22px;color:{MUTED_TEXT};margin-top:6px">Hi {escape(name)}, each one is scored against your resume, skill by skill.</div>
  </td></tr>
  {"".join(_job_html(job, site, today, track) for job in jobs)}
  <tr><td align="center" style="padding:8px 0 24px">
   <a href="{escape(all_jobs)}" style="display:inline-block;padding:10px 18px;background:{PRIMARY};border-radius:8px;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none">{more_line} →</a>
  </td></tr>
  <tr><td style="font-size:12px;line-height:18px;color:{MUTED_TEXT};text-align:center;padding-bottom:12px">
   {escape(why)}<br>
   <a href="{escape(unsubscribe)}" style="color:{MUTED_TEXT};font-size:11px;text-decoration:underline">Unsubscribe</a>
  </td></tr>
 </table>
 {opened}
</td></tr>
</table>
</body></html>"""
    text = "\n\n".join(
        [
            f"Hi {name}, here are today's {len(jobs)} best jobs for your resume.",
            *(_job_text(job, site, track) for job in jobs),
            f"{more_line}: {all_jobs}",
            why,
            f"Unsubscribe: {unsubscribe}",
        ]
    )
    return Alert(subject=subject, html=html, text=text)
