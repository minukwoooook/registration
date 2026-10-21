"""Mail adapter: the only code that writes to the mail send table (D8).

The infrastructure sends what is inserted. Locally the table is the DEV_MAIL_OUTBOX stub; in the
company DB only this module changes.

Recipients are checked here and nowhere else (spec.md → 메일 수신자): an address outside the
allowed domains is dropped, and mails with the same subject and body go out as one mail whose
RECIPIENT is the addresses joined by ", ".
"""

import logging
import re
from collections.abc import Iterable
from typing import Any

import oracledb

log = logging.getLogger(__name__)

DEFAULT_ALLOWED_DOMAINS = ("samsung.com", "partner.sec.co.kr", "partner.samsung.com")

_link_base = ""
_allowed_domains: list[str] = list(DEFAULT_ALLOWED_DOMAINS)

# No whitespace, quotes, brackets, ';' or ',' anywhere: it also keeps a header break out.
_ADDRESS = re.compile(r"^[^\s@,;<>()\"]+@([^\s@,;<>()\"]+)$")


def configure(link_base: str, allowed_domains: Iterable[str] | None = None) -> None:
    """Called once at app start with MAIL_LINK_BASE, for mails sent where no request is at hand,
    and with the domains a recipient may have (None leaves them as they are: at first the
    company domains)."""
    global _link_base, _allowed_domains
    _link_base = link_base
    if allowed_domains is not None:
        _allowed_domains = list(allowed_domains)
        if not _allowed_domains:
            log.warning("no allowed mail domain: no mail will be sent")


def parse_domains(raw: str) -> list[str]:
    """MAIL_ALLOWED_DOMAINS: comma separated, a leading '@' and spaces are ignored."""
    parts = (p.strip().lstrip("@").strip().lower() for p in raw.split(","))
    return [p for p in parts if p]


def valid_recipients(raw: str | Iterable[str | None] | None, allowed: Iterable[str]) -> list[str]:
    """The addresses of `raw` (a comma separated string, or a list of them) whose domain is exactly
    one of `allowed`. Order is kept; a repeat (any case) is dropped."""
    allowed_set = {d.lower() for d in allowed}
    parts = [raw] if isinstance(raw, str) else list(raw or [])
    out: list[str] = []
    seen: set[str] = set()
    for part in parts:
        for address in (a.strip() for a in (part or "").split(",")):
            if not address:
                continue
            m = _ADDRESS.match(address)
            if m is None or m.group(1).lower() not in allowed_set:
                log.warning("mail recipient dropped: %s", _domain_of(address))
                continue
            if address.lower() not in seen:
                seen.add(address.lower())
                out.append(address)
    return out


def _domain_of(address: str) -> str:
    """What may go to the log of a dropped address: the part after the last '@'."""
    return address.rsplit("@", 1)[-1] if "@" in address else "(not an address)"


def group_mails(
    mails: Iterable[tuple[Any, str, str]], allowed: Iterable[str]
) -> list[tuple[list[str], str, str]]:
    """(recipients, subject, body) per distinct subject and body, in first-seen order.
    A mail left with no allowed recipient is not made."""
    allowed = list(allowed)
    groups: dict[tuple[str, str], list[str]] = {}
    for recipient, subject, body in mails:
        addresses = valid_recipients(recipient, allowed)
        if not addresses:
            continue
        members = groups.setdefault((subject, body), [])
        have = {a.lower() for a in members}
        members.extend(a for a in addresses if a.lower() not in have)
    return [(members, subject, body) for (subject, body), members in groups.items()]


def project_label(project: Any) -> str:
    """The Project name in a mail: the same for every team, so no Team Alias."""
    for value in (project.plm_name, project.plm_project_code, project.name):
        if value and value.strip():
            return value.strip()
    return project.name


def send_grouped(conn: oracledb.Connection, mails: Iterable[tuple[Any, str, str]]) -> int:
    """Insert one mail per distinct subject and body. Each item is (recipient, subject, body);
    a recipient may hold several comma separated addresses. Returns how many mails went in."""
    sent = 0
    with conn.cursor() as cur:
        for recipients, subject, body in group_mails(mails, _allowed_domains):
            cur.execute(
                "INSERT INTO DEV_MAIL_OUTBOX (RECIPIENT, SUBJECT, BODY) VALUES (:r, :s, :b)",
                r=", ".join(recipients),
                s=subject,
                b=body,
            )
            sent += 1
    return sent


def send(conn: oracledb.Connection, recipient: str, subject: str, body: str) -> int:
    return send_grouped(conn, [(recipient, subject, body)])


def link(base: str, path: str) -> str:
    """A deep link: the portal URL (MAIL_LINK_BASE) followed by our app path as is (ADR-0022)."""
    return base + path


def default_link(path: str) -> str:
    return link(_link_base, path)
