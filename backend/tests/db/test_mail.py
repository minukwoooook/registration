"""The mail adapter: the only code that writes to the mail send table (D8)."""

from app import mail


def test_send_inserts_one_row(admin_conn):
    mail.send(admin_conn, "pm01@example.com", "제목", "본문")
    with admin_conn.cursor() as cur:
        cur.execute("SELECT RECIPIENT, SUBJECT, BODY FROM DEV_MAIL_OUTBOX")
        rows = [(r[0], r[1], r[2] if isinstance(r[2], str) else r[2].read()) for r in cur]
    assert rows == [("pm01@example.com", "제목", "본문")]
    admin_conn.rollback()


def test_configured_link_base_is_used_by_default_link():
    # The input-complete mail has no request settings at hand: the adapter keeps MAIL_LINK_BASE.
    from app.main import create_app
    from tests.db.helpers import make_settings

    settings = make_settings().model_copy(update={"mail_link_base": "http://portal/common/v3/reg"})
    try:
        create_app(settings)
        assert (
            mail.default_link("/registrations/7") == "http://portal/common/v3/reg/registrations/7"
        )
    finally:
        mail.configure("")


def test_link_appends_the_app_path_as_is():
    # ADR-0022: the portal URL mirrors the app path under its /common/v3/reg prefix.
    assert mail.link(
        "http://portal/common/v3/reg", "/projects/3/systems/new?revision=1&system=2"
    ) == ("http://portal/common/v3/reg/projects/3/systems/new?revision=1&system=2")
