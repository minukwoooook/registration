"""Sync trigger rules (spec.md → Sync Query → 트리거): the fingerprint of what a Sync Query can
bind, and whether a recompute raises the request number."""

import hashlib
import json

Cell = tuple[str, str | None]  # (input key, item name)


def fingerprint(
    project_code: str,
    revision: str | None,
    cells: dict[Cell, list[str]],
    items: dict[str, list[str]],
) -> str:
    """SHA-256 hex of the bindable values in a fixed order: the cells sorted by (key, Item), values
    in their order, and the Items in use per Section in their order. Empty ones count as none."""
    data = [
        project_code,
        revision,
        sorted([k, i or "", v] for (k, i), v in cells.items() if v),
        sorted([s, names] for s, names in items.items() if names),
    ]
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode()).hexdigest()


def sync_binds(
    project_code: str,
    revision: str | None,
    cells: dict[Cell, list[str]],
    item: str | None = None,
) -> dict[str, str | None]:
    """The binds of one run of a statement (spec.md → Sync Query → 바인드): the common cells, and
    for a per-Item run that Item's cells. Several values are joined with `,` in their order. An
    Input without a stored value is missing, i.e. NULL."""
    binds: dict[str, str | None] = {
        "project_code": project_code,
        "revision": revision,
        "item_name": item,
    }
    for (key, cell_item), values in cells.items():
        if values and (cell_item is None or (item is not None and cell_item == item)):
            binds[f"in_{key}"] = ",".join(values)
    return binds


def sync_state(req_seq: int, done_seq: int, failed: bool, last_status: str | None) -> str | None:
    """A Registration's Sync state (spec.md → Sync Query → Sync 상태) from its request and applied
    numbers and its last attempt; None while nothing was ever requested."""
    if last_status == "RUNNING":
        return "RUNNING"
    if failed:
        return "FAILED"
    if req_seq > done_seq:
        return "PENDING"
    if req_seq == 0:
        return None
    return "SKIPPED" if last_status == "SKIPPED" else "DONE"


FAIL_MAIL_LINES = 50


def fail_mail(system_name: str, lines: list[str], link: str) -> tuple[str, str]:
    """`[Sync 실패]` of one System (spec.md → Sync Query → 실패 메일): every new failure is
    counted, the first 50 are listed and the rest summed up."""
    shown = lines[:FAIL_MAIL_LINES]
    rest = len(lines) - len(shown)
    body = [f"{system_name}에서 Sync가 실패로 멈춘 Registration입니다.", "", *shown]
    if rest:
        body.append(f"외 {rest}건")
    body += ["", f"Sync 탭: {link}"]
    return f"[Sync 실패] {system_name} · {len(lines)}건", "\n".join(body)


def request_event(
    created: bool, before: str | None, after: str, old_fp: str | None, new_fp: str
) -> str | None:
    """REGISTERED when it became IN_PROGRESS, CHANGED when it stayed IN_PROGRESS with another
    fingerprint than the last request's, else None."""
    if after != "IN_PROGRESS":
        return None
    if created or before != after:
        return "REGISTERED"
    return "CHANGED" if new_fp != old_fp else None
