"""Mail adapter: the only code that writes to the mail send table (D8).

The infrastructure sends what is inserted. Locally the table is the DEV_MAIL_OUTBOX stub; in the
company DB only this module changes.
"""

import oracledb

_link_base = ""


def configure(link_base: str) -> None:
    """Called once at app start with MAIL_LINK_BASE, for mails sent where no request is at hand."""
    global _link_base
    _link_base = link_base


def send(conn: oracledb.Connection, recipient: str, subject: str, body: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO DEV_MAIL_OUTBOX (RECIPIENT, SUBJECT, BODY) VALUES (:r, :s, :b)",
            r=recipient,
            s=subject,
            b=body,
        )


def link(base: str, path: str) -> str:
    """A deep link: the portal URL (MAIL_LINK_BASE) followed by our app path as is (ADR-0022)."""
    return base + path


def default_link(path: str) -> str:
    return link(_link_base, path)
