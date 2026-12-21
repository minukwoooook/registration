"""The close-projects batch (spec.md → Project Status, ADR-0049)."""

import logging

from app import clock
from app.engine.project_rules import close_due
from app.repositories import projects

log = logging.getLogger(__name__)


def close_projects(conn) -> int:
    """Close every Project 30 days past its PRA Date whose Registrations have all ended.
    Reads the stored Registration Status, so it runs after recompute-status."""
    today = clock.today()
    closed = [
        pid
        for pid, pra in projects.close_candidates(conn)
        if close_due(pra, today) and projects.close_automatically(conn, pid)
    ]
    if closed:
        log.info("closed Projects %s", closed)
    return len(closed)
