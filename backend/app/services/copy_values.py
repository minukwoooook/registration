"""값 불러오기: copy values from another Registration of the same System (spec.md → 값 불러오기).

The preview is shaped like a values PATCH; the screen applies it as a save with source COPY, so
the usual checks (options, Actions) run then. Inputs match by Input Key; Block/Label Items match
by name against the target's list query result and its current Items; User Defined Items are
copied as they are. Only source cells with a value are taken.
"""

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser
from app.engine.query_executor import QueryRejected
from app.models.registrations import (
    CopyChange,
    CopyPreviewOut,
    CopySkipped,
    CopySource,
    ItemRef,
)
from app.models.systems import ReuseMode
from app.repositories import projects
from app.repositories import registrations as repo
from app.services import runtime
from app.services.registrations import (
    Ctx,
    State,
    display_name,
    links,
    load_state,
    reg_context,
    reg_or_404,
)


def sources(conn, reg_id: int, user: CurrentUser) -> list[CopySource]:
    reg = reg_or_404(conn, reg_id)
    out = []
    for r in repo.others_of_system(conn, reg.system_id, reg_id):
        project = projects.get(conn, r.project_id)
        out.append(
            CopySource(
                registration_id=r.reg_id,
                project_display_name=display_name(conn, project, user.team_code),
                project_code=project.code,
                revision_name=r.revision_name,
                status=r.status,
                version_no=r.version_no,
                updated_at=r.updated_at,
            )
        )
    return out


def _matchable(conn, ctx: Ctx, state: State, section_key: str, user_id: str) -> set[str] | None:
    """Names a source Item may match in the target (None: any name, i.e. User Defined)."""
    s = ctx.section(section_key)
    if s is None or s.subcat_type not in ctx.list_queries:
        return None
    names = set(state.items.get(section_key, []))
    try:
        pairs, _ = runtime.candidates(conn, ctx, s, lambda k, i: state.value((k, i)), user_id)
        names |= {v for v, _ in pairs}
    except QueryRejected:
        pass  # only the Items already chosen can match
    return names


def preview(conn, reg_id: int, source_id: int, user: CurrentUser) -> CopyPreviewOut:
    target = reg_or_404(conn, reg_id)
    source = repo.get(conn, source_id)
    if source is None:
        raise ApiError(404, "NOT_FOUND", "Nothing to copy from")
    if source.id == target.id or source.system_id != target.system_id:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "You can only copy from the same System in another Project",
            [{"field": "sourceId", "reason": "NOT_SAME_SYSTEM"}],
        )
    t_ctx, s_ctx = reg_context(conn, target), reg_context(conn, source)
    t_state, s_state = load_state(conn, target.id, t_ctx), load_state(conn, source.id, s_ctx)

    # Items: source Section key -> source names that match in the target.
    matched: dict[str, list[str]] = {}
    added: list[ItemRef] = []
    unmatched: list[ItemRef] = []
    for s in s_ctx.defn.sections:
        if s.subcat_type is None or t_ctx.section(s.section_key) is None:
            continue
        names = _matchable(conn, t_ctx, t_state, s.section_key, user.user_id)
        current = t_state.items.get(s.section_key, [])
        for name in s_state.items.get(s.section_key, []):
            ref = ItemRef(section_key=s.section_key, name=name)
            if names is not None and name not in names:
                unmatched.append(ref)
                continue
            matched.setdefault(s.section_key, []).append(name)
            if name not in current:
                added.append(ref)

    changes: list[CopyChange] = []
    skipped: list[CopySkipped] = []
    pred_values = links(conn, t_ctx, t_state)
    for key, (_, s) in s_ctx.inputs.items():
        items = [None] if s.subcat_type is None else matched.get(s.section_key, [])
        cells = [(key, i) for i in items if s_state.value((key, i))]
        if not cells:
            continue
        if key not in t_ctx.inputs:
            skipped.append(CopySkipped(input_key=key, reason="NOT_IN_VERSION"))
            continue
        reuse = t_ctx.inputs[key][0].reuse
        if reuse is not None and reuse.mode == ReuseMode.LINK:
            skipped.append(CopySkipped(input_key=key, reason="LINK"))
            continue
        for cell in cells:
            if reuse is not None and cell in pred_values and pred_values[cell][1].values:
                # Prefill: the current predecessor value wins (spec → 값 불러오기).
                skipped.append(CopySkipped(input_key=key, item=cell[1], reason="PREFILL"))
                continue
            values, current = s_state.value(cell), t_state.value(cell)
            if values != current:
                changes.append(
                    CopyChange(input_key=key, item=cell[1], values=values, current=current)
                )
    return CopyPreviewOut(
        changes=changes, items_added=added, unmatched_items=unmatched, skipped=skipped
    )
