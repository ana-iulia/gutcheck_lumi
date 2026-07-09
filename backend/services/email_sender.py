import os
import smtplib
from email.message import EmailMessage
from dotenv import load_dotenv

load_dotenv(override=True)


class EmailNotConfigured(Exception):
    """Raised when SMTP env vars are missing, so callers can return a clear error."""


def is_configured() -> bool:
    return bool(os.getenv("SMTP_HOST") and os.getenv("SMTP_USER") and os.getenv("SMTP_PASSWORD"))


def send_report_email(
    to_email: str,
    to_name: str,
    subject: str,
    plain_body: str,
    html_body: str,
    pdf_bytes: bytes,
    pdf_filename: str,
) -> None:
    """
    Sends the GP report by email with the PDF attached. Requires SMTP_HOST,
    SMTP_PORT, SMTP_USER, SMTP_PASSWORD (and optionally SMTP_FROM) in the
    environment — see .env.example. Raises EmailNotConfigured if unset, or
    smtplib exceptions on send failure.
    """
    if not is_configured():
        raise EmailNotConfigured(
            "Email sending is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER "
            "and SMTP_PASSWORD in your .env to enable Share with GP."
        )

    host = os.environ["SMTP_HOST"]
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.environ["SMTP_USER"]
    password = os.environ["SMTP_PASSWORD"]
    from_addr = os.getenv("SMTP_FROM", user)

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = f"{to_name} <{to_email}>" if to_name else to_email
    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")
    msg.add_attachment(pdf_bytes, maintype="application", subtype="pdf", filename=pdf_filename)

    with smtplib.SMTP(host, port, timeout=15) as server:
        server.starttls()
        server.login(user, password)
        server.send_message(msg)
