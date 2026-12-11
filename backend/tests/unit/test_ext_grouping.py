"""View rows → the ext API's Registrations (ADR-0041): common values, Items, arrays, empty rows."""

from datetime import date, datetime

from app.repositories.ext import SummaryRow, ValueRow
from app.services.ext import assemble

T = datetime(2026, 12, 1, 9, 0, 0)


def _summary(revision: str | None, project_id: int = 1, name: str = "One") -> SummaryRow:
    revision_id = 100 + int(revision[-1]) if revision else None
    return SummaryRow(project_id, "PRJ1", name, f"PLM-{project_id}", "ONGOING", revision,
                      revision_id, "IN_PROGRESS", 0, datetime(2026, 10, 1), datetime(2027, 3, 31),
                      2, T)


def _value(revision, section, subcat, item, key, seq, text, project_id: int = 1) -> ValueRow:
    return ValueRow(project_id, revision, section, subcat, item, key, seq, text)


def test_common_values_are_arrays_and_items_are_grouped():
    [reg] = assemble(
        [_summary("EVT0")],
        [
            _value("EVT0", "blk", "BLOCK", "CPU", "spec", 1, "/c"),
            _value("EVT0", "blk", "BLOCK", "GPU", "spec", 1, "/g"),
            _value("EVT0", "common", None, None, "jira", 1, "A"),
            _value("EVT0", "common", None, None, "mods", 1, "m1"),
            _value("EVT0", "common", None, None, "mods", 2, "m2"),
        ],
    )
    assert reg.revision == "EVT0"
    assert reg.project_revision_id == 100
    assert reg.support_start == date(2026, 10, 1)
    assert reg.support_end == date(2027, 3, 31)
    assert reg.values == {"jira": ["A"], "mods": ["m1", "m2"]}
    assert [(i.section, i.subcat_type, i.name, i.values) for i in reg.items] == [
        ("blk", "BLOCK", "CPU", {"spec": ["/c"]}),
        ("blk", "BLOCK", "GPU", {"spec": ["/g"]}),
    ]


def test_values_go_to_their_own_registration_and_empty_ones_stay_empty():
    regs = assemble(
        [_summary("EVT0"), _summary("EVT1")],
        [_value("EVT1", "common", None, None, "jira", 1, "B")],
    )
    assert [(r.revision, r.values, r.items) for r in regs] == [
        ("EVT0", {}, []),
        ("EVT1", {"jira": ["B"]}, []),
    ]


def test_a_p_registration_and_no_support_end():
    row = SummaryRow(
        2, "PRJ2", "Two", None, "CLOSED", None, None, "DONE", 0, datetime(2026, 1, 1), None, 1, T
    )
    [reg] = assemble([row], [ValueRow(2, None, "common", None, None, "note", 1, "x")])
    assert (reg.project_id, reg.plm_code, reg.project_status) == (2, None, "CLOSED")
    assert reg.revision is None
    assert reg.project_revision_id is None
    assert reg.support_end is None
    assert reg.values == {"note": ["x"]}


def test_values_of_a_registration_not_listed_are_dropped():
    regs = assemble([_summary("EVT0")], [_value("EVT9", "common", None, None, "jira", 1, "Z")])
    assert regs[0].values == {}


def test_projects_sharing_a_code_keep_their_own_values():
    """The same Project Code on two products (ADR-0044): grouped by our Project ID."""
    regs = assemble(
        [_summary("EVT0", 1, "Alpha"), _summary("EVT0", 2, "Beta")],
        [
            _value("EVT0", "common", None, None, "jira", 1, "A", project_id=1),
            _value("EVT0", "common", None, None, "jira", 1, "B", project_id=2),
        ],
    )
    assert [(r.project_id, r.project_name, r.plm_code, r.values) for r in regs] == [
        (1, "Alpha", "PLM-1", {"jira": ["A"]}),
        (2, "Beta", "PLM-2", {"jira": ["B"]}),
    ]
