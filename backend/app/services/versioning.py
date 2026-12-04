"""System Version workflow: Draft → save → publish, display edits, discard (ADR-0008)."""

import oracledb

from app.actions import registry as action_registry
from app.api.errors import ApiError
from app.engine import draft_validator
from app.engine.draft_validator import AttrSpec, Dependent, DraftContext, SourceInput
from app.engine.link_rules import Port, compatible
from app.engine.query_executor import QueryPurpose
from app.engine.version_diff import diff
from app.models.systems import (
    COMMON_SECTION_NAME,
    Definition,
    DisplayPatch,
    DraftWarning,
    PublishOut,
    Scope,
    SectionDef,
    VersionDefinitionOut,
)
from app.option_apis import registry as option_apis
from app.repositories import (
    admin_queries,
    codes,
    lookups,
    predecessors,
    subcat_types,
    systems,
)
from app.repositories import versioning as repo
from app.services import health, sync_query

COMMON_ONLY = Definition(
    sections=[
        SectionDef(section_key="common", name=COMMON_SECTION_NAME, subcat_type=None, min_items=0)
    ]
)


def _not_found(what: str) -> ApiError:
    return ApiError(404, "NOT_FOUND", f"{what}이(가) 없습니다")


def build_context(
    conn: oracledb.Connection,
    system_id: int,
    scope: Scope,
    *,
    query_override: tuple[int, QueryPurpose, str] | None = None,
    with_dependents: bool = True,
) -> DraftContext:
    """Everything the Draft checks read. `with_dependents=False` skips the other Systems' links
    (read for every successor version) where only query or warning checks run."""
    specs: dict[str, dict[str, AttrSpec]] = {}
    for d in lookups.input_type_attr_defs(conn):
        specs.setdefault(d.input_type, {})[d.attr_key] = AttrSpec(d.value_kind, d.required, d.multi)
    queries = {q.id: (q.purpose, q.sql_text) for q in admin_queries.list_all(conn)}
    if query_override:
        qid, purpose, sql = query_override
        queries[qid] = (purpose, sql)
    fixed_sections, fixed_inputs = repo.fixed_logical(conn, system_id)
    types = subcat_types.list_all(conn)
    preds = predecessors.predecessors(conn, system_id)
    sources: dict[tuple[str, str], SourceInput] = {}
    for p in preds:
        for s in getattr(_latest_definition(conn, p.id), "sections", []):
            for i in s.inputs:
                sources[(p.code, i.input_key)] = SourceInput(
                    i.type, i.takes_many, s.subcat_type, i.required
                )
    return DraftContext(
        scope=scope,
        subcat_need_revision={t.type_code: t.need_revision for t in types},
        attr_specs=specs,
        codes={g: {c for c, _ in rows} for g, rows in codes.in_use_by_group(conn).items()},
        queries=queries,
        fixed_sections=fixed_sections,
        fixed_inputs=fixed_inputs,
        listed_subcats=frozenset(t.type_code for t in types if not t.user_defined),
        plugins={
            p.key: {x.name: x.required for x in p.params} for p in action_registry.all_plugins()
        },
        option_apis={
            a.key: {x.name: (x.required, x.kind) for x in a.params} for a in option_apis.all_apis()
        },
        jira_keys=frozenset(option_apis.jira_connections()),
        predecessor_codes=frozenset(p.code for p in preds),
        pr_predecessor_codes=frozenset(p.code for p in preds if p.scope == "PR"),
        sources=sources,
        sync_refs=sync_query.sync_refs(conn, system_id),
        dependents=_dependents(conn, system_id) if with_dependents else (),
    )


def _dependents(conn: oracledb.Connection, system_id: int) -> tuple[Dependent, ...]:
    """The other Systems' latest published Inputs that link to this System's Inputs. A link
    that already does not fit this System's latest published version (made before the rule) is
    left out: the rule refuses a change that breaks a link, and that successor's own Draft check
    reports it."""
    published = _latest_definition(conn, system_id)
    now = {i.input_key: i for s in getattr(published, "sections", []) for i in s.inputs}
    links = predecessors.current_links(
        conn,
        "AND src.SYSTEM_ID = :s AND v.SYSTEM_ID <> :s AND v.STATE = 'PUBLISHED'",
        s=system_id,
    )
    out: list[Dependent] = []
    for version_id in dict.fromkeys(link.version_id for link in links):
        defn = repo.load_definition(conn, version_id)
        inputs = {i.input_key: i for s in defn.sections for i in s.inputs}
        for link in links:
            if link.version_id == version_id:
                inp = inputs[link.input_key]
                src = now.get(link.source_input_key)
                if src is not None and not compatible(
                    Port(src.type, src.takes_many), Port(inp.type, inp.takes_many)
                ):
                    continue
                out.append(
                    Dependent(
                        link.source_input_key,
                        link.system_code,
                        link.input_key,
                        inp.type,
                        inp.takes_many,
                    )
                )
    return tuple(out)


def _draft_or_404(conn: oracledb.Connection, system_id: int) -> int:
    vid = repo.draft_id(conn, system_id)
    if vid is None:
        raise _not_found("Draft")
    return vid


def _latest_definition(conn: oracledb.Connection, system_id: int) -> Definition | None:
    latest = repo.latest_published(conn, system_id)
    return repo.load_definition(conn, latest.version_id) if latest else None


def view_version(conn: oracledb.Connection, version_id: int) -> VersionDefinitionOut:
    v = repo.get_version(conn, version_id)
    if v is None:
        raise _not_found("버전")
    defn = repo.load_definition(conn, version_id)
    warnings: list[DraftWarning] = []
    if v.state == "DRAFT":  # against the latest published version
        changes = diff(_latest_definition(conn, v.system_id), defn)
        warnings = _warnings(conn, v.system_id, systems.get(conn, v.system_id).scope, defn)
    else:  # against the version before it (S8 변경 요약)
        before = [
            x
            for x in repo.list_versions(conn, v.system_id)
            if x.version_no is not None and x.version_no < v.version_no
        ]
        prev = repo.load_definition(conn, before[0].version_id) if before else None
        changes = diff(prev, defn)
    return VersionDefinitionOut(
        version_id=v.version_id,
        system_id=v.system_id,
        version_no=v.version_no,
        state=v.state,
        sections=defn.sections,
        changes=changes,
        warnings=warnings,
    )


def _warnings(conn, system_id: int, scope: Scope, defn: Definition) -> list[DraftWarning]:
    ctx = build_context(conn, system_id, scope, with_dependents=False)
    return [DraftWarning(**w) for w in draft_validator.draft_warnings(defn, ctx)]


def view_draft(conn: oracledb.Connection, system_id: int) -> VersionDefinitionOut:
    return view_version(conn, _draft_or_404(conn, system_id))


def create_draft(conn: oracledb.Connection, system_id: int, user_id: str) -> int:
    if repo.draft_id(conn, system_id) is not None:
        raise ApiError(409, "RULE_VIOLATION", "이미 Draft가 있습니다")
    vid = repo.create_version(conn, system_id, user_id)
    latest = repo.latest_published(conn, system_id)
    # A System's first Draft has just the common Section (ADR-0020).
    defn = repo.load_definition(conn, latest.version_id) if latest else COMMON_ONLY
    subcat_ids = {t.type_code: t.id for t in subcat_types.list_all(conn)}
    repo.replace_definition(conn, system_id, vid, defn, subcat_ids, user_id)
    return vid


def save_draft(
    conn: oracledb.Connection, system_id: int, scope: Scope, defn: Definition, user_id: str
) -> None:
    vid = _draft_or_404(conn, system_id)
    draft_validator.check_draft(defn, build_context(conn, system_id, scope))
    subcat_ids = {t.type_code: t.id for t in subcat_types.list_all(conn)}
    repo.replace_definition(conn, system_id, vid, defn, subcat_ids, user_id)
    repo.touch(conn, vid, user_id)


def discard_draft(conn: oracledb.Connection, system_id: int) -> None:
    repo.delete_version(conn, _draft_or_404(conn, system_id))
    repo.delete_orphans(conn, system_id)


def publish(
    conn: oracledb.Connection, system_id: int, scope: Scope, note: str | None, user_id: str
) -> PublishOut:
    vid = _draft_or_404(conn, system_id)
    defn = repo.load_definition(conn, vid)
    ctx = build_context(conn, system_id, scope)
    draft_validator.check_draft(defn, ctx)
    if fields := draft_validator.placeholder_violations(defn, ctx):
        raise ApiError(422, "QUERY_REJECTED", "예제 쿼리의 자리 표시를 바꾸세요", fields)
    changes = diff(_latest_definition(conn, system_id), defn)
    warnings = [DraftWarning(**w) for w in draft_validator.draft_warnings(defn, ctx)]
    version_no = repo.publish(conn, vid, system_id, note, user_id)
    repo.retire_unused(conn, system_id, user_id)
    return PublishOut(version_id=vid, version_no=version_no, changes=changes, warnings=warnings)


def patch_display(
    conn: oracledb.Connection, version_id: int, patch: DisplayPatch, user_id: str
) -> None:
    """Label/description/order on the latest published version, mirrored into the Draft."""
    v = repo.get_version(conn, version_id)
    if v is None:
        raise _not_found("버전")
    latest = repo.latest_published(conn, v.system_id)
    if latest is None or latest.version_id != version_id:
        raise ApiError(409, "RULE_VIOLATION", "최신 발행 버전만 바로 고칠 수 있습니다")
    defn = repo.load_definition(conn, version_id)
    section_keys = {s.section_key for s in defn.sections}
    input_keys = {i.input_key for s in defn.sections for i in s.inputs}
    unknown = [
        ("sections", s.section_key) for s in patch.sections if s.section_key not in section_keys
    ]
    unknown += [("inputs", i.input_key) for i in patch.inputs if i.input_key not in input_keys]
    if unknown:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "없는 Key입니다",
            [{"field": f, "reason": "UNKNOWN_KEY", "detail": k} for f, k in unknown],
        )
    # The common Section keeps its fixed name (spec.md → Section); a name sent for it is ignored.
    common = {s.section_key for s in defn.sections if s.subcat_type is None}
    patch = patch.model_copy(
        update={
            "sections": [
                s.model_copy(update={"name": None}) if s.section_key in common else s
                for s in patch.sections
            ]
        }
    )
    targets = [version_id]
    draft = repo.draft_id(conn, v.system_id)
    if draft is not None:
        targets.append(draft)
    # A renamed Item Section may not take a zone name of the version or the Draft (spec.md →
    # Input Group).
    taken = {COMMON_SECTION_NAME.lower()}
    for d in [defn] + [repo.load_definition(conn, t) for t in targets[1:]]:
        taken |= {i.input_group.lower() for s in d.sections for i in s.inputs if i.input_group}
    fields = [
        {
            "sectionKey": s.section_key,
            "inputKey": None,
            "reason": "DUPLICATE_GROUP_NAME",
            "detail": s.name,
        }
        for s in patch.sections
        if s.name and s.name.lower() in taken
    ]
    if fields:
        raise ApiError(400, "VALIDATION_FAILED", "같은 이름의 구역이 있습니다", fields)
    # Item guidance: only a User Defined Section, within the byte limits (spec.md → Section 정의).
    user_defined = {t.type_code for t in subcat_types.list_all(conn) if t.user_defined}
    subcat_of = {s.section_key: s.subcat_type for s in defn.sections}
    fields = [
        f
        for s in patch.sections
        for f in draft_validator.item_guide_violations(
            s.section_key, s.item_guide_set(), subcat_of[s.section_key] in user_defined
        )
    ]
    if fields:
        raise ApiError(400, "VALIDATION_FAILED", "Item 입력 안내를 확인하세요", fields)
    section_of = {i.input_key: s.section_key for s in defn.sections for i in s.inputs}
    fields = [
        {
            "sectionKey": section_of[i.input_key],
            "inputKey": i.input_key,
            "reason": "LABEL_TOO_LONG",
            "detail": None,
        }
        for i in patch.inputs
        if i.label is not None and not draft_validator.label_fits(i.label)
    ]
    if fields:
        raise ApiError(
            400, "VALIDATION_FAILED", "Input 이름은 UTF-8 200바이트 이내로 입력하세요", fields
        )
    repo.patch_display(conn, targets, patch, user_id)
    # A new order must keep each Input Group in one block; the transaction rolls back if not.
    fields = []
    for t in targets:
        fields += draft_validator.input_group_order_violations(repo.load_definition(conn, t))
    if fields:
        raise ApiError(409, "RULE_VIOLATION", "Input Group 순서 규칙을 어겼습니다", fields)


def check_scope_change(conn: oracledb.Connection, system_id: int, new_scope: Scope) -> None:
    """The latest published version and the Draft must both fit the new Scope (409)."""
    ctx = build_context(conn, system_id, new_scope)
    fields = []
    for vid in (
        getattr(repo.latest_published(conn, system_id), "version_id", None),
        repo.draft_id(conn, system_id),
    ):
        if vid is not None:
            fields += draft_validator.rule_violations(repo.load_definition(conn, vid), ctx)
    fields += health.scope_violations(conn, system_id, new_scope)
    if fields:
        message = "바꾼 Scope에서 규칙을 어기는 정의가 있습니다"
        raise ApiError(409, "RULE_VIOLATION", message, fields)


def check_query_edit(
    conn: oracledb.Connection, query_id: int, purpose: QueryPurpose, sql: str
) -> None:
    """A shared ADMIN Query must still fit every Draft/published version that uses it (422)."""
    fields = []
    uses = {
        (u.version_id, u.system_id) for u in repo.query_uses(conn, query_id) if u.state != "RETIRED"
    }
    for version_id, system_id in sorted(uses):
        system = systems.get(conn, system_id)
        ctx = build_context(
            conn,
            system_id,
            system.scope,
            query_override=(query_id, purpose, sql),
            with_dependents=False,
        )
        for f in draft_validator.query_violations(repo.load_definition(conn, version_id), ctx):
            if f not in fields:
                fields.append(f)
    if fields:
        raise ApiError(422, "QUERY_REJECTED", "쿼리 규약을 위반했습니다", fields)
