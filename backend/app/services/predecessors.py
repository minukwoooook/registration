"""Predecessor Systems: the list, its rules, who depends on a System, the whole graph, and the
checks that a System delete or Scope change must pass (spec.md → 선후행 관계)."""

from app.api.errors import ApiError
from app.engine.link_rules import creates_cycle
from app.models.predecessors import (
    DependentsOut,
    GraphEdge,
    GraphLink,
    GraphNode,
    GraphOut,
    LinkReference,
    PredecessorsOut,
    SystemBriefOut,
)
from app.repositories import predecessors as repo
from app.repositories import systems
from app.repositories.predecessors import SystemBrief


def _brief(s: SystemBrief) -> SystemBriefOut:
    return SystemBriefOut(system_id=s.id, system_code=s.code, system_name=s.name, scope=s.scope)


def _violation(status: int, message: str, fields: list[tuple[str, str]]) -> ApiError:
    code = "VALIDATION_FAILED" if status == 400 else "RULE_VIOLATION"
    return ApiError(
        status,
        code,
        message,
        [{"field": "systemIds", "reason": r, "detail": d} for r, d in fields],
    )


def unavailable_reason(published: bool, use: bool) -> str | None:
    """Why a predecessor cannot be registered now, or None (spec.md → 선행 System 순차 등록)."""
    if not published:
        return "NOT_PUBLISHED"
    return None if use else "NOT_IN_USE"


def get(conn, system_id: int) -> PredecessorsOut:
    return PredecessorsOut(predecessors=[_brief(p) for p in repo.predecessors(conn, system_id)])


def put(conn, system_id: int, pred_ids: list[int], user_id: str) -> PredecessorsOut:
    pred_ids = list(dict.fromkeys(pred_ids))
    found = {i: systems.get(conn, i) for i in pred_ids}
    unknown = [("UNKNOWN_SYSTEM", str(i)) for i, s in found.items() if s is None]
    if unknown:
        raise _violation(400, "없는 System입니다", unknown)
    fields: list[tuple[str, str]] = []
    deps: dict[int, set[int]] = {}
    for succ, pred in repo.edges(conn):
        deps.setdefault(succ, set()).add(pred)
    for i, s in found.items():
        if i == system_id:
            fields.append(("SELF", s.system_code))
        elif creates_cycle(deps, system_id, {i}):
            fields.append(("CYCLE", s.system_code))
    kept = {s.system_code for s in found.values()}
    for link in repo.current_links(conn, "AND s.SYSTEM_ID = :s", s=system_id):
        source = systems.get(conn, link.source_system_id)
        if source.system_code not in kept and ("LINK_IN_USE", link.input_key) not in fields:
            fields.append(("LINK_IN_USE", link.input_key))
    if fields:
        raise _violation(409, "선행 System 규칙을 어겼습니다", fields)
    repo.replace(conn, system_id, pred_ids, user_id)
    return get(conn, system_id)


def _version(no: int | None) -> str:
    return "Draft" if no is None else f"v{no}"


def dependents(conn, system_id: int) -> DependentsOut:
    refs = repo.current_links(conn, "AND src.SYSTEM_ID = :s AND s.SYSTEM_ID <> :s", s=system_id)
    return DependentsOut(
        successors=[_brief(s) for s in repo.successors(conn, system_id)],
        references=[
            LinkReference(
                system_id=r.system_id,
                system_code=r.system_code,
                system_name=r.system_name,
                version=_version(r.version_no),
                input_key=r.input_key,
                source_input_key=r.source_input_key,
                mode=r.mode,
            )
            for r in refs
        ],
    )


def graph(conn) -> GraphOut:
    nodes = [
        GraphNode(
            system_id=s.id,
            system_code=s.system_code,
            system_name=s.system_name,
            scope=s.scope,
            published=s.latest_version_no is not None,
            use=s.use,
        )
        for s in systems.list_all(conn)
    ]
    # Links of each successor's latest published version, or of its Draft if never published.
    links: dict[tuple[int, int], list[GraphLink]] = {}
    published = {n.system_id for n in nodes if n.published}
    for r in repo.current_links(conn):
        if (r.version_no is None) == (r.system_id in published):
            continue
        links.setdefault((r.source_system_id, r.system_id), []).append(
            GraphLink(input_key=r.input_key, source_input_key=r.source_input_key, mode=r.mode)
        )
    edges = [
        GraphEdge(from_=pred, to=succ, links=links.get((pred, succ), []))
        for succ, pred in repo.edges(conn)
    ]
    return GraphOut(nodes=nodes, edges=edges)


def check_delete(conn, system_id: int) -> None:
    """Another System that lists this one as predecessor or links to its Inputs blocks it."""
    fields = [("PREDECESSOR_OF", s.code) for s in repo.successors(conn, system_id)]
    fields += [("LINK_SOURCE_OF", c) for c in repo.systems_linking_to(conn, system_id)]
    if fields:
        raise ApiError(
            409,
            "RULE_VIOLATION",
            "다른 System이 참조하는 System은 삭제할 수 없습니다",
            [{"field": "systemId", "reason": r, "detail": d} for r, d in fields],
        )
    repo.replace(conn, system_id, [], "-")  # its own predecessor list goes with it


def check_scope(conn, system_id: int, new_scope: str) -> None:
    """A Scope change must not make a PR predecessor → P successor Input link (the pair alone
    is allowed, spec.md → PR 선행 → P 후행). `detail` is the link source."""
    by_id = {s.id: s for s in systems.list_all(conn)}
    scope = {i: s.scope for i, s in by_id.items()} | {system_id: new_scope}
    side = "s.SYSTEM_ID = :s" if new_scope == "P" else "src.SYSTEM_ID = :s AND s.SYSTEM_ID <> :s"
    bad = sorted(
        {
            f"{by_id[x.source_system_id].system_code}.{x.source_input_key}"
            for x in repo.current_links(conn, f"AND {side}", s=system_id)
            if scope[x.system_id] == "P" and scope[x.source_system_id] == "PR"
        }
    )
    if bad:
        raise ApiError(
            409,
            "RULE_VIOLATION",
            "Revision별 System의 Input은 Project 공통 System에 연결할 수 없습니다",
            [{"field": "scope", "reason": "SCOPE_MISMATCH", "detail": c} for c in bad],
        )
