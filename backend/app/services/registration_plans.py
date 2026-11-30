"""Registration plans: every unregistered predecessor of a System (also past a registered one),
predecessors first, the System last (spec.md → 선행 System 순차 등록, ADR-0011)."""

from app.api.errors import ApiError
from app.engine.link_rules import plan_order
from app.models.registration_plans import PlanIn, PlanOut, PlanStep, PlanSystem, PlanUnavailable
from app.repositories import predecessors, projects, revisions, systems
from app.repositories import registrations as repo
from app.services.predecessors import unavailable_reason


def _bad(reason: str) -> ApiError:
    return ApiError(
        400,
        "VALIDATION_FAILED",
        "Check what you're adding",
        [{"field": "revisionId", "reason": reason}],
    )


def plan(conn, body: PlanIn) -> PlanOut:
    target = systems.get(conn, body.system_id)
    if target is None or projects.get(conn, body.project_id) is None:
        raise ApiError(404, "NOT_FOUND", "System or Project not found")
    if target.scope == "PR":
        rev = revisions.get(conn, body.revision_id) if body.revision_id else None
        if rev is None or rev.project_id != body.project_id:
            raise _bad("REVISION_REQUIRED")
    elif body.revision_id is not None:
        raise _bad("REVISION_NOT_ALLOWED")

    sys_preds: dict[int, list[int]] = {}
    for succ, pred in predecessors.edges(conn):
        sys_preds.setdefault(succ, []).append(pred)
    by_id = {s.id: s for s in systems.list_all(conn)}
    # A P node's PR predecessor is asked in the requested Revision, or for a P target in every
    # Revision of the Project (spec.md → PR 선행 → P 후행).
    revs = (
        [body.revision_id]
        if body.revision_id
        else [r.id for r in revisions.list_for(conn, body.project_id)]
    )

    # Plan nodes are (System, Revision): one System may be a step per Revision.
    preds: dict[tuple, list[tuple]] = {}
    no_revision: list[int] = []
    todo = [(target.id, body.revision_id)]
    while todo:
        node = todo.pop()
        if node in preds:
            continue
        preds[node] = []
        for p in sys_preds.get(node[0], []):
            if by_id[p].scope == "P":
                ps = [(p, None)]
            elif node[1] is not None:
                ps = [(p, node[1])]
            else:
                ps = [(p, r) for r in revs]
                if not revs and p not in no_revision:
                    no_revision.append(p)
            preds[node] += ps
            todo += ps

    registered = {
        node  # a DEACTIVATED Registration is registered too
        for node in preds
        if repo.find(conn, node[0], body.project_id, node[1]) is not None
    }
    steps: list[PlanStep] = []
    unavailable: dict[int, PlanUnavailable] = {}
    for sid, rev in plan_order((target.id, body.revision_id), preds, registered):
        s = by_id[sid]
        reason = unavailable_reason(s.latest_version_id is not None, s.use)
        if sid != target.id and reason:
            unavailable[sid] = PlanUnavailable(
                system_id=sid, system_name=s.system_name, reason=reason
            )
            continue
        steps.append(
            PlanStep(system_id=sid, system_name=s.system_name, scope=s.scope, revision_id=rev)
        )
    return PlanOut(
        steps=steps,
        unavailable=sorted(unavailable.values(), key=lambda u: by_id[u.system_id].system_code),
        no_revision=[
            PlanSystem(system_id=p, system_name=by_id[p].system_name)
            for p in sorted(no_revision, key=lambda x: by_id[x].system_code)
        ],
    )
