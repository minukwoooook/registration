"""Mail adapter: the only code that writes to the mail send table (D8).

The infrastructure sends what is inserted. Locally the table is the DEV_MAIL_OUTBOX stub; in the
company DB only this module changes.
"""

from urllib.parse import quote

import oracledb


def send(conn: oracledb.Connection, recipient: str, subject: str, body: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "INSERT INTO DEV_MAIL_OUTBOX (RECIPIENT, SUBJECT, BODY) VALUES (:r, :s, :b)",
            r=recipient,
            s=subject,
            b=body,
        )


def link(base: str, path: str) -> str:
    """A deep link: the portal URL (MAIL_LINK_BASE) followed by our path, URL-encoded."""
    return base + quote(path, safe="")
