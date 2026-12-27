"""Transactional email helpers for password resets."""

from __future__ import annotations

import asyncio
import logging
import smtplib
from email.message import EmailMessage

import httpx

from app.core.config import Settings

logger = logging.getLogger(__name__)


def _send_via_smtp(
    settings: Settings,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str,
) -> None:
    msg = EmailMessage()
    msg["From"] = settings.email_from
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as client:
        if settings.smtp_use_tls:
            client.starttls()
        if settings.smtp_user and settings.smtp_password:
            client.login(settings.smtp_user, settings.smtp_password)
        client.send_message(msg)


async def send_password_reset_email(to_email: str, reset_link: str, settings: Settings) -> bool:
    """Send password-reset instructions via Resend or SMTP when configured. Returns True if sent."""
    subject = "Reset your OpticGEO password"
    text_body = (
        "We received a request to reset your OpticGEO password.\n\n"
        f"Open this link within 15 minutes to set a new password:\n{reset_link}\n\n"
        "If you did not request this, you can safely ignore this email."
    )
    html_body = (
        "<p>We received a request to reset your OpticGEO password.</p>"
        f'<p><a href="{reset_link}">Click here to set a new password</a> (valid for 15 minutes).</p>'
        "<p>If you did not request this, you can safely ignore this email.</p>"
    )

    return await _deliver(settings, to_email, subject, text_body, html_body)


async def send_digest(settings: Settings, recipient: str, brand: str, score: int,
                      previous: str, scan_id: str, note: str = "") -> bool:
    from html import escape
    from urllib.parse import quote

    change = f" ({score - int(previous):+d} since your last email)" if previous else " (first weekly report)"
    link = f"{settings.app_base_url.rstrip('/')}/workspace?scan={quote(scan_id, safe='')}"
    text = f"{brand} site readiness: {score}/100{change}."
    if note:
        text += " Changes to review: " + note
        link += "&tab=trends"
    footer = "You can turn off weekly emails in Workspace settings under Scheduled scans."
    return await _deliver(settings, recipient, "Your weekly OpticGEO site check",
                          f"{text}\nOpen your report: {link}\n{footer}",
                          f'<p>{escape(text)}</p><p><a href="{escape(link)}">Open your report</a></p><p>{footer}</p>')


async def _deliver(settings: Settings, to_email: str, subject: str, text_body: str, html_body: str) -> bool:
    if settings.resend_api_key.strip():
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {settings.resend_api_key.strip()}"},
                    json={
                        "from": settings.email_from,
                        "to": [to_email],
                        "subject": subject,
                        "text": text_body,
                        "html": html_body,
                    },
                )
                return 200 <= res.status_code < 300
        except Exception:  # noqa: BLE001
            logger.warning("Resend email delivery failed")
            return False

    if settings.smtp_host.strip():
        try:
            await asyncio.to_thread(
                _send_via_smtp, settings, to_email, subject, text_body, html_body
            )
            return True
        except Exception:  # noqa: BLE001
            logger.warning("SMTP email delivery failed")
            return False

    return False
