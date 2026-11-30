"""The input-complete mail: when it goes out, to whom, and its HTML body (spec.md → 등록 완료 알림).

Pure: the caller gathers the facts and inserts the mail.
"""

from dataclasses import dataclass
from html import escape

MAX_VALUE_CHARS = 200
EMPTY = "(empty)"

# Colours follow frontend/src/app/theme.ts. Mail clients need tables and inline styles.
_PRIMARY, _SOFT, _TEXT, _SUB, _MUTED, _FAINT = (
    "#315baf",
    "#f1f5fc",
    "#242a35",
    "#535c6c",
    "#7a8291",
    "#9299a5",
)
_LINE, _LINE_SOFT, _HEAD_BG, _BG = "#e3e7ed", "#edf0f4", "#fafbfc", "#f7f8fa"
_FONT = "font-family:'Malgun Gothic','Apple SD Gothic Neo',Arial,sans-serif"
_GRID = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'


@dataclass(frozen=True)
class BodyRow:
    item: str | None  # the Item name in an Item Section
    label: str
    values: list[str]


@dataclass(frozen=True)
class BodySection:
    name: str
    has_items: bool
    rows: list[BodyRow]


def should_send(status: str, had_in_progress: bool) -> bool:
    """Only the first time a Registration becomes IN_PROGRESS."""
    return status == "IN_PROGRESS" and not had_in_progress


def recipients(
    origin: str, reg_created_by: str | None, project_created_by: str | None, owners: list[str]
) -> list[str]:
    """Who adds the System (a Default System: the Project creator) and the System Owners."""
    adder = project_created_by if origin == "DEFAULT_SYS" else reg_created_by
    return sorted({u for u in [adder, *owners] if u})


def _shown(values: list[str]) -> str:
    text = ", ".join(values)
    if not text:
        return f'<span style="color:{_FAINT}">{EMPTY}</span>'
    return escape(text[:MAX_VALUE_CHARS] + "…" if len(text) > MAX_VALUE_CHARS else text)


def _fact(label: str, value: str, strong: bool = False) -> str:
    weight = "bold" if strong else "normal"
    return (
        f'<tr><td width="110" style="padding:5px 0;font-size:12px;color:{_MUTED}">{label}</td>'
        f'<td style="padding:5px 0;font-size:14px;font-weight:{weight};color:{_TEXT}">'
        f"{escape(value)}</td></tr>"
    )


def _td(content: str, style: str) -> str:
    pad = f"padding:8px 12px;border-top:1px solid {_LINE_SOFT};font-size:13px"
    return f'<td valign="top" style="{pad};{style}">{content}</td>'


def _table(head: list[str], rows: list[BodyRow], with_item: bool) -> str:
    """Input names stay on one line (nowrap); the value column takes the rest and wraps."""
    th = f"padding:7px 12px;font-size:12px;font-weight:normal;color:{_MUTED};background:{_HEAD_BG}"
    cols = "".join(f'<th align="left" style="{th}">{h}</th>' for h in head)
    body, last_item = "", None
    for r in rows:
        cells = ""
        if with_item:  # the Item name once per group of rows
            name = "" if r.item == last_item else escape(r.item or "")
            cells += _td(name, f"font-weight:bold;color:{_TEXT};white-space:nowrap")
            last_item = r.item
        cells += _td(escape(r.label), f"color:{_SUB};white-space:nowrap")
        cells += _td(_shown(r.values), f"color:{_TEXT};width:100%")
        body += f"<tr>{cells}</tr>"
    return (
        f'<table {_GRID} width="100%" style="border:1px solid {_LINE};border-collapse:separate">'
        f"<tr>{cols}</tr>{body}</table>"
    )


def _heading(text: str, size: int, top: int) -> str:
    return (
        f'<div style="margin:{top}px 0 8px;padding:1px 0 1px 10px;'
        f"border-left:4px solid {_PRIMARY};font-size:{size}px;font-weight:bold;"
        f'color:{_TEXT}">{text}</div>'
    )


def _inputs(sections: list[BodySection]) -> str:
    """Everything the user entered: the common Inputs in one table, then each Item Section."""
    common = [r for s in sections if not s.has_items for r in s.rows]
    out = _heading("Details", 15, 22)
    if common:
        out += _table(["Input", "Value"], common, False)
    for s in sections:
        if s.has_items:
            out += _heading(escape(s.name), 13, 16) + _table(
                ["Item", "Input", "Value"], s.rows, True
            )
    return out


def render_body(
    link: str,
    project: str,
    revision: str | None,
    system: str,
    completed_at: str,
    sections: list[BodySection],
) -> str:
    """The HTML body: the Direct Access link first, then the facts, then every Input value."""
    facts = _fact("Project", project)
    if revision is not None:
        facts += _fact("Revision", revision)
    facts += _fact("System", system) + _fact("Registered at", completed_at)
    lead = f"{escape(system)} is now Registered."
    return _page(link, "Open form", escape(system), lead, facts, _inputs(sections))


def render_bundle_body(
    hub_link: str, project: str, revision: str | None, systems: list[str], completed_at: str
) -> str:
    """Several Default Systems that were complete on creation: the Project hub link, the facts
    and the System names (no Input values)."""
    facts = _fact("Project", project)
    if revision is not None:
        facts += _fact("Revision", revision)
    facts += _fact("Registered at", completed_at)
    rows = "".join(
        f'<tr><td style="padding:8px 12px;border-top:1px solid {_LINE_SOFT};font-size:13px;'
        f'color:{_TEXT}">{escape(name)}</td></tr>'
        for name in systems
    )
    listing = _heading("Systems", 15, 22) + (
        f'<table {_GRID} width="100%" style="border:1px solid {_LINE};border-collapse:separate">'
        f'<tr><th align="left" style="padding:7px 12px;font-size:12px;font-weight:normal;'
        f'color:{_MUTED};background:{_HEAD_BG}">System</th></tr>{rows}</table>'
    )
    lead = "These Systems are now Registered."
    return _page(hub_link, "Open Project", f"{len(systems)} Systems", lead, facts, listing)


def _page(link: str, button_label: str, title: str, lead: str, facts: str, content: str) -> str:
    """The shared mail frame: link strip on top, badge and title, the facts card, the content."""
    url = escape(link, quote=True)
    button = (
        f'<a href="{url}" style="display:inline-block;padding:10px 22px;border-radius:6px;'
        f"background:{_PRIMARY};color:#ffffff;font-size:14px;font-weight:bold;"
        f'text-decoration:none">{button_label}</a>'
    )
    badge = (
        '<span style="display:inline-block;padding:3px 10px;border-radius:10px;'
        'background:#edf3fd;color:#577bb8;font-size:12px;font-weight:bold">Registered</span>'
    )
    return (
        f'<table {_GRID} width="100%" style="background:{_BG};{_FONT}"><tr>'
        f'<td align="center" style="padding:24px 12px">'
        f'<table {_GRID} width="640" style="width:100%;max-width:640px;background:#ffffff;'
        f'border:1px solid {_LINE};border-radius:8px">'
        f'<tr><td style="padding:20px 28px;background:{_SOFT};border-radius:8px 8px 0 0">'
        f'{button}<div style="margin-top:8px;font-size:12px;color:{_MUTED};word-break:break-all">'
        f"{escape(link)}</div></td></tr>"
        f'<tr><td style="padding:24px 28px;color:{_TEXT}">'
        f"{badge}"
        f'<div style="margin:10px 0 4px;font-size:20px;font-weight:bold">{title}</div>'
        f'<div style="font-size:13px;color:{_SUB}">{lead}</div>'
        f'<table {_GRID} width="100%" style="margin-top:16px;background:{_HEAD_BG};'
        f'border:1px solid {_LINE}"><tr><td style="padding:10px 16px">'
        f'<table {_GRID} width="100%">{facts}</table></td></tr></table>'
        + content
        + f'</td></tr><tr><td style="padding:14px 28px;border-top:1px solid {_LINE_SOFT};'
        f'font-size:11px;color:{_FAINT}">This email is sent automatically the first time a '
        "System becomes Registered."
        "</td></tr></table></td></tr></table>"
    )
