"""Registrations: create, save values/Items, defaults, recompute, form, delete rules.

Everything runs in the request's transaction (app.db.get_conn): a value save, its defaults and
the recomputed status are committed together or not at all.
"""

from dataclasses import dataclass, field

from app import clock
from app.api.errors import ApiError
from app.auth.adapter import CurrentUser
from app.engine import query_executor
from app.engine.draft_validator import QUERY_ATTRS
from app.engine.query_executor import QueryPurpose, QueryRejected
from app.engine.status_engine import (
    InputFacts,
    RegFacts,
    SectionFacts,
    StatusResult,
    compute_status,
)
from app.engine.value_rules import InputRules, clean_values, static_default, validate_values
from app.models.registrations import (
    CreateOut,
    DeletableRegistration,
    DeleteDryRun,
    FormInput,
    FormItem,
    FormOut,
    FormSection,
    FormValue,
    MissingOut,
    ProjectRef,
    RefName,
    RegistrationHeader,
    RegistrationIn,
    SaveOut,
    SupportPeriodPatch,
    SystemRef,
    ValuesPatch,
    Warning,
)
from app.models.systems import Definition, InputDef, SectionDef, SystemOut
from app.repositories import admin_queries, projects, revisions, systems, versioning
from app.repositories import registrations as repo
from app.repositories.projects import ProjectRow
from app.repositories.registrations import RegRow
from app.repositories.revisions import RevisionRow

Cell = tuple[str, str | None]  # (input key, item name)


def _attr(inp: InputDef, key: str) -> list[str]:
    return next((a.values for a in inp.attrs if a.key == key), [])


@dataclass
class Ctx:
    """What one Registration (or one about to be created) needs from its definition."""

    system: SystemOut
    version_id: int
    version_no: int
    defn: Definition
    project: ProjectRow
    revision: RevisionRow | None
    section_ids: dict[str, int]
    input_ids: dict[str, int]
    queries: dict[int, tuple[QueryPurpose, str]]
    inputs: dict[str, tuple[InputDef, SectionDef]] = field(init=False)

    def __post_init__(self):
        self.inputs = {i.input_key: (i, s) for s in self.defn.sections for i in s.inputs}

    def section(self, key: str) -> SectionDef | None:
        return next((s for s in self.defn.sections if s.section_key == key), None)


def _context(
    conn, system: SystemOut, version_id: int, project: ProjectRow, revision: RevisionRow | None
) -> Ctx:
    v = versioning.get_version(conn, version_id)
    section_ids, input_ids = repo.logical_ids(conn, system.id)
    return Ctx(
        system=system,
        version_id=version_id,
        version_no=v.version_no,
        defn=versioning.load_definition(conn, version_id),
        project=project,
        revision=revision,
        section_ids=section_ids,
        input_ids=input_ids,
        queries={q.id: (q.purpose, q.sql_text) for q in admin_queries.list_all(conn)},
    )


def _reg_context(conn, reg: RegRow) -> Ctx:
    return _context(
        conn,
        systems.get(conn, reg.system_id),
        reg.version_id,
        projects.get(conn, reg.project_id),
        revisions.get(conn, reg.revision_id) if reg.revision_id else None,
    )


# --- cells -----------------------------------------------------------------------------------


@dataclass
class State:
    """Cells (all Items, active or not) and the active Items of a Registration."""

    cells: dict[Cell, tuple[list[str], str]]
    items: dict[str, list[str]]  # section key -> active Item names
    item_rows: dict[tuple[str, str], repo.ItemRow]  # (section key, name) -> row

    def value(self, cell: Cell) -> list[str]:
        return self.cells.get(cell, ([], ""))[0]


def _state(conn, reg_id: int, ctx: Ctx) -> State:
    section_by_id = {v: k for k, v in ctx.section_ids.items()}
    input_by_id = {v: k for k, v in ctx.input_ids.items()}
    item_rows, item_names, items = {}, {}, {}
    for it in repo.items(conn, reg_id):
        sk = section_by_id[it.section_id]
        item_rows[(sk, it.name)] = it
        item_names[it.id] = it.name
        if it.use:
            items.setdefault(sk, []).append(it.name)
    cells: dict[Cell, tuple[list[str], str]] = {}
    for v in repo.values(conn, reg_id):
        key = (input_by_id[v.input_id], item_names.get(v.item_id))
        vals, _ = cells.get(key, ([], v.source))
        cells[key] = ([*vals, v.text], v.source)
    return State(cells, items, item_rows)


def _active(ctx: Ctx, state: State, cell: Cell) -> bool:
    key, item = cell
    if key not in ctx.inputs:
        return False
    _, s = ctx.inputs[key]
    return item is None if s.subcat_type is None else item in state.items.get(s.section_key, [])


# --- defaults --------------------------------------------------------------------------------


def _static_options(inp: InputDef) -> set[str] | None:
    if _attr(inp, "option_source")[:1] == ["STATIC"]:
        return {o.value for o in inp.options}
    return None


def depends_on(inp: InputDef, queries: dict[int, tuple[QueryPurpose, str]]) -> list[str]:
    """Input Keys the Input's queries bind as :in_<key>."""
    out: list[str] = []
    for attr, purpose in QUERY_ATTRS.items():
        qid = _attr(inp, attr)
        if not qid or int(qid[0]) not in queries:
            continue
        try:
            binds = query_executor.validate(queries[int(qid[0])][1], purpose)
        except QueryRejected:
            continue
        out += [b[3:] for b in binds if b.startswith("in_") and b[3:] not in out]
    return out


def _binds(ctx: Ctx, state: State, inp: InputDef, item: str | None, user_id: str) -> dict | None:
    """Bind values for the Input's queries, or None when a referenced Input is still empty."""
    binds = {
        "project_code": ctx.project.code,
        "revision": ctx.revision.name if ctx.revision else None,
        "item_name": item,
        "user_id": user_id,
    }
    _, own_section = ctx.inputs[inp.input_key]
    for key in depends_on(inp, ctx.queries):
        target = ctx.inputs.get(key)
        same_section = target and target[1].section_key == own_section.section_key
        value = state.value((key, item if same_section else None))
        if not value:
            return None
        binds[f"in_{key}"] = value[0]
    return binds


def _default(
    conn, ctx: Ctx, state: State, inp: InputDef, item: str | None, user_id: str
) -> tuple[list[str], bool] | None:
    """(values, dropped-for-options) for an empty cell, or None to try again later."""
    source = _attr(inp, "default_source")[:1]
    if source == ["STATIC"]:
        return static_default(_attr(inp, "default_value"), _static_options(inp))
    if source != ["QUERY"]:
        return [], False
    binds = _binds(ctx, state, inp, item, user_id)
    if binds is None:
        return None
    purpose, sql = ctx.queries[int(_attr(inp, "default_query_id")[0])]
    try:
        result = query_executor.execute(conn, sql, QueryPurpose.DEFAULT, binds)
    except QueryRejected:
        return [], False  # a failing default query leaves the cell empty
    col = result.columns.index("VALUE")
    found = [str(r[col]) for r in result.rows if r[col] is not None]
    multi = inp.type == "BUTTON" and _attr(inp, "multi_yn")[:1] == ["Y"]
    found = list(dict.fromkeys(found)) if multi else found[:1]
    return static_default(found, _static_options(inp))


def _fill_defaults(
    conn,
    reg_id: int | None,
    ctx: Ctx,
    state: State,
    cells: list[Cell],
    user_id: str,
    warnings: list[Warning],
) -> None:
    """Fill each empty cell with its default (reg_id None: preview only, nothing written)."""
    for key, item in cells:
        if state.value((key, item)):
            continue
        inp, _ = ctx.inputs[key]
        got = _default(conn, ctx, state, inp, item, user_id)
        if got is None:
            continue
        values, dropped = got
        if dropped:
            warnings.append(Warning(input_key=key, item=item, reason="DEFAULT_NOT_IN_OPTIONS"))
        if not values:
            continue
        if reg_id is not None:
            item_id = state.item_rows[(ctx.inputs[key][1].section_key, item)].id if item else None
            repo.replace_cell(
                conn, reg_id, ctx.input_ids[key], item_id, values, "DEFAULT", user_id, old=[]
            )
        state.cells[(key, item)] = (values, "DEFAULT")


def _section_cells(ctx: Ctx, section: SectionDef, item: str | None) -> list[Cell]:
    return [(i.input_key, item) for i in section.inputs]


# --- status ----------------------------------------------------------------------------------


def _evaluate(conn, reg_status: str | None, support_end, ctx: Ctx, state: State) -> StatusResult:
    facts = RegFacts(
        scope=ctx.system.scope,
        deactivated=reg_status == "DEACTIVATED",
        support_end=support_end,
        revision_mto=ctx.revision.mto if ctx.revision else None,
        project_mtos=[r.mto for r in revisions.list_for(conn, ctx.project.id)],
        sections=[
            SectionFacts(
                s.section_key,
                s.subcat_type is not None,
                s.min_items,
                [InputFacts(i.input_key, i.required) for i in s.inputs],
            )
            for s in ctx.defn.sections
        ],
        items=state.items,
        filled={c for c, (vals, _) in state.cells.items() if vals and _active(ctx, state, c)},
    )
    return compute_status(facts, clock.today())


def recompute(conn, reg_id: int, reason: str, user_id: str, *, created: bool = False) -> RegRow:
    """Recompute and store status and missing count; record a status change (ADR-0009)."""
    reg = repo.get(conn, reg_id)
    ctx = _reg_context(conn, reg)
    result = _evaluate(conn, reg.status, reg.support_end, ctx, _state(conn, reg_id, ctx))
    changed = created or result.status != reg.status
    repo.update_status(conn, reg_id, result.status, result.missing_count, changed, user_id)
    if changed:
        repo.add_event(
            conn, reg_id, "STATUS", None if created else reg.status, result.status, reason, user_id
        )
    reg.status, reg.missing_count = result.status, result.missing_count
    return reg


def recompute_all(conn, reg_ids: list[int], reason: str, user_id: str) -> None:
    for reg_id in reg_ids:
        recompute(conn, reg_id, reason, user_id)


def recompute_for_project(
    conn, project_id: int, reason: str, user_id: str, *, revision_id: int | None = None
) -> None:
    """P Registrations of the Project, plus (if given) the PR Registrations of one Revision."""
    ids = repo.ids_where(conn, "PROJECT_ID = :p AND REVISION_ID IS NULL", p=project_id)
    if revision_id is not None:
        ids += repo.ids_where(conn, "REVISION_ID = :r", r=revision_id)
    recompute_all(conn, ids, reason, user_id)


# --- create / save ---------------------------------------------------------------------------


def _bad(field_name: str, reason: str) -> ApiError:
    return ApiError(
        400,
        "VALIDATION_FAILED",
        "등록 대상을 확인하세요",
        [{"field": field_name, "reason": reason}],
    )


def _target(
    conn, system_id: int, project_id: int, revision_id: int | None
) -> tuple[SystemOut, ProjectRow, RevisionRow | None]:
    """Check that a new Registration may be made for (System, Project, Revision)."""
    system = systems.get(conn, system_id)
    if system is None:
        raise ApiError(404, "NOT_FOUND", "System이 없습니다")
    project = projects.get(conn, project_id)
    if project is None:
        raise ApiError(404, "NOT_FOUND", "Project가 없습니다")
    if system.latest_version_id is None:
        raise ApiError(409, "RULE_VIOLATION", "발행된 버전이 없는 System입니다")
    if not system.use:
        raise ApiError(409, "RULE_VIOLATION", "사용 중지된 System은 새로 등록할 수 없습니다")
    revision = None
    if system.scope == "P" and revision_id is not None:
        raise _bad("revisionId", "REVISION_NOT_ALLOWED")
    if system.scope == "PR":
        if revision_id is None:
            raise _bad("revisionId", "REVISION_REQUIRED")
        revision = revisions.get(conn, revision_id)
        if revision is None or revision.project_id != project_id:
            raise _bad("revisionId", "REVISION_NOT_IN_PROJECT")
    return system, project, revision


def create(conn, body: RegistrationIn, user: CurrentUser, origin: str = "MANUAL") -> CreateOut:
    system, project, revision = _target(conn, body.system_id, body.project_id, body.revision_id)
    if repo.find(conn, system.id, project.id, body.revision_id) is not None:
        raise ApiError(409, "RULE_VIOLATION", "이미 등록된 System입니다")
    ctx = _context(conn, system, system.latest_version_id, project, revision)
    reg_id = repo.insert(
        conn,
        system_id=system.id,
        version_id=ctx.version_id,
        project_id=project.id,
        revision_id=body.revision_id,
        origin=origin,
        user_id=user.user_id,
    )
    repo.add_event(conn, reg_id, "CREATE", None, origin, "CREATE", user.user_id)
    state = State({}, {}, {})
    warnings: list[Warning] = []
    commons = [
        c for s in ctx.defn.sections if s.subcat_type is None for c in _section_cells(ctx, s, None)
    ]
    _fill_defaults(conn, reg_id, ctx, state, commons, user.user_id, warnings)
    _apply(conn, reg_id, ctx, state, body, user.user_id, warnings)
    reg = recompute(conn, reg_id, "CREATE", user.user_id, created=True)
    return CreateOut(
        id=reg_id, status=reg.status, missing_count=reg.missing_count, warnings=warnings
    )


def save_values(conn, reg_id: int, body: ValuesPatch, user: CurrentUser) -> SaveOut:
    reg = reg_or_404(conn, reg_id)
    ctx = _reg_context(conn, reg)
    warnings: list[Warning] = []
    items_changed = _apply(
        conn, reg_id, ctx, _state(conn, reg_id, ctx), body, user.user_id, warnings
    )
    reg = recompute(conn, reg_id, "ITEM_CHANGE" if items_changed else "INPUT_CHANGE", user.user_id)
    return SaveOut(status=reg.status, missing_count=reg.missing_count, warnings=warnings)


def _apply(
    conn,
    reg_id: int,
    ctx: Ctx,
    state: State,
    body: ValuesPatch,
    user_id: str,
    warnings: list[Warning],
) -> bool:
    """Validate everything first (a format error saves nothing), then write. Returns whether
    Items changed."""
    errors: list[dict] = []
    active = {k: set(v) for k, v in state.items.items()}
    for ref, adding in [(r, False) for r in body.items_removed] + [
        (r, True) for r in body.items_added
    ]:
        s = ctx.section(ref.section_key)
        if s is None or s.subcat_type is None:
            errors.append(
                {"sectionKey": ref.section_key, "item": ref.name, "reason": "UNKNOWN_SECTION"}
            )
            continue
        names = active.setdefault(ref.section_key, set())
        if adding:
            names.add(ref.name)
        elif ref.name in names:
            names.discard(ref.name)
        else:
            errors.append(
                {"sectionKey": ref.section_key, "item": ref.name, "reason": "UNKNOWN_ITEM"}
            )
    changes = []
    for c in body.changes:
        where = {"inputKey": c.input_key, "item": c.item}
        if c.input_key not in ctx.inputs:
            errors.append({**where, "reason": "UNKNOWN_INPUT"})
            continue
        inp, s = ctx.inputs[c.input_key]
        if (c.item is None) != (s.subcat_type is None) or (
            c.item is not None and c.item not in active.get(s.section_key, set())
        ):
            errors.append({**where, "reason": "UNKNOWN_ITEM"})
            continue
        values = clean_values(c.values)
        rules = InputRules(
            type=inp.type,
            regex=(_attr(inp, "regex") or [None])[0],
            multi=_attr(inp, "multi_yn")[:1] == ["Y"],
            options=_static_options(inp),
        )
        reason = validate_values(rules, values)
        if reason:
            errors.append({**where, "reason": reason})
            continue
        changes.append((c, values))
    if errors:
        raise ApiError(400, "VALIDATION_FAILED", "입력값을 확인하세요", errors)

    for ref in body.items_removed:
        row = state.item_rows[(ref.section_key, ref.name)]
        repo.set_item_use(conn, row.id, False, user_id)
        state.items[ref.section_key].remove(ref.name)
        repo.add_event(conn, reg_id, "ITEM", ref.name, None, "ITEM_CHANGE", user_id)
    for ref in body.items_added:
        if ref.name in state.items.get(ref.section_key, []):
            continue
        row = state.item_rows.get((ref.section_key, ref.name))
        if row:  # restore with its old values
            repo.set_item_use(conn, row.id, True, user_id)
        else:
            new_id = repo.insert_item(
                conn, reg_id, ctx.section_ids[ref.section_key], ref.name, user_id
            )
            state.item_rows[(ref.section_key, ref.name)] = repo.ItemRow(
                new_id, ctx.section_ids[ref.section_key], ref.name, True
            )
        state.items.setdefault(ref.section_key, []).append(ref.name)
        repo.add_event(conn, reg_id, "ITEM", None, ref.name, "ITEM_CHANGE", user_id)
        _fill_defaults(
            conn,
            reg_id,
            ctx,
            state,
            _section_cells(ctx, ctx.section(ref.section_key), ref.name),
            user_id,
            warnings,
        )

    changed_keys: set[str] = set()
    for c, values in changes:
        cell = (c.input_key, c.item)
        old = state.value(cell)
        if old == values:
            continue
        section_key = ctx.inputs[c.input_key][1].section_key
        item_id = state.item_rows[(section_key, c.item)].id if c.item else None
        repo.replace_cell(
            conn, reg_id, ctx.input_ids[c.input_key], item_id, values, c.source, user_id, old=old
        )
        state.cells[cell] = (values, c.source)
        changed_keys.add(c.input_key)

    # Query defaults that were waiting for an Input saved just now (spec → 값의 출처와 기본값).
    waiting = []
    for key, (inp, s) in ctx.inputs.items():
        if (
            _attr(inp, "default_source")[:1] == ["QUERY"]
            and set(depends_on(inp, ctx.queries)) & changed_keys
        ):
            items = [None] if s.subcat_type is None else state.items.get(s.section_key, [])
            waiting += [(key, item) for item in items]
    _fill_defaults(conn, reg_id, ctx, state, waiting, user_id, warnings)
    return bool(body.items_added or body.items_removed)


def set_support_period(conn, reg_id: int, body: SupportPeriodPatch, user: CurrentUser) -> SaveOut:
    reg = reg_or_404(conn, reg_id)
    changes = body.model_dump(exclude_unset=True)
    start = changes.get("support_start", reg.support_start)
    end = changes.get("support_end", reg.support_end)
    if start and end and start > end:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "시작일은 종료일보다 늦을 수 없습니다",
            [{"field": "supportStart", "reason": "AFTER_END"}],
        )

    def span(s, e):
        return f"{s.isoformat() if s else ''}~{e.isoformat() if e else ''}"

    if (start, end) != (reg.support_start, reg.support_end):
        repo.update_support(conn, reg_id, start, end, user.user_id)
        repo.add_event(
            conn,
            reg_id,
            "SUPPORT_PERIOD",
            span(reg.support_start, reg.support_end),
            span(start, end),
            "SUPPORT_PERIOD",
            user.user_id,
        )
    reg = recompute(conn, reg_id, "SUPPORT_PERIOD", user.user_id)
    return SaveOut(status=reg.status, missing_count=reg.missing_count)


def reg_or_404(conn, reg_id: int) -> RegRow:
    reg = repo.get(conn, reg_id)
    if reg is None:
        raise ApiError(404, "NOT_FOUND", "Registration이 없습니다")
    return reg


# --- form ------------------------------------------------------------------------------------


def _form_sections(ctx: Ctx) -> list[FormSection]:
    return [
        FormSection(
            **s.model_dump(exclude={"inputs"}),
            inputs=[
                FormInput(**i.model_dump(), depends_on=depends_on(i, ctx.queries)) for i in s.inputs
            ],
        )
        for s in ctx.defn.sections
        if s.inputs  # an empty Section is not shown (spec.md → Section)
    ]


def _form_body(ctx: Ctx, state: State, result: StatusResult) -> dict:
    items = [
        FormItem(section_key=sk, name=n)
        for s in ctx.defn.sections
        for sk in [s.section_key]
        for n in state.items.get(sk, [])
    ]
    values = [
        FormValue(input_key=k, item=i, values=vals, source=src)
        for (k, i), (vals, src) in state.cells.items()
        if vals and _active(ctx, state, (k, i))
    ]
    order = {k: n for n, k in enumerate(ctx.inputs)}
    values.sort(key=lambda v: (order[v.input_key], v.item or ""))
    missing = [
        MissingOut(
            section_key=m.section_key,
            input_key=m.input_key,
            item=m.item,
            cause=m.cause,
            detail=m.detail,
        )
        for m in result.missing
    ]
    return {"sections": _form_sections(ctx), "items": items, "values": values, "missing": missing}


def _display_name(conn, project: ProjectRow, viewer_team: str | None) -> str:
    aliases = {a.team_code: a.alias for a in projects.aliases(conn, project.id)}
    return aliases.get(viewer_team or "", project.name)


def form(conn, reg_id: int, user: CurrentUser) -> FormOut:
    reg = reg_or_404(conn, reg_id)
    ctx = _reg_context(conn, reg)
    state = _state(conn, reg_id, ctx)
    result = _evaluate(conn, reg.status, reg.support_end, ctx, state)
    header = RegistrationHeader(
        id=reg.id,
        system=SystemRef(
            id=ctx.system.id,
            code=ctx.system.system_code,
            name=ctx.system.system_name,
            scope=ctx.system.scope,
        ),
        project=ProjectRef(
            id=ctx.project.id,
            code=ctx.project.code,
            display_name=_display_name(conn, ctx.project, user.team_code),
        ),
        revision=RefName(id=ctx.revision.id, name=ctx.revision.name) if ctx.revision else None,
        version_id=ctx.version_id,
        version_no=ctx.version_no,
        status=reg.status,
        missing_count=reg.missing_count,
        origin=reg.origin,
        support_start=reg.support_start,
        support_end=reg.support_end,
        support_end_default=result.default_end,
    )
    return FormOut(registration=header, **_form_body(ctx, state, result))


def new_form(
    conn, system_id: int, project_id: int, revision_id: int | None, user: CurrentUser
) -> FormOut:
    """The S4 input step: latest published version with a preview of the defaults."""
    system, project, revision = _target(conn, system_id, project_id, revision_id)
    ctx = _context(conn, system, system.latest_version_id, project, revision)
    state = State({}, {}, {})
    commons = [
        c for s in ctx.defn.sections if s.subcat_type is None for c in _section_cells(ctx, s, None)
    ]
    _fill_defaults(conn, None, ctx, state, commons, user.user_id, [])
    result = _evaluate(conn, None, None, ctx, state)
    return FormOut(registration=None, **_form_body(ctx, state, result))


# --- delete rules ----------------------------------------------------------------------------


def can_delete(conn, reg_id: int, user: CurrentUser) -> bool:
    """PM: only without user input (USER/COPY values); ADMIN: always (spec → 삭제)."""
    return user.is_admin or not repo.has_user_values(conn, reg_id)


def dry_run(conn, where: str, user: CurrentUser, **binds) -> DeleteDryRun:
    regs = [
        DeletableRegistration(
            id=r[0], system_name=r[2], revision_name=r[5], deletable=can_delete(conn, r[0], user)
        )
        for r in repo.summaries(conn, where, **binds)
    ]
    return DeleteDryRun(deletable=all(r.deletable for r in regs), registrations=regs)


def delete_with(conn, plan: DeleteDryRun) -> None:
    """Delete the planned Registrations, or 409 if any may not be deleted by the requester."""
    if not plan.deletable:
        raise ApiError(
            409,
            "RULE_VIOLATION",
            "삭제할 수 없는 Registration이 있습니다",
            [
                {"field": "registrations", "reason": "NOT_DELETABLE", "detail": str(r.id)}
                for r in plan.registrations
                if not r.deletable
            ],
        )
    for r in plan.registrations:
        repo.delete(conn, r.id)
