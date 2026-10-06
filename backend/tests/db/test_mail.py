"""The mail adapter: the only code that writes to the mail send table (D8)."""

from app import mail


def test_send_inserts_one_row(admin_conn):
    mail.send(admin_conn, "pm01@example.com", "제목", "본문")
    with admin_conn.cursor() as cur:
        cur.execute("SELECT RECIPIENT, SUBJECT, BODY FROM DEV_MAIL_OUTBOX")
        rows = [(r[0], r[1], r[2] if isinstance(r[2], str) else r[2].read()) for r in cur]
    assert rows == [("pm01@example.com", "제목", "본문")]
    admin_conn.rollback()


def test_link_appends_the_app_path_as_is():
    # ADR-0022: the portal URL mirrors the app path under its /common/v3/reg prefix.
    assert mail.link(
        "http://portal/common/v3/reg", "/projects/3/systems/new?revision=1&system=2"
    ) == ("http://portal/common/v3/reg/projects/3/systems/new?revision=1&system=2")
