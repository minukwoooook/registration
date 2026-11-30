"""The input-complete mail without the DB (spec.md → 등록 완료 알림)."""

from app.engine.ready_mail import (
    BodyRow,
    BodySection,
    recipients,
    render_body,
    render_bundle_body,
    should_send,
)

LINK = "http://portal/common/v3/reg/registrations/7"
HUB = "http://portal/common/v3/reg/projects/3"


def bundle(systems=("Sys A", "Sys B"), *, revision="EVT0", project="Proj"):
    return render_bundle_body(HUB, project, revision, list(systems), "2026-10-20 09:30")


def body(sections=(), *, revision="EVT0", project="Proj", system="Sys A"):
    return render_body(LINK, project, revision, system, "2026-10-20 09:30", list(sections))


def test_mails_when_the_registration_first_becomes_in_progress():
    assert should_send("IN_PROGRESS", had_in_progress=False)


def test_does_not_mail_again_after_an_earlier_in_progress():
    assert not should_send("IN_PROGRESS", had_in_progress=True)


def test_does_not_mail_for_other_statuses():
    for status in ("INCOMPLETE", "DONE", "DEACTIVATED"):
        assert not should_send(status, had_in_progress=False)


def test_a_system_gets_its_adder_and_owners():
    assert recipients("MANUAL", "adder", "creator", ["own2", "own1"]) == [
        "adder",
        "own1",
        "own2",
    ]


def test_a_default_system_goes_to_the_project_creator_not_the_registration_creator():
    assert recipients("DEFAULT_SYS", "revision_adder", "creator", ["own1"]) == ["creator", "own1"]


def test_recipients_have_no_duplicates_and_skip_empty_ids():
    assert recipients("MANUAL", "own1", None, ["own1", ""]) == ["own1"]
    assert recipients("DEFAULT_SYS", None, None, []) == []


def test_body_starts_with_the_direct_access_link():
    html = body()
    assert html.index(f'href="{LINK}"') < html.index("Proj") < html.index("EVT0")
    assert html.index(f'href="{LINK}"') < html.index("Sys A")


def test_body_has_a_status_badge_and_a_header_row_per_section():
    html = body([BodySection("Basics", False, [BodyRow(None, "Owner", ["kim"])])])
    assert ">Registered<" in html
    assert "Registered at" in html and "입력 완료" not in html
    assert "Sys A is now Registered." in html
    assert "This email is sent automatically the first time a System becomes Registered." in html
    assert ">Input<" in html and ">Value<" in html


def test_body_shows_project_revision_system_and_time():
    html = body()
    for text in ("Proj", "EVT0", "Sys A", "2026-10-20 09:30"):
        assert text in html


def test_a_p_system_has_no_revision_row():
    assert "Revision" not in body(revision=None)
    assert "Revision" in body()


def test_common_sections_are_merged_under_one_input_heading():
    html = body(
        [
            BodySection(
                "Basics", False, [BodyRow(None, "Owner", ["kim"]), BodyRow(None, "Tier", ["A"])]
            ),
            BodySection("Extras", False, [BodyRow(None, "Note", ["x"])]),
        ]
    )
    assert html.count("Details") == 1
    assert "Basics" not in html and "Extras" not in html
    order = [html.index(t) for t in ("Details", "Owner", "kim", "Tier", "Note")]
    assert order == sorted(order)
    assert html.count(">Input<") == 1  # one table


def test_item_sections_follow_the_common_inputs_under_the_same_heading():
    html = body(
        [
            BodySection("Ports", True, [BodyRow("eth0", "Speed", ["10G"])]),
            BodySection("Basics", False, [BodyRow(None, "Owner", ["kim"])]),
        ]
    )
    assert html.count("Details") == 1
    order = [html.index(t) for t in ("Details", "Owner", "Ports", "eth0", "10G")]
    assert order == sorted(order)


def test_only_item_sections_still_get_the_input_heading():
    html = body([BodySection("Ports", True, [BodyRow("eth0", "Speed", ["10G"])])])
    assert html.index("Details") < html.index("Ports")


def test_input_names_do_not_wrap():
    html = body([BodySection("S", False, [BodyRow(None, "A very long input name", ["v"])])])
    assert "white-space:nowrap" in html.split("A very long input name")[0].rsplit("<td", 1)[1]


def test_an_item_section_has_an_item_column():
    html = body([BodySection("Ports", True, [BodyRow("eth0", "Speed", ["10G"])])])
    assert ">Item<" in html
    assert html.index("eth0") < html.index("Speed") < html.index("10G")
    assert ">Item<" not in body([BodySection("Basics", False, [BodyRow(None, "Owner", ["kim"])])])


def test_multiple_values_are_joined_and_an_empty_one_is_marked():
    html = body(
        [BodySection("S", False, [BodyRow(None, "Tags", ["a", "b"]), BodyRow(None, "Memo", [])])]
    )
    assert "a, b" in html
    assert "(empty)" in html


def test_values_and_names_are_html_escaped():
    html = body(
        [BodySection("<S>", True, [BodyRow("it<1>", "A&B", ['<script>alert("x")</script>'])])],
        project="P<1>",
    )
    assert "<script>" not in html
    assert "&lt;script&gt;" in html
    assert "&lt;S&gt;" in html
    assert "it&lt;1&gt;" in html
    assert "A&amp;B" in html
    assert "P&lt;1&gt;" in html


def test_a_bundle_starts_with_the_hub_link_and_lists_the_systems_in_order():
    html = bundle(["Sys B", "Sys A"])
    assert html.index(f'href="{HUB}"') < html.index("Proj")
    assert html.index("Sys B") < html.index("Sys A")
    assert "2 Systems" in html and "These Systems are now Registered." in html
    assert "2026-10-20 09:30" in html


def test_a_bundle_shows_the_project_and_the_revision_but_no_input_values():
    html = bundle()
    assert "Proj" in html and "EVT0" in html
    assert "Registered at" in html and "입력 완료" not in html
    assert ">Input<" not in html
    assert "Revision" not in bundle(revision=None)


def test_a_bundle_escapes_names():
    html = bundle(["<b>x</b>"], project="P&1")
    assert "<b>x</b>" not in html
    assert "&lt;b&gt;x&lt;/b&gt;" in html
    assert "P&amp;1" in html


def test_a_value_over_200_characters_is_cut_with_an_ellipsis():
    html = body([BodySection("S", False, [BodyRow(None, "Long", ["x" * 201])])])
    assert "x" * 200 + "…" in html
    assert "x" * 201 not in html
    exact = body([BodySection("S", False, [BodyRow(None, "Long", ["y" * 200])])])
    assert "y" * 200 in exact
    assert "…" not in exact
