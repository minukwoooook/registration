"""Registrations: create, save values/Items, defaults, recompute, form, deactivate, history,
delete rules.

Everything runs in the request's transaction (app.db.get_conn): a value save, its defaults and
the recomputed status are committed together or not at all.
"""

import base64
from dataclasses import dataclass, field
from datetime import datetime

import oracledb

from app import clock
from app.api.errors import ApiError
from app.auth.adapter import CurrentUser
from app.engine import query_executor
from app.engine import ready_mail as ready_mail_rules
from app.engine.link_rules import Resolved, next_value
from app.engine.project_rules import normalize_revision
from app.engine.query_executor import QueryPurpose, QueryRejected
from app.engine.status_engine import (
    InputFacts,
    RegFacts,
    SectionFacts,
    StatusResult,
    compute_status,
)
from app.engine.value_rules import (
    InputRules,
    clean_values,
    in_option_order,
    static_default,
    validate_values,
)
from app.models.registrations import (
    CreateOut,
    DeletableRegistration,
    DeleteDryRun,
    EventEntry,
    FormInput,
    FormItem,
    FormOut,
    FormPredecessor,
    FormSection,
    FormValue,
    HistoryOut,
    Invalidated,
    LinkIssue,
    MissingOut,
    PredRevision,
    ProjectRef,
    RefName,
    RegDeleteOut,
    RegistrationHeader,
    RegistrationIn,
    SaveOut,
    StatusOut,
    SuccessorRef,
    SupportPeriodPatch,
    SystemRef,
    ValueEntry,
    ValuesPatch,
    Warning,
)
from app.models.systems import Definition, InputDef, ReuseMode, SectionDef, SystemOut
from app.repositories import (
    admin_queries,
    projects,
    revisions,
    subcat_types,
    systems,
    users,
    versioning,
)
from app.repositories import registrations as repo
from app.repositories.projects import ProjectRow
from app.repositories.registrations import RegRow
from app.repositories.revisions import RevisionRow
from app.services import link_sync, ready_mail, runtime, sync_request
from app.services.predecessors import unavailable_reason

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
    list_queries: dict[str, int]  # listed Sub Category type code -> its list query
    inputs: dict[str, tuple[InputDef, SectionDef]] = field(init=False)

    def __post_init__(self):
        self.inputs = {i.input_key: (i, s) for s in self.defn.sections for i in s.inputs}

    def section(self, key: str) -> SectionDef | None:
        return next((s for s in self.defn.sections if s.section_key == key), None)


def context(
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
        list_queries={
            t.type_code: t.list_query_id
            for t in subcat_types.list_all(conn)
            if t.list_query_id is not None
        },
    )


def reg_context(conn, reg: RegRow) -> Ctx:
    return context(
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


def load_state(conn, reg_id: int, ctx: Ctx) -> State:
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


def _in_option_order(inp: InputDef, values: list[str]) -> list[str]:
    """Static options set the saved order; query options keep the chosen one."""
    if _attr(inp, "option_source")[:1] == ["STATIC"]:
        return in_option_order(values, [o.value for o in inp.options])
    return values


def _query_options(inp: InputDef) -> bool:
    return _attr(inp, "option_source")[:1] == ["QUERY"]


def _fetched_options(inp: InputDef) -> bool:
    """Options the server fetches again to check a save: an option query or an option API."""
    return _query_options(inp) or runtime.is_api(inp)


def _lookup(state: State) -> runtime.Lookup:
    return lambda key, item: state.value((key, item))


def _default(
    conn, ctx: Ctx, state: State, inp: InputDef, item: str | None, user_id: str
) -> tuple[list[str], bool] | None:
    """(values, dropped-for-options) for an empty cell, or None to try again later."""
    source = _attr(inp, "default_source")[:1]
    if source == ["STATIC"]:
        found = _attr(inp, "default_value")
    elif source == ["QUERY"]:
        binds, empty = runtime.binds(ctx, inp, item, _lookup(state), user_id, runtime.DEFAULT_ATTRS)
        if empty:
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
    else:
        return [], False
    if not _query_options(inp):
        return static_default(_in_option_order(inp, found), _static_options(inp))
    # Query options: keep only the defaults the option query lists (spec → 값의 출처와 기본값).
    try:
        pairs, _ = runtime.options(conn, ctx, inp, item, _lookup(state), user_id)
    except runtime.InputsEmpty:
        return None
    except QueryRejected:
        return [], False
    return static_default(found, {v for v, _ in pairs})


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


def _is_link(inp: InputDef) -> bool:
    return inp.reuse is not None and inp.reuse.mode == ReuseMode.LINK


def links(conn, ctx: Ctx, state: State) -> dict[Cell, tuple[ReuseMode, Resolved]]:
    """(mode, predecessor value) of each active Link/Prefill cell."""
    rev = ctx.revision.id if ctx.revision else None
    return link_sync.resolve_cells(conn, ctx.system.id, ctx.project.id, rev, ctx.defn, state.items)


def _link_issues(links: dict[Cell, tuple[ReuseMode, Resolved]]) -> dict[Cell, str]:
    return {
        cell: r.issue for cell, (mode, r) in links.items() if mode == ReuseMode.LINK and r.issue
    }


def _evaluate(conn, reg_status: str | None, support_end, ctx: Ctx, state: State) -> StatusResult:
    facts = RegFacts(
        scope=ctx.system.scope,
        deactivated=reg_status == "DEACTIVATED",
        support_end=support_end,
        pra_date=ctx.project.pra_date,
        sections=[
            SectionFacts(
                s.section_key,
                s.subcat_type is not None,
                s.min_items,
                [InputFacts(i.input_key, i.required, _is_link(i)) for i in s.inputs],
            )
            for s in ctx.defn.sections
        ],
        items=state.items,
        filled={c for c, (vals, _) in state.cells.items() if vals and _active(ctx, state, c)},
        link_issues=_link_issues(links(conn, ctx, state)),
    )
    return compute_status(facts, clock.today())


# --- Link / Prefill (spec.md → 선행 Input 연결, ADR-0010) --------------------------------------


def _sync_own(conn, reg_id: int | None, ctx: Ctx, state: State, user_id: str, cells=None) -> bool:
    """Write the predecessor values into the Registration's Link/Prefill cells (only `cells` if
    given; reg_id None: preview, nothing written). Returns whether any value changed."""
    changed = False
    for cell, (mode, resolved) in links(conn, ctx, state).items():
        if cells is not None and cell not in cells:
            continue
        old = state.value(cell)
        new = next_value(mode, old, resolved)
        if new is None:
            continue
        if reg_id is not None:
            key, item = cell
            item_id = state.item_rows[(ctx.inputs[key][1].section_key, item)].id if item else None
            repo.replace_cell(
                conn, reg_id, ctx.input_ids[key], item_id, new, mode.value, user_id, old=old
            )
        state.cells[cell] = (new, mode.value)
        changed = True
    return changed


def _cascade(conn, pred: RegRow, user_id: str, reason: str, updated: set[int]) -> None:
    """Bring every successor that reads `pred` up to date and recompute it (`reason`); follow
    the chain from each one whose values changed. `updated` collects those Registrations. The
    predecessor graph has no cycles, so this ends; a successor reached twice syncs again."""
    for reg_id in link_sync.successor_regs(conn, pred):
        reg = repo.get(conn, reg_id)
        ctx = reg_context(conn, reg)
        changed = _sync_own(conn, reg_id, ctx, load_state(conn, reg_id, ctx), user_id)
        recompute(conn, reg_id, reason, user_id)
        if changed:
            updated.add(reg_id)
            _cascade(conn, reg, user_id, "LINK_CHANGE", updated)


def sync_successors(conn, pred: RegRow, user_id: str, reason: str = "LINK_CHANGE") -> int:
    """Link sync after a write to `pred`; returns how many successors got new values."""
    updated: set[int] = set()
    _cascade(conn, pred, user_id, reason, updated)
    return len(updated)


def recompute(
    conn,
    reg_id: int,
    reason: str,
    user_id: str,
    *,
    created: bool = False,
    deactivated: bool | None = None,
) -> RegRow:
    """Recompute and store status and missing count; record a status change (ADR-0009).
    `deactivated` sets the manual flag (default: keep it, i.e. the stored DEACTIVATED).
    Locks the row first so a concurrent save is judged from committed values (spec.md →
    Registration Status)."""
    reg = repo.lock(conn, reg_id)
    ctx = reg_context(conn, reg)
    flag = reg.status if deactivated is None else ("DEACTIVATED" if deactivated else None)
    state = load_state(conn, reg_id, ctx)
    result = _evaluate(conn, flag, reg.support_end, ctx, state)
    changed = created or result.status != reg.status
    # Asked before the event below is recorded: that event itself would count as "had".
    mail_ready = changed and ready_mail_rules.should_send(
        result.status, repo.has_status_event(conn, reg_id, "IN_PROGRESS")
    )
    repo.update_status(conn, reg_id, result.status, result.missing_count, changed, user_id)
    if changed:
        repo.add_event(
            conn, reg_id, "STATUS", None if created else reg.status, result.status, reason, user_id
        )
    before = reg.status
    reg.status, reg.missing_count = result.status, result.missing_count
    sync_request.on_recompute(conn, reg, ctx, state, before, created, user_id)
    if mail_ready:
        ready_mail.notify(conn, reg, ctx, state)
    return reg


def recompute_all(conn, reg_ids: list[int], reason: str, user_id: str) -> None:
    for reg_id in reg_ids:
        recompute(conn, reg_id, reason, user_id)


def recompute_daily(conn) -> int:
    """The daily batch (recompute-status): every Registration, reason DATE, by SYSTEM, so DONE
    follows the date. Returns how many changed status."""
    changed = 0
    for reg_id in repo.ids_where(conn, "1 = 1"):
        before = repo.get(conn, reg_id).status
        if recompute(conn, reg_id, "DATE", "SYSTEM").status != before:
            changed += 1
    return changed


def recompute_for_project(conn, project_id: int, reason: str, user_id: str) -> None:
    """Every Registration of the Project: its PRA Date is their default end (ADR-0028)."""
    recompute_all(conn, repo.ids_where(conn, "PROJECT_ID = :p", p=project_id), reason, user_id)


# --- create / save ---------------------------------------------------------------------------


def _bad(field_name: str, reason: str) -> ApiError:
    return ApiError(
        400,
        "VALIDATION_FAILED",
        "Check what you're adding",
        [{"field": field_name, "reason": reason}],
    )


def named_revision(conn, project_id: int, raw: str) -> RevisionRow:
    """The Project's Revision with this (normalized) name, or one not added yet (id None).

    S5-E previews a Revision that its save will add (ADR-0037)."""
    try:
        name = normalize_revision(raw)
    except ValueError:
        raise _bad("revisionName", "REQUIRED") from None
    found = next((r for r in revisions.list_for(conn, project_id) if r.name == name), None)
    return found or RevisionRow(id=None, project_id=project_id, name=name)


def check_target(
    conn,
    system_id: int,
    project_id: int,
    revision_id: int | None,
    revision_name: str | None = None,
) -> tuple[SystemOut, ProjectRow, RevisionRow | None]:
    """Check that a new Registration may be made for (System, Project, Revision).

    `revision_name` (instead of `revision_id`) names a Revision that may not exist yet."""
    system = systems.get(conn, system_id)
    if system is None:
        raise ApiError(404, "NOT_FOUND", "System not found")
    project = projects.get(conn, project_id)
    if project is None:
        raise ApiError(404, "NOT_FOUND", "Project not found")
    if system.latest_version_id is None:
        raise ApiError(409, "RULE_VIOLATION", "This System has no published version")
    if not system.use:
        raise ApiError(409, "RULE_VIOLATION", "Retired Systems can't be added")
    revision = None
    if revision_id is not None and revision_name is not None:
        raise _bad("revisionName", "REVISION_ID_AND_NAME")
    if system.scope == "P" and (revision_id is not None or revision_name is not None):
        field_name = "revisionId" if revision_id is not None else "revisionName"
        raise _bad(field_name, "REVISION_NOT_ALLOWED")
    if system.scope == "PR" and revision_name is not None:
        revision = named_revision(conn, project_id, revision_name)
    elif system.scope == "PR":
        if revision_id is None:
            raise _bad("revisionId", "REVISION_REQUIRED")
        revision = revisions.get(conn, revision_id)
        if revision is None or revision.project_id != project_id:
            raise _bad("revisionId", "REVISION_NOT_IN_PROJECT")
    return system, project, revision


def already_added(reg_id: int) -> ApiError:
    return ApiError(
        409,
        "RULE_VIOLATION",
        "This System is already added",
        [{"field": "systemId", "reason": "ALREADY_ADDED", "detail": str(reg_id)}],
    )


def create(conn, body: RegistrationIn, user: CurrentUser, origin: str = "MANUAL") -> CreateOut:
    system, project, revision = check_target(
        conn, body.system_id, body.project_id, body.revision_id
    )
    existing = repo.find(conn, system.id, project.id, body.revision_id)
    if existing is not None:
        raise already_added(existing)
    ctx = context(conn, system, system.latest_version_id, project, revision)
    try:
        reg_id = repo.insert(
            conn,
            system_id=system.id,
            version_id=ctx.version_id,
            project_id=project.id,
            revision_id=body.revision_id,
            origin=origin,
            user_id=user.user_id,
        )
    except oracledb.IntegrityError:
        # ORA-00001 rolls back only the statement: the Registration someone committed meanwhile.
        existing = repo.find(conn, system.id, project.id, body.revision_id)
        if existing is None:  # another constraint refused it
            raise
        raise already_added(existing) from None
    repo.add_event(conn, reg_id, "CREATE", None, origin, "CREATE", user.user_id)
    state = State({}, {}, {})
    warnings: list[Warning] = []
    commons = [
        c for s in ctx.defn.sections if s.subcat_type is None for c in _section_cells(ctx, s, None)
    ]
    # A new cell takes LINK, then PREFILL, then DEFAULT (spec → 값의 출처와 기본값).
    _sync_own(conn, reg_id, ctx, state, user.user_id, commons)
    _fill_defaults(conn, reg_id, ctx, state, commons, user.user_id, warnings)
    invalidated: list[Invalidated] = []
    _apply(conn, reg_id, ctx, state, body, user.user_id, warnings, invalidated)
    reg = recompute(conn, reg_id, "CREATE", user.user_id, created=True)
    return CreateOut(
        id=reg_id,
        status=reg.status,
        missing_count=reg.missing_count,
        warnings=warnings,
        invalidated=invalidated,
        linked_updated=sync_successors(conn, reg, user.user_id),
    )


def save_values(conn, reg_id: int, body: ValuesPatch, user: CurrentUser) -> SaveOut:
    reg = editable_or_409(conn, reg_id)
    ctx = reg_context(conn, reg)
    warnings: list[Warning] = []
    invalidated: list[Invalidated] = []
    items_changed = _apply(
        conn, reg_id, ctx, load_state(conn, reg_id, ctx), body, user.user_id, warnings, invalidated
    )
    reg = recompute(conn, reg_id, "ITEM_CHANGE" if items_changed else "INPUT_CHANGE", user.user_id)
    return SaveOut(
        status=reg.status,
        missing_count=reg.missing_count,
        warnings=warnings,
        invalidated=invalidated,
        linked_updated=sync_successors(conn, reg, user.user_id),
    )


def _apply(
    conn,
    reg_id: int,
    ctx: Ctx,
    state: State,
    body: ValuesPatch,
    user_id: str,
    warnings: list[Warning],
    invalidated: list[Invalidated],
) -> bool:
    """Validate everything first (a format or option error saves nothing), rerun Checkbox
    Actions (a failing check is cleared, the rest is saved), then write. Returns whether Items
    changed."""
    errors: list[dict] = []
    active = {k: list(v) for k, v in state.items.items()}  # Items after this save, in order
    for ref, adding in [(r, False) for r in body.items_removed] + [
        (r, True) for r in body.items_added
    ]:
        s = ctx.section(ref.section_key)
        if s is None or s.subcat_type is None:
            errors.append(
                {"sectionKey": ref.section_key, "item": ref.name, "reason": "UNKNOWN_SECTION"}
            )
            continue
        names = active.setdefault(ref.section_key, [])
        if adding:
            if ref.name not in names:
                names.append(ref.name)
        elif ref.name in names:
            names.remove(ref.name)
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
        if _is_link(inp):
            errors.append({**where, "reason": "READ_ONLY"})
            continue
        if (c.item is None) != (s.subcat_type is None) or (
            c.item is not None and c.item not in active.get(s.section_key, [])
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
        changes.append((c, _in_option_order(inp, values)))
    if errors:
        raise ApiError(400, "VALIDATION_FAILED", "Check your input", errors)

    # Cells this save really changes, then the checks that need queries, before any write.
    pending: dict[Cell, tuple[list[str], str]] = {
        (c.input_key, c.item): (values, c.source)
        for c, values in changes
        if state.value((c.input_key, c.item)) != values
    }
    changed = set(pending)

    def after(key: str, item: str | None) -> list[str]:
        return pending[(key, item)][0] if (key, item) in pending else state.value((key, item))

    errors = _check_new_items(conn, ctx, state, body, user_id)
    errors += _check_query_options(conn, ctx, active, changed, after, user_id)
    if errors:
        raise ApiError(400, "VALIDATION_FAILED", "Check your input", errors)
    verified = _rerun_actions(
        conn, ctx, state, active, pending, changed, after, user_id, invalidated
    )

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
        cells = _section_cells(ctx, ctx.section(ref.section_key), ref.name)
        _sync_own(conn, reg_id, ctx, state, user_id, cells)
        _fill_defaults(conn, reg_id, ctx, state, cells, user_id, warnings)

    changed_keys: set[str] = set()
    for cell, (values, source) in pending.items():
        old = state.value(cell)
        if old == values:  # a new check that failed: nothing to write
            continue
        key, item = cell
        item_id = state.item_rows[(ctx.inputs[key][1].section_key, item)].id if item else None
        repo.replace_cell(
            conn, reg_id, ctx.input_ids[key], item_id, values, source, user_id, old=old
        )
        state.cells[cell] = (values, source)
        changed_keys.add(key)
    for key, item in verified:
        item_id = state.item_rows[(ctx.inputs[key][1].section_key, item)].id if item else None
        repo.set_verified(conn, reg_id, ctx.input_ids[key], item_id)

    # Defaults that were waiting for an Input saved just now (spec → 값의 출처와 기본값): a query
    # default, or any default checked against an option query.
    waiting = []
    for key, (inp, s) in ctx.inputs.items():
        refs = runtime.depends_on(inp, ctx.queries, runtime.DEFAULT_ATTRS + runtime.OPTION_ATTRS)
        if _attr(inp, "default_source")[:1] in (["QUERY"], ["STATIC"]) and set(refs) & changed_keys:
            items = [None] if s.subcat_type is None else state.items.get(s.section_key, [])
            waiting += [(key, item) for item in items]
    _fill_defaults(conn, reg_id, ctx, state, waiting, user_id, warnings)
    return bool(body.items_added or body.items_removed)


def _refs(ctx: Ctx, inp: InputDef, section: SectionDef, item: str | None, attrs) -> set[Cell]:
    """Cells the Input's queries (only `attrs`) read through :in_* / {{in.*}}."""
    out: set[Cell] = set()
    for key in runtime.depends_on(inp, ctx.queries, attrs):
        target = ctx.inputs.get(key)
        out.add((key, item if target and target[1].section_key == section.section_key else None))
    return out


def _cells_of(ctx: Ctx, active: dict[str, list[str]], wanted):
    """(Input, Section, cell) of every active cell whose Input passes `wanted`."""
    for key, (inp, s) in ctx.inputs.items():
        if wanted(inp):
            for item in [None] if s.subcat_type is None else active.get(s.section_key, []):
                yield inp, s, (key, item)


def _check_new_items(conn, ctx: Ctx, state: State, body: ValuesPatch, user_id: str) -> list[dict]:
    """New or restored Block/Label Items must be in the list query result (spec → Sub Category
    Section). Items already chosen are not checked again."""
    errors: list[dict] = []
    lists: dict[str, set[str] | None] = {}
    for ref in body.items_added:
        s = ctx.section(ref.section_key)
        if s.subcat_type not in ctx.list_queries or ref.name in state.items.get(s.section_key, []):
            continue
        if s.section_key not in lists:
            try:
                pairs, _ = runtime.candidates(conn, ctx, s, _lookup(state), user_id)
                lists[s.section_key] = {v for v, _ in pairs}
            except QueryRejected:
                lists[s.section_key] = None
        names = lists[s.section_key]
        if names is None or ref.name not in names:
            reason = "LIST_UNAVAILABLE" if names is None else "NOT_IN_LIST"
            errors.append({"sectionKey": s.section_key, "item": ref.name, "reason": reason})
    return errors


def _check_query_options(
    conn, ctx: Ctx, active: dict[str, list[str]], changed: set[Cell], after, user_id: str
) -> list[dict]:
    """Query option and option API cells changed now, or whose referenced Inputs changed now,
    must be in the options for the values after this save (spec → 저장과 동시 편집). One save
    calls each option API with the same arguments once, and a failed connection not again."""
    errors: list[dict] = []
    calls = runtime.OptionApiCalls()
    for inp, s, cell in _cells_of(ctx, active, _fetched_options):
        values = after(*cell)
        refs = _refs(ctx, inp, s, cell[1], runtime.OPTION_ATTRS)
        if not values or (cell not in changed and not refs & changed):
            continue
        where = {"inputKey": cell[0], "item": cell[1]}
        try:
            pairs, _ = runtime.options(conn, ctx, inp, cell[1], after, user_id, calls)
        except runtime.InputsEmpty:
            pairs = []
        except QueryRejected:
            errors.append({**where, "reason": "OPTIONS_UNAVAILABLE"})
            continue
        except runtime.OptionApiFailed as e:  # names the failing Jira
            errors.append({**where, "reason": "OPTIONS_UNAVAILABLE", "detail": e.message})
            continue
        if not set(values) <= {v for v, _ in pairs}:
            errors.append({**where, "reason": "NOT_IN_OPTIONS"})
    return errors


def _has_action(inp: InputDef) -> bool:
    return inp.type == "CHECKBOX" and bool(_attr(inp, "action_type"))


def _rerun_actions(
    conn,
    ctx: Ctx,
    state: State,
    active: dict[str, list[str]],
    pending: dict[Cell, tuple[list[str], str]],
    changed: set[Cell],
    after,
    user_id: str,
    invalidated: list[Invalidated],
) -> list[Cell]:
    """Rerun the Action of checks made now (a copied check counts as new) and of kept checks
    whose referenced Inputs changed now. A FAIL or an error clears the check in `pending`.
    Returns the cells that passed (spec → ADMIN Query 바인드 변수)."""
    verified: list[Cell] = []
    for inp, s, cell in _cells_of(ctx, active, _has_action):
        if after(*cell) != ["Y"]:
            continue
        new_check = cell in pending and (state.value(cell) != ["Y"] or pending[cell][1] == "COPY")
        if not new_check and not _refs(ctx, inp, s, cell[1], runtime.ACTION_ATTRS) & changed:
            continue
        try:
            status, message = runtime.action(conn, ctx, inp, cell[1], after, user_id)
        except runtime.InputsEmpty:
            status, message = "ERROR", "A field this depends on is empty"
        if status == "OK":
            verified.append(cell)
            continue
        pending[cell] = ([], pending[cell][1] if cell in pending else "USER")
        reason = "ACTION_FAIL" if status == "FAIL" else "ACTION_ERROR"
        invalidated.append(
            Invalidated(input_key=cell[0], item=cell[1], reason=reason, message=message)
        )
    return verified


def set_support_period(conn, reg_id: int, body: SupportPeriodPatch, user: CurrentUser) -> SaveOut:
    reg = editable_or_409(conn, reg_id)
    changes = body.model_dump(exclude_unset=True)
    start = changes.get("support_start", reg.support_start)
    end = changes.get("support_end", reg.support_end)
    if start and end and start > end:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "The start date can't be after the end date",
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
        raise ApiError(404, "NOT_FOUND", "Registration not found")
    return reg


def deactivations(conn, regs: list[tuple[int, str]]) -> dict[int, tuple[str, datetime]]:
    """Reg ID -> (user name, time) of who deactivated each DEACTIVATED (reg ID, status) pair."""
    found = repo.last_deactivations(conn, [i for i, status in regs if status == "DEACTIVATED"])
    names = users.names(conn, [by for by, _ in found.values()])
    return {i: (names.get(by, by), at) for i, (by, at) in found.items()}


def editable_or_409(conn, reg_id: int) -> RegRow:
    """A user edit (values, Items, support period) needs a Registration that is not DEACTIVATED
    (spec → 비활성화 / 해제)."""
    reg = reg_or_404(conn, reg_id)
    if reg.status == "DEACTIVATED":
        raise ApiError(409, "RULE_VIOLATION", "A deactivated System can't be edited")
    return reg


# --- form ------------------------------------------------------------------------------------


def _form_sections(ctx: Ctx) -> list[FormSection]:
    return [
        FormSection(
            **s.model_dump(exclude={"inputs"}),
            inputs=[
                FormInput(**i.model_dump(), depends_on=runtime.depends_on(i, ctx.queries))
                for i in s.inputs
            ],
        )
        for s in ctx.defn.sections
        if s.inputs  # an empty Section is not shown (spec.md → Section)
    ]


def _source_lists(conn, ctx: Ctx, state: State, user_id: str) -> dict[str, set[str] | None]:
    """Section key -> Block/Label names its list query returns now (None: the query failed, so
    nothing is flagged). Only listed Sections that have Items."""
    out: dict[str, set[str] | None] = {}
    for s in ctx.defn.sections:
        if s.subcat_type in ctx.list_queries and state.items.get(s.section_key):
            try:
                pairs, _ = runtime.candidates(conn, ctx, s, _lookup(state), user_id)
                out[s.section_key] = {v for v, _ in pairs}
            except QueryRejected:
                out[s.section_key] = None
    return out


def _form_body(conn, ctx: Ctx, state: State, result: StatusResult, user_id: str) -> dict:
    lists = _source_lists(conn, ctx, state, user_id)
    items = [
        FormItem(
            section_key=sk,
            name=n,
            in_source_list=lists.get(sk) is None or n in lists[sk],
        )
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
    rev = ctx.revision.id if ctx.revision else None
    project_revs = revisions.list_for(conn, ctx.project.id)
    predecessors = []
    for p in link_sync.predecessors_of(conn, ctx.system.id, ctx.project.id, rev):
        s = systems.get(conn, p.system_id)
        per_rev = None
        if ctx.system.scope == "P" and s.scope == "PR":  # spec.md → PR 선행 → P 후행
            per_rev = []
            for r in project_revs:
                reg_id = repo.find(conn, s.id, ctx.project.id, r.id)
                reg = repo.get(conn, reg_id) if reg_id else None
                per_rev.append(
                    PredRevision(
                        revision_id=r.id,
                        revision_name=r.name,
                        registration_id=reg_id,
                        status=reg.status if reg else None,
                    )
                )
        reason = unavailable_reason(s.latest_version_id is not None, s.use)
        predecessors.append(
            FormPredecessor(
                system_id=p.system_id,
                name=p.system_name,
                description=s.description,
                scope=s.scope,
                available=reason is None,
                unavailable_reason=reason,
                registration_id=p.reg.id if p.reg else None,
                status=p.reg.status if p.reg else None,
                revisions=per_rev,
            )
        )
    sources = link_sync.Preds(conn, ctx.system.id, ctx.project.id, rev)
    issues = []
    for (k, i), d in _link_issues(links(conn, ctx, state)).items():
        source = sources.get(ctx.inputs[k][0].reuse.system_code)
        issues.append(
            LinkIssue(
                input_key=k,
                item=i,
                detail=d,
                predecessor_system_id=source.system_id,
                predecessor_registration_id=source.reg.id if source.reg else None,
            )
        )
    return {
        "version_id": ctx.version_id,
        "predecessors": predecessors,
        "sections": _form_sections(ctx),
        "items": items,
        "values": values,
        "missing": missing,
        "link_issues": issues,
    }


def display_name(conn, project: ProjectRow, viewer_team: str | None) -> str:
    aliases = {a.team_code: a.alias for a in projects.aliases(conn, project.id)}
    return aliases.get(viewer_team or "", project.name)


def form(conn, reg_id: int, user: CurrentUser) -> FormOut:
    reg = reg_or_404(conn, reg_id)
    ctx = reg_context(conn, reg)
    state = load_state(conn, reg_id, ctx)
    result = _evaluate(conn, reg.status, reg.support_end, ctx, state)
    off_by, off_at = deactivations(conn, [(reg.id, reg.status)]).get(reg.id, (None, None))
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
            display_name=display_name(conn, ctx.project, user.team_code),
        ),
        revision=RefName(id=ctx.revision.id, name=ctx.revision.name) if ctx.revision else None,
        version_id=ctx.version_id,
        version_no=ctx.version_no,
        status=reg.status,
        missing_count=reg.missing_count,
        origin=reg.origin,
        deactivated_by=off_by,
        deactivated_at=off_at,
        support_start=reg.support_start,
        support_end=reg.support_end,
        support_end_default=result.default_end,
    )
    return FormOut(registration=header, **_form_body(conn, ctx, state, result, user.user_id))


def new_form(
    conn,
    system_id: int,
    project_id: int,
    revision_id: int | None,
    user: CurrentUser,
    revision_name: str | None = None,
) -> FormOut:
    """The S4 input step: latest published version with a preview of the defaults.

    With `revision_name`, a Revision not added yet has no predecessor Registrations (S5-E)."""
    system, project, revision = check_target(
        conn, system_id, project_id, revision_id, revision_name
    )
    ctx = context(conn, system, system.latest_version_id, project, revision)
    state = State({}, {}, {})
    commons = [
        c for s in ctx.defn.sections if s.subcat_type is None for c in _section_cells(ctx, s, None)
    ]
    _sync_own(conn, None, ctx, state, user.user_id, commons)
    _fill_defaults(conn, None, ctx, state, commons, user.user_id, [])
    result = _evaluate(conn, None, None, ctx, state)
    return FormOut(registration=None, **_form_body(conn, ctx, state, result, user.user_id))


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


def _delete(conn, reg: RegRow, user_id: str) -> None:
    """Delete one Registration; an old version nobody follows any more becomes RETIRED."""
    repo.delete(conn, reg.id)
    versioning.retire_unused(conn, reg.system_id, user_id)


def delete_with(conn, plan: DeleteDryRun, user_id: str) -> None:
    """Delete the planned Registrations, or 409 if any may not be deleted by the requester."""
    if not plan.deletable:
        raise ApiError(
            409,
            "RULE_VIOLATION",
            "Some Systems can't be deleted",
            [
                {"field": "registrations", "reason": "NOT_DELETABLE", "detail": str(r.id)}
                for r in plan.registrations
                if not r.deletable
            ],
        )
    for r in plan.registrations:
        _delete(conn, repo.get(conn, r.id), user_id)


def delete_one(conn, reg_id: int, user: CurrentUser, *, dry_run_only: bool) -> RegDeleteOut | None:
    """DELETE /registrations/{id}. The successors that Link to it are listed, and recomputed
    after the delete (their link is broken, the copied values stay)."""
    reg = reg_or_404(conn, reg_id)
    successors = []
    for succ_id in link_sync.successor_regs(conn, reg, links_only=True):
        succ = repo.get(conn, succ_id)
        project = projects.get(conn, succ.project_id)
        rev = revisions.get(conn, succ.revision_id) if succ.revision_id else None
        successors.append(
            SuccessorRef(
                registration_id=succ.id,
                system_name=systems.get(conn, succ.system_id).system_name,
                project_display_name=display_name(conn, project, user.team_code),
                revision_name=rev.name if rev else None,
            )
        )
    plan = RegDeleteOut(deletable=can_delete(conn, reg_id, user), successors=successors)
    if dry_run_only:
        return plan
    if not plan.deletable:
        raise ApiError(
            409, "RULE_VIOLATION", "Only an ADMIN can delete a System with entered values"
        )
    _delete(conn, reg, user.user_id)
    sync_successors(conn, reg, user.user_id, "PRED_DELETE")
    return None


# --- deactivate / reactivate -----------------------------------------------------------------


def set_deactivated(conn, reg_id: int, deactivated: bool, user: CurrentUser) -> StatusOut:
    """Manual DEACTIVATED and its release (spec → 비활성화 / 해제, REASON MANUAL)."""
    reg = reg_or_404(conn, reg_id)
    if (reg.status == "DEACTIVATED") == deactivated:
        raise ApiError(
            409,
            "RULE_VIOLATION",
            "Already deactivated" if deactivated else "Not deactivated",
        )
    flag = "Y" if deactivated else "N"
    repo.add_event(conn, reg_id, "DEACTIVATE", None, flag, "MANUAL", user.user_id)
    reg = recompute(conn, reg_id, "MANUAL", user.user_id, deactivated=deactivated)
    reason = "PRED_DEACTIVATE" if deactivated else "PRED_REACTIVATE"
    sync_successors(conn, reg, user.user_id, reason)
    return StatusOut(status=reg.status, missing_count=reg.missing_count)


# --- history ---------------------------------------------------------------------------------


def _encode_cursor(row: repo.HistRow) -> str:
    raw = f"{row.at.isoformat()}|{row.kind}|{row.hist_id}"
    return base64.urlsafe_b64encode(raw.encode()).decode().rstrip("=")


def _decode_cursor(cursor: str) -> repo.Cursor:
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)).decode()
        at, kind, hist_id = raw.split("|")
        return datetime.fromisoformat(at), kind, int(hist_id)
    except ValueError:  # also bad base64 and bad UTF-8
        raise ApiError(
            400, "VALIDATION_FAILED", "Invalid cursor", [{"field": "cursor", "reason": "BAD"}]
        ) from None


def history(conn, reg_id: int, cursor: str | None, limit: int) -> HistoryOut:
    """Value and event history merged, newest first (ADR-0013), with an opaque cursor."""
    reg = reg_or_404(conn, reg_id)
    ctx = reg_context(conn, reg)
    after = _decode_cursor(cursor) if cursor else None
    rows = repo.history(conn, reg_id, after, limit + 1)
    page, more = rows[:limit], len(rows) > limit
    keys = {v: k for k, v in ctx.input_ids.items()}
    items = {it.id: it.name for it in repo.items(conn, reg_id)}
    names = users.names(conn, sorted({r.by for r in page}))
    entries = []
    for r in page:
        common = {"at": r.at, "by": r.by, "by_name": names.get(r.by, r.by)}
        if r.kind == "VALUE":
            key = keys.get(r.input_id, str(r.input_id))
            label = ctx.inputs[key][0].label if key in ctx.inputs else key
            entries.append(
                ValueEntry(
                    **common,
                    input_key=key,
                    label=label,
                    item=items.get(r.item_id),
                    value_seq=r.value_seq,
                    old_value=r.old_value,
                    new_value=r.new_value,
                    source=r.source,
                )
            )
        else:
            entries.append(
                EventEntry(
                    **common,
                    event_type=r.event_type,
                    from_value=r.from_value,
                    to_value=r.to_value,
                    reason=r.reason,
                )
            )
    next_cursor = _encode_cursor(page[-1]) if more else None
    return HistoryOut(entries=entries, next_cursor=next_cursor)
