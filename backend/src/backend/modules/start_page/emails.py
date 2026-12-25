# ruff: noqa: E501  (an HTML email template: its inline-styled tags read better unwrapped)
"""The email a phone visitor sends themselves, to open on their laptop."""

from dataclasses import dataclass
from html import escape

from backend.modules.job_alerts.emails import BORDER, FONT, FOREGROUND, MUTED_TEXT, PRIMARY

SENDER_NAME = "Rolesetu"
SUBJECT = "Your link to add Rolesetu to Chrome"
STEPS = (
    "Open this email on your laptop, in Chrome, Edge or Brave.",
    "Press “Add Rolesetu to Chrome”, then “Add extension”.",
    "Open any job page. Your match score shows beside the Apply button, and one click fills the form.",
)
WHY = "You asked for this link on rolesetu.tech. If it wasn't you, ignore this email: we won't send you anything else."


@dataclass(frozen=True)
class LinkEmail:
    subject: str
    html: str
    text: str


def extension_link(*, site: str, link: str, pixel: str) -> LinkEmail:
    """`link` counts the click and opens the Chrome Web Store; `pixel` is an image
    whose loading counts the email as opened."""
    steps = "".join(
        f'<tr><td valign="top" style="padding:0 10px 10px 0;color:{PRIMARY};font-weight:600">{number}</td>'
        f'<td style="padding:0 0 10px">{step}</td></tr>'
        for number, step in enumerate(STEPS, 1)
    )
    html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#ffffff;font-family:{FONT};color:{FOREGROUND}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 20px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-size:15px;line-height:22px">
  <tr><td style="padding-bottom:20px"><img src="{escape(site)}/icon.png" width="32" height="32" alt="Rolesetu" style="display:block;border-radius:8px"></td></tr>
  <tr><td style="font-size:22px;font-weight:600;line-height:28px;padding-bottom:16px">Add Rolesetu on your laptop</td></tr>
  <tr><td><table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:22px">{steps}</table></td></tr>
  <tr><td style="padding:12px 0 24px"><a href="{escape(link)}" style="display:inline-block;padding:12px 20px;background:{PRIMARY};border-radius:8px;color:#ffffff;font-size:16px;font-weight:600;text-decoration:none">Add Rolesetu to Chrome</a></td></tr>
  <tr><td style="border-top:1px solid {BORDER};padding-top:14px;font-size:12px;line-height:18px;color:{MUTED_TEXT}">{WHY}</td></tr>
 </table>
 <img src="{escape(pixel)}" width="1" height="1" alt="" style="display:block;border:0">
</td></tr></table>
</body></html>"""
    steps_text = "\n".join(f"{number}. {step}" for number, step in enumerate(STEPS, 1))
    text = (
        f"Add Rolesetu on your laptop\n\n{steps_text}\n\nAdd Rolesetu to Chrome: {link}\n\n{WHY}\n"
    )
    return LinkEmail(subject=SUBJECT, html=html, text=text)
