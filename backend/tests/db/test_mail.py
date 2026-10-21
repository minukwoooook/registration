"""The mail adapter: the only code that writes to the mail send table (D8)."""

from app import mail


def test_send_inserts_one_row(admin_conn):
    mail.send(admin_conn, "pm01@example.com", "제목", "본문")
    with admin_conn.cursor() as cur:
        cur.execute("SELECT RECIPIENT, SUBJECT, BODY FROM DEV_MAIL_OUTBOX")
        rows = [(r[0], r[1], r[2] if isinstance(r[2], str) else r[2].read()) for r in cur]
    assert rows == [("pm01@example.com", "제목", "본문")]
    admin_conn.rollback()


def outbox(conn):
    with conn.cursor() as cur:
        cur.execute("SELECT RECIPIENT, SUBJECT FROM DEV_MAIL_OUTBOX ORDER BY MAIL_ID")
        return [tuple(r) for r in cur]


def test_several_addresses_go_into_one_row(admin_conn):
    sent = mail.send(admin_conn, "a@samsung.com, b@partner.samsung.com", "제목", "본문")
    assert sent == 1
    assert outbox(admin_conn) == [("a@samsung.com, b@partner.samsung.com", "제목")]
    admin_conn.rollback()


def test_only_the_allowed_addresses_stay(admin_conn):
    mail.send(admin_conn, "abc@naver.com, cde@samsung.com", "제목", "본문")
    assert outbox(admin_conn) == [("cde@samsung.com", "제목")]
    admin_conn.rollback()


def test_no_allowed_address_means_no_mail(admin_conn):
    assert mail.send(admin_conn, "abc@naver.com", "제목", "본문") == 0
    assert mail.send(admin_conn, None, "제목", "본문") == 0
    assert outbox(admin_conn) == []
    admin_conn.rollback()


def test_the_same_subject_and_body_is_one_row_and_another_body_is_another(admin_conn):
    sent = mail.send_grouped(
        admin_conn,
        [
            ("a@samsung.com", "S", "same"),
            ("b@samsung.com", "S", "same"),
            ("c@samsung.com", "S", "other"),
        ],
    )
    assert sent == 2
    assert outbox(admin_conn) == [("a@samsung.com, b@samsung.com", "S"), ("c@samsung.com", "S")]
    admin_conn.rollback()


def test_the_app_takes_the_allowed_domains_from_its_settings():
    from app.main import create_app
    from tests.db.helpers import make_settings

    settings = make_settings().model_copy(update={"mail_allowed_domains": "partner.samsung.com"})
    create_app(settings)
    assert mail.valid_recipients("a@partner.samsung.com, b@samsung.com", mail._allowed_domains) == [
        "a@partner.samsung.com"
    ]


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
