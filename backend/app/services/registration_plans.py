"""Registration plans: every unregistered predecessor of a System (also past a registered one),
predecessors first, the System last (spec.md → 선행 System 순차 등록, ADR-0011)."""

from app.api.errors import ApiError
from app.engine.link_rules import plan_order
from app.models.registration_plans import PlanIn, PlanOut, PlanStep, PlanUnavailable
from app.repositories import predecessors, projects, revisions, systems
from app.repositories import registrations as repo


def _bad(reason: str) -> ApiError:
    return ApiError(
        400,
        "VALIDATION_FAILED",
        "등록 대상을 확인하세요",
        [{"field": "revisionId", "reason": reason}],
    )


def plan(conn, body: PlanIn) -> PlanOut:
    target = systems.get(conn, body.system_id)
    if target is None or projects.get(conn, body.project_id) is None:
        raise ApiError(404, "NOT_FOUND", "System이나 Project가 없습니다")
    if target.scope == "PR":
        rev = revisions.get(conn, body.revision_id) if body.revision_id else None
        if rev is None or rev.project_id != body.project_id:
            raise _bad("REVISION_REQUIRED")
    elif body.revision_id is not None:
        raise _bad("REVISION_NOT_ALLOWED")

    preds: dict[int, list[int]] = {}
    for succ, pred in predecessors.edges(conn):
        preds.setdefault(succ, []).append(pred)
    by_id = {s.id: s for s in systems.list_all(conn)}

    def revision_of(system_id: int) -> int | None:
        return None if by_id[system_id].scope == "P" else body.revision_id

    registered = {
        sid  # a DEACTIVATED Registration is registered too
        for sid in by_id
        if repo.find(conn, sid, body.project_id, revision_of(sid)) is not None
    }
    steps: list[PlanStep] = []
    unavailable: list[PlanUnavailable] = []
    for sid in plan_order(target.id, preds, registered):
        s = by_id[sid]
        reason = "NOT_PUBLISHED" if s.latest_version_id is None else None
        reason = reason or (None if s.use else "NOT_IN_USE")
        if sid != target.id and reason:
            unavailable.append(
                PlanUnavailable(system_id=sid, system_name=s.system_name, reason=reason)
            )
            continue
        steps.append(
            PlanStep(
                system_id=sid,
                system_name=s.system_name,
                scope=s.scope,
                revision_id=revision_of(sid),
            )
        )
    unavailable.sort(key=lambda u: by_id[u.system_id].system_code)
    return PlanOut(steps=steps, unavailable=unavailable)
