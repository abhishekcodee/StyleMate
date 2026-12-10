import logging
import smtplib
import uuid
from email.message import EmailMessage

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Notification

log = logging.getLogger("stylemate.email")


def notify(db: Session, user_id: uuid.UUID, title: str, body: str, link: str | None = None) -> None:
    db.add(Notification(user_id=user_id, title=title, body=body, link=link))


def send_reset_email(to: str, link: str) -> None:
    s = get_settings()
    if not s.email_configured:
        if not s.is_production:
            log.warning("No SMTP configured. Development password reset link: %s", link)
        else:
            log.error("Password reset requested but SMTP is not configured")
        return
    msg = EmailMessage()
    msg["Subject"] = "Reset your STYLEMATE AI password"
    msg["From"], msg["To"] = s.email_from, to
    msg.set_content(
        f"Use this link within 30 minutes to choose a new password:\n\n{link}\n\n"
        "If you did not ask for this, ignore this email. Your password has not changed."
    )
    try:
        with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=20) as smtp:
            smtp.starttls()
            if s.smtp_user:
                smtp.login(s.smtp_user, s.smtp_password)
            smtp.send_message(msg)
    except (OSError, smtplib.SMTPException):
        log.exception("Password reset email could not be sent")
