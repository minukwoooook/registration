"""Mail recipients without the DB (spec.md → 메일 수신자): who may be mailed, who shares a mail."""

from types import SimpleNamespace

import pytest

from app import mail

ALLOWED = ["samsung.com", "partner.sec.co.kr", "partner.samsung.com"]


@pytest.mark.parametrize(
    "address",
    ["a@samsung.com", "a@partner.sec.co.kr", "a@partner.samsung.com"],
)
def test_the_three_company_domains_pass(address):
    assert mail.valid_recipients(address, ALLOWED) == [address]


def test_an_outside_address_is_dropped_from_a_list():
    assert mail.valid_recipients("abc@naver.com, cde@samsung.com", ALLOWED) == ["cde@samsung.com"]


@pytest.mark.parametrize(
    "address",
    [
        "x@evil-samsung.com",
        "x@samsung.com.evil.io",
        "x@mail.samsung.com",  # a subdomain is not allowed
        "x@samsung.com.",
        "a@b@samsung.com",
        "@samsung.com",
        "a@",
        "a b@samsung.com",
        "홍길동 <a@samsung.com>",
        "a@samsung.com;b@samsung.com",
        "a@samsung.com\r\nBcc: x@naver.com",
        "samsung.com",
    ],
)
def test_look_alike_and_malformed_addresses_are_dropped(address):
    assert mail.valid_recipients(address, ALLOWED) == []


def test_blank_parts_and_missing_values_give_nothing():
    assert mail.valid_recipients("a@samsung.com,, ,", ALLOWED) == ["a@samsung.com"]
    assert mail.valid_recipients(None, ALLOWED) == []
    assert mail.valid_recipients("", ALLOWED) == []


def test_the_domain_ignores_case_and_a_repeat_is_dropped_keeping_the_first():
    got = mail.valid_recipients(["A@SAMSUNG.COM", "b@samsung.com, a@samsung.com"], ALLOWED)
    assert got == ["A@SAMSUNG.COM", "b@samsung.com"]


def test_no_allowed_domain_drops_everyone():
    assert mail.valid_recipients("a@samsung.com", []) == []


def test_the_domain_list_setting_ignores_spaces_case_and_a_leading_at():
    assert mail.parse_domains(" @Samsung.com, partner.sec.co.kr ,,") == [
        "samsung.com",
        "partner.sec.co.kr",
    ]
    assert mail.parse_domains("") == []


def test_mails_with_the_same_subject_and_body_share_one_mail():
    got = mail.group_mails(
        [("b@samsung.com", "S", "B"), ("a@samsung.com", "S", "B"), ("c@samsung.com", "S", "Other")],
        ALLOWED,
    )
    assert got == [
        (["b@samsung.com", "a@samsung.com"], "S", "B"),
        (["c@samsung.com"], "S", "Other"),
    ]


def test_the_same_address_of_two_users_is_listed_once():
    got = mail.group_mails(
        [("a@samsung.com", "S", "B"), ("A@samsung.com, b@samsung.com", "S", "B")], ALLOWED
    )
    assert got == [(["a@samsung.com", "b@samsung.com"], "S", "B")]


def test_a_mail_with_no_allowed_recipient_is_not_made():
    got = mail.group_mails(
        [("x@naver.com", "S", "B"), (None, "S", "B"), ("a@samsung.com", "T", "B")], ALLOWED
    )
    assert got == [(["a@samsung.com"], "T", "B")]


def project(code="PRJ1", name="Nick", plm_name=None):
    return SimpleNamespace(code=code, name=name, plm_name=plm_name)


def test_the_project_label_is_the_code_and_nickname_whatever_the_plm_name():
    """Projects may share a PLM name and code; the code + NickName pair is unique (ADR-0048)."""
    assert mail.project_label(project(plm_name="A Platform")) == "PRJ1 (Nick)"
    assert mail.project_label(project(plm_name=None)) == "PRJ1 (Nick)"


def test_the_project_label_trims_what_was_typed():
    assert mail.project_label(project(code=" PRJ1 ", name=" Nick ")) == "PRJ1 (Nick)"
