"""SMTP email sender (stdlib ``smtplib``), configured from env.

Gmail: turn on 2-Step Verification, create an App Password
(Google Account -> Security -> App passwords) and use it as SMTP_PASSWORD;
your normal Gmail password will not work. Defaults target Gmail
(smtp.gmail.com:587 with STARTTLS); port 465 switches to implicit TLS.

SMTP_PASSWORD is a secret: never logged, never part of error messages.
"""

import os
import smtplib
import ssl
from dataclasses import dataclass, field
from email.message import EmailMessage
from email.utils import formatdate, make_msgid


@dataclass
class MailSettings:
    enabled: bool = False
    host: str = "smtp.gmail.com"
    port: int = 587
    username: str = ""
    password: str = ""
    sender: str = ""
    recipients: list = field(default_factory=list)
    starttls: bool = True
    timeout: float = 30.0

    @classmethod
    def from_env(cls, env=None) -> "MailSettings":
        source = os.environ if env is None else env

        def flag(key, default):
            return str(source.get(key, default)).strip().lower() in ("1", "true", "yes", "on")

        host = (source.get("SMTP_HOST", "") or "smtp.gmail.com").strip()
        try:
            port = int(str(source.get("SMTP_PORT", "") or 587))
        except ValueError:
            port = 587
        username = (source.get("SMTP_USERNAME", "") or "").strip()
        password = source.get("SMTP_PASSWORD", "") or ""
        if host.lower() == "smtp.gmail.com":
            password = password.replace(" ", "")  # Google shows app passwords in 4-letter groups
        sender = (source.get("EMAIL_FROM", "") or "").strip() or username
        recipients = [r.strip() for r in (source.get("EMAIL_TO", "") or "").replace(";", ",").split(",") if r.strip()]
        return cls(enabled=flag("EMAIL_ENABLED", "false"), host=host, port=port,
                   username=username, password=password, sender=sender,
                   recipients=recipients, starttls=flag("SMTP_STARTTLS", "true"))

    def missing(self) -> list:
        """Names of required settings that are empty (never their values)."""
        missing = []
        for name, value in (("SMTP_USERNAME", self.username), ("SMTP_PASSWORD", self.password),
                            ("EMAIL_TO", self.recipients), ("EMAIL_FROM/SMTP_USERNAME", self.sender)):
            if not value:
                missing.append(name)
        return missing

    def ready(self) -> bool:
        return self.enabled and not self.missing()


class MailError(Exception):
    """Send failure (type/status only — never credentials)."""


def build_message(settings: MailSettings, subject: str, text: str, html: str) -> EmailMessage:
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.sender
    message["To"] = ", ".join(settings.recipients)
    message["Date"] = formatdate(localtime=True)
    message["Message-ID"] = make_msgid(domain="ai-jobhunter.local")
    message.set_content(text)
    if html:
        message.add_alternative(html, subtype="html")
    return message


def send_email(settings: MailSettings, subject: str, text: str, html: str = "",
               smtp_factory=None) -> None:
    """Send one message (raises MailError). ``smtp_factory`` is for tests."""
    if not settings.enabled:
        raise MailError("email disabled (EMAIL_ENABLED is not true)")
    missing = settings.missing()
    if missing:
        raise MailError("email not configured: missing " + ", ".join(missing))
    if settings.host.lower() == "smtp.gmail.com" and "@" not in settings.username:
        # Gmail just drops the connection (SMTPServerDisconnected) for a bare name.
        raise MailError("SMTP_USERNAME must be your full Gmail address (name@gmail.com)")
    message = build_message(settings, subject, text, html)
    context = ssl.create_default_context()
    try:
        if smtp_factory is not None:
            server = smtp_factory(settings)
        elif settings.port == 465:
            server = smtplib.SMTP_SSL(settings.host, settings.port, timeout=settings.timeout, context=context)
        else:
            server = smtplib.SMTP(settings.host, settings.port, timeout=settings.timeout)
        with server:
            if settings.port != 465 and settings.starttls and smtp_factory is None:
                server.starttls(context=context)
            server.login(settings.username, settings.password)
            server.send_message(message)
    except smtplib.SMTPAuthenticationError as exc:
        raise MailError(f"SMTP login rejected (code {exc.smtp_code}) — for Gmail use an App Password")
    except (smtplib.SMTPException, OSError) as exc:
        raise MailError(f"SMTP send failed ({type(exc).__name__})")
