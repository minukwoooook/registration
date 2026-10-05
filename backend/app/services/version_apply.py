"""Bulk apply of the latest System Version, with preview (spec.md → 일괄 적용; ADR-0008).

Applying moves the version pointer; values stay. New cells are filled the way a new Registration
fills them (Link → Prefill → default), Link values follow the new version's links, the status is
recomputed (VERSION_APPLY) and the successors are synced, all in the request's transaction.
The preview runs the same steps without writing.
"""

from dataclasses import dataclass

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser
from app.engine.status_engine import StatusResult
from app.models.systems import (
    VersionApplyIn,
    VersionApplyItem,
    VersionApplyOut,
    VersionApplyPreviewIn,
    VersionApplyPreviewOut,
    VersionApplyReason,
)
from app.repositories import projects, revisions, versioning
from app.repositories import registrations as repo
from app.repositories.registrations import RegRow
from app.repositories.versioning import VersionRow
from app.services.registrations import (
    Cell,
    Ctx,
    State,
    _evaluate,
    _fill_defaults,
    _sync_own,
    context,
    display_name,
    load_state,
    recompute,
    reg_context,
    sync_successors,
)


@dataclass
class _Outcome:
    before: StatusResult
    after: StatusResult
    defaults: list[tuple[str, Cell, list[str]]]  # (section key, cell, values) filled by default


def _bad(reason: str, ids: list[int], field: str) -> ApiError:
    return ApiError(
        400,
        "VALIDATION_FAILED",
        "적용 대상을 확인하세요",
        [{"field": field, "reason": reason, "detail": str(i)} for i in ids],
    )


def _target(conn, version_id: int) -> VersionRow:
    """The version to apply: it must be the System's latest published version."""
    v = versioning.get_version(conn, version_id)
    if v is None or v.state == "DRAFT":
        raise ApiError(404, "NOT_FOUND", "버전이 없습니다")
    latest = versioning.latest_published(conn, v.system_id)
    if latest is None or latest.version_id != version_id:
        raise ApiError(409, "RULE_VIOLATION", "최신 발행 버전만 적용할 수 있습니다")
    return v


def _new_cells(old: Ctx, new: Ctx, state: State) -> list[tuple[str, Cell]]:
    """(section key, cell) of the Inputs the new version has and the old one does not."""
    out = []
    for s in new.defn.sections:
        for item in [None] if s.subcat_type is None else state.items.get(s.section_key, []):
            out += [
                (s.section_key, (i.input_key, item))
                for i in s.inputs
                if i.input_key not in old.inputs
            ]
    return out


def _move(conn, reg: RegRow, version_id: int, user_id: str, *, write: bool) -> _Outcome:
    """Bring `reg` (still read at its old version) onto `version_id`; write only if `write`."""
    old = reg_context(conn, reg)
    before = _evaluate(conn, reg.status, reg.support_end, old, load_state(conn, reg.id, old))
    new = context(conn, old.system, version_id, old.project, old.revision)
    state = load_state(conn, reg.id, new)
    reg_id = reg.id if write else None
    _sync_own(conn, reg_id, new, state, user_id)
    empty = [(sk, c) for sk, c in _new_cells(old, new, state) if not state.value(c)]
    _fill_defaults(conn, reg_id, new, state, [c for _, c in empty], user_id, [])
    defaults = [
        (sk, c, state.value(c))
        for sk, c in empty
        if state.value(c) and state.cells[c][1] == "DEFAULT"
    ]
    after = _evaluate(conn, reg.status, reg.support_end, new, state)
    return _Outcome(before, after, defaults)


def _reasons(out: _Outcome) -> list[VersionApplyReason]:
    reasons = [
        VersionApplyReason(
            kind="DEFAULT_FILLED", section_key=sk, input_key=c[0], item=c[1], values=v
        )
        for sk, c, v in out.defaults
    ]

    def keys(result: StatusResult) -> list[tuple[str, str | None, str | None]]:
        return list(dict.fromkeys((m.section_key, m.input_key, m.item) for m in result.missing))

    before, after = keys(out.before), keys(out.after)
    for kind, xs, others in (("MISSING_ADDED", after, before), ("MISSING_RESOLVED", before, after)):
        reasons += [
            VersionApplyReason(kind=kind, section_key=sk, input_key=k, item=item)
            for sk, k, item in xs
            if (sk, k, item) not in others
        ]
    return reasons


def preview(
    conn, version_id: int, body: VersionApplyPreviewIn, user: CurrentUser
) -> VersionApplyPreviewOut:
    target = _target(conn, version_id)
    numbers = {}
    for vid in body.from_version_ids:
        v = versioning.get_version(conn, vid)
        if v is None or v.system_id != target.system_id or v.state == "DRAFT" or vid == version_id:
            raise _bad("NOT_AN_OLD_VERSION", [vid], "fromVersionIds")
        numbers[vid] = v.version_no
    items = []
    for vid in body.from_version_ids:
        for reg_id in repo.ids_where(conn, "SYS_VERSION_ID = :v", v=vid):
            reg = repo.get(conn, reg_id)
            out = _move(conn, reg, version_id, user.user_id, write=False)
            rev = revisions.get(conn, reg.revision_id) if reg.revision_id else None
            items.append(
                VersionApplyItem(
                    registration_id=reg.id,
                    project_display_name=display_name(
                        conn, projects.get(conn, reg.project_id), user.team_code
                    ),
                    revision_name=rev.name if rev else None,
                    from_version_no=numbers[vid],
                    current_status=out.before.status,
                    current_missing=out.before.missing_count,
                    after_status=out.after.status,
                    after_missing=out.after.missing_count,
                    defaults_filled=len(out.defaults),
                    selected_by_default=out.before.status in ("INCOMPLETE", "IN_PROGRESS"),
                    reasons=_reasons(out),
                )
            )
    items.sort(key=lambda i: (i.project_display_name, i.revision_name or "", i.registration_id))
    return VersionApplyPreviewOut(version_no=target.version_no, items=items)


def apply(conn, version_id: int, body: VersionApplyIn, user: CurrentUser) -> VersionApplyOut:
    target = _target(conn, version_id)
    ids = list(dict.fromkeys(body.registration_ids))
    regs = [repo.get(conn, rid) for rid in ids]
    wrong = [
        rid
        for rid, reg in zip(ids, regs, strict=True)
        if reg is None or reg.system_id != target.system_id or reg.version_id == version_id
    ]
    if wrong:
        raise _bad("NOT_APPLICABLE", wrong, "registrationIds")
    for reg in regs:
        old_no = versioning.get_version(conn, reg.version_id).version_no
        repo.set_version(conn, reg.id, version_id, user.user_id)
        repo.add_event(
            conn,
            reg.id,
            "VERSION",
            f"v{old_no}",
            f"v{target.version_no}",
            "VERSION_APPLY",
            user.user_id,
        )
        _move(conn, reg, version_id, user.user_id, write=True)
        recompute(conn, reg.id, "VERSION_APPLY", user.user_id)
        sync_successors(conn, repo.get(conn, reg.id), user.user_id)
    retired = versioning.retire_unused(conn, target.system_id, user.user_id)
    return VersionApplyOut(applied=len(regs), retired=retired)
