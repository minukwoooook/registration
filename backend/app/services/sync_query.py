"""Sync Query definition (spec.md → Sync Query → 정의, 문장 검사, 바인드): read, check, save."""

import time
from dataclasses import dataclass

import oracledb

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser
from app.engine import query_executor
from app.engine.draft_validator import SyncRef, sync_bind_violations, sync_ref_missing
from app.engine.query_executor import QueryRejected, SyncDbError
from app.engine.sync_rules import Cell, sync_binds
from app.models.sync import (
    SyncBind,
    SyncBindsOut,
    SyncItemValues,
    SyncProblem,
    SyncQueryOut,
    SyncQueryPut,
    SyncStatementIn,
    SyncStatementOut,
    SyncStop,
    SyncTestError,
    SyncTestIn,
    SyncTestOut,
    SyncTestResult,
)
from app.models.systems import Definition, InputDef, Scope, SectionDef, SystemOut
from app.repositories import projects, revisions
from app.repositories import registrations as reg_repo
from app.repositories import sync_query as repo
from app.repositories import sync_run as run_repo
from app.services import registrations, sync_request, sync_runner
from app.services.health import latest_definition, sample


def _stop(conn, d: repo.SyncDef, viewer_team: str | None) -> SyncStop | None:
    """The attempt that stopped the System; its details are gone once that run is purged."""
    if d.stopped_at is None:
        return None
    stop = SyncStop(stopped_at=d.stopped_at, run_id=d.stop_run_id)
    run = run_repo.failed_run(conn, d.stop_run_id) if d.stop_run_id else None
    if run is None:
        return stop
    stop.registration_id = run.reg_id
    stop.fail_seq, stop.fail_item_name, stop.error = run.fail_seq, run.fail_item_name, run.error
    reg = reg_repo.get(conn, run.reg_id)
    if reg is not None:
        project = projects.get(conn, reg.project_id)
        stop.project_display_name = registrations.display_name(conn, project, viewer_team)
        if reg.revision_id:
            stop.revision_name = revisions.get(conn, reg.revision_id).name
    return stop


def _binds_of(sql: str) -> tuple[str, ...]:
    try:
        return tuple(query_executor.validate_sync(sql).binds)
    except QueryRejected:  # saved under rules that changed since: a run reports it
        return ()


def sync_refs(conn, system_id: int, d: repo.SyncDef | None = None) -> tuple[SyncRef, ...]:
    """What the saved statements refer to, for the problem state and the Draft warning."""
    d = d or repo.load(conn, system_id)
    return tuple(
        SyncRef(s.seq, _binds_of(s.sql_text), s.section_key, s.section_id is not None)
        for s in d.statements
    )


def get_query(conn: oracledb.Connection, system_id: int, viewer_team: str | None) -> SyncQueryOut:
    d = repo.load(conn, system_id)
    defn = latest_definition(conn, system_id)
    names = {s.section_key: s.name for s in getattr(defn, "sections", [])}
    return SyncQueryOut(
        use=d.use,
        statements=[
            SyncStatementOut(
                seq=s.seq,
                sql_text=s.sql_text,
                section_key=s.section_key,
                section_name=names.get(s.section_key),
            )
            for s in d.statements
        ],
        problems=[
            SyncProblem(seq=seq, input_key=input_key, section_key=section_key)
            for seq, input_key, section_key in sync_ref_missing(
                sync_refs(conn, system_id, d), defn or Definition()
            )
        ],
        stop=_stop(conn, d, viewer_team),
        updated_by=d.changed_by,
        updated_at=d.changed_at,
    )


def _item_section_ids(conn, system_id: int, defn: Definition | None) -> dict[str, int]:
    """Section key -> logical SECTION_ID of the Item Sections in `defn`."""
    keys = {s.section_key for s in getattr(defn, "sections", []) if s.subcat_type is not None}
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SECTION_KEY, SECTION_ID FROM R_SYS_SECTION WHERE SYSTEM_ID = :s", s=system_id
        )
        return {k: sid for k, sid in cur.fetchall() if k in keys}


def statement_violations(
    conn, system: SystemOut, defn: Definition | None, sql: str, section_key: str | None
) -> list[tuple[str, str | None]]:
    """Every rule of one statement (spec.md → Sync Query → 문장 검사): the static check first;
    only a statement that passes it gets the bind rules and the DB dictionary check."""
    try:
        parsed = query_executor.validate_sync(sql)
    except QueryRejected as e:
        return [(f["reason"], f["detail"]) for f in e.fields]
    out: list[tuple[str, str | None]] = list(
        sync_bind_violations(parsed.binds, section_key, defn or Definition(), system.scope)
    )
    try:
        query_executor.resolve_sync_target(conn, parsed.target)
    except QueryRejected as e:
        out += [(f["reason"], f["detail"]) for f in e.fields]
    return out


def _checked(
    conn, system: SystemOut, defn: Definition | None, statements: list[SyncStatementIn]
) -> dict[str, int]:
    """400 for a Section that is not an Item Section of `defn`, then 422 with each statement's
    `seq` (saving and the test run alike). Returns the Item Sections' IDs."""
    section_ids = _item_section_ids(conn, system.id, defn)
    bad_sections = [
        {"field": f"statements[{i}].sectionKey", "reason": "NOT_FOUND", "detail": st.section_key}
        for i, st in enumerate(statements)
        if st.section_key is not None and st.section_key not in section_ids
    ]
    if bad_sections:
        raise ApiError(400, "VALIDATION_FAILED", "Item Section을 확인하세요", bad_sections)
    rejected = [
        {"seq": seq, "reason": reason, "detail": detail}
        for seq, st in enumerate(statements, start=1)
        for reason, detail in statement_violations(conn, system, defn, st.sql_text, st.section_key)
    ]
    if rejected:
        raise ApiError(422, "QUERY_REJECTED", "쿼리 규약을 위반했습니다", rejected)
    return section_ids


def put_query(
    conn: oracledb.Connection, system: SystemOut, body: SyncQueryPut, user: CurrentUser
) -> SyncQueryOut:
    if body.use and not body.statements:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "사용하려면 문장이 1개 이상 필요합니다",
            [{"field": "statements", "reason": "REQUIRED"}],
        )
    defn = latest_definition(conn, system.id)
    section_ids = _checked(conn, system, defn, body.statements)
    statements = [
        (st.sql_text, section_ids[st.section_key] if st.section_key else None)
        for st in body.statements
    ]
    turned_on = body.use and not repo.load(conn, system.id).use
    repo.replace(conn, system.id, body.use, statements, user.user_id)
    if turned_on:
        _set_baselines(conn, system.id, user.user_id)
    return get_query(conn, system.id, user.team_code)


@dataclass
class _Sample:
    """The sample of the bind table and the test run: its codes and, if this System has a
    Registration there, its saved values and Items in use."""

    reg_id: int | None
    project_code: str | None
    revision: str | None
    cells: dict[Cell, list[str]]
    items: dict[str, list[str]]

    def binds(self, item: str | None = None) -> dict[str, str | None]:
        return sync_binds(self.project_code, self.revision, self.cells, item)


def _sample(conn, system: SystemOut, project_id: int | None, revision_id: int | None) -> _Sample:
    p, r = sample(conn, project_id, revision_id)
    reg_id = reg_repo.find(conn, system.id, p.id, r.id if r else None) if p else None
    cells: dict[Cell, list[str]] = {}
    items: dict[str, list[str]] = {}
    if reg_id:
        ctx = registrations.reg_context(conn, reg_repo.get(conn, reg_id))
        state = registrations.load_state(conn, reg_id, ctx)
        cells = {c: v for c, (v, _) in state.cells.items()}
        items = state.items
    return _Sample(reg_id, p.code if p else None, r.name if r else None, cells, items)


def _bindable(defn: Definition, scope) -> list[tuple[SectionDef, list[InputDef]]]:
    """Per Section of the latest definition, the Inputs its statements may bind."""
    out = []
    for sec in defn.sections:
        unit = None if sec.subcat_type is None else sec.section_key
        inputs = [
            i
            for i in sec.inputs
            if not sync_bind_violations([f"in_{i.input_key}"], unit, defn, scope)
        ]
        out.append((sec, inputs))
    return out


def bind_rows(
    conn, system: SystemOut, project_id: int | None, revision_id: int | None
) -> SyncBindsOut:
    s = _sample(conn, system, project_id, revision_id)
    defn = latest_definition(conn, system.id) or Definition()
    common = s.binds()
    rows = [
        SyncBind(
            name="project_code",
            label="Project 코드",
            value=s.project_code,
            editable=False,
            section_key=None,
        )
    ]
    if system.scope != Scope.P:
        rows.append(
            SyncBind(
                name="revision",
                label="Revision",
                value=s.revision,
                editable=False,
                section_key=None,
            )
        )
    rows.append(
        SyncBind(name="item_name", label="Item 이름", value=None, editable=True, section_key=None)
    )
    items: dict[str, list[SyncItemValues]] = {}
    for sec, inputs in _bindable(defn, system.scope):
        per_item = sec.subcat_type is not None
        names = [f"in_{i.input_key}" for i in inputs]
        rows += [
            SyncBind(
                name=n,
                label=i.label,
                value=None if per_item else common.get(n),
                editable=True,
                section_key=sec.section_key,
            )
            for n, i in zip(names, inputs, strict=True)
        ]
        if per_item and s.reg_id:
            items[sec.section_key] = [
                SyncItemValues(item_name=it, values={n: s.binds(it).get(n) for n in names})
                for it in s.items.get(sec.section_key, [])
            ]
    return SyncBindsOut(registration_id=s.reg_id, binds=rows, items=items)


def test_run(conn: oracledb.Connection, system: SystemOut, body: SyncTestIn) -> SyncTestOut:
    """Runs the whole list as a run would, then rolls back (spec.md → Sync Query → 테스트 실행).
    The values are the sample's saved ones, changed by `binds` and `itemBinds`."""
    if body.sample_project_id is None:
        raise ApiError(
            400,
            "VALIDATION_FAILED",
            "샘플 Project를 고르세요",
            [{"field": "sampleProjectId", "reason": "REQUIRED"}],
        )
    defn = latest_definition(conn, system.id)
    _checked(conn, system, defn, body.statements)
    s = _sample(conn, system, body.sample_project_id, body.sample_revision_id)
    unknown = [
        {"field": f"itemBinds.{sec}.{name}", "reason": "NOT_FOUND", "detail": name}
        for sec, by_item in body.item_binds.items()
        for name in by_item
        if name not in s.items.get(sec, [])
    ]
    if unknown:
        raise ApiError(400, "VALIDATION_FAILED", "샘플에 없는 Item입니다", unknown)
    common_keys = {
        f"in_{i.input_key}"
        for sec in getattr(defn, "sections", [])
        if sec.subcat_type is None
        for i in sec.inputs
    }
    common = {k: v for k, v in body.binds.items() if k in common_keys}
    deadline = time.monotonic() + sync_runner.TIMEOUT_MS / 1000
    results: list[SyncTestResult] = []
    try:
        for seq, st in enumerate(body.statements, start=1):
            if st.section_key is None:
                runs = [(None, {**s.binds(), **common})]
            elif s.items.get(st.section_key):
                given = body.item_binds.get(st.section_key, {})
                runs = [
                    (it, {**s.binds(it), **common, **given.get(it, {})})
                    for it in s.items[st.section_key]
                ]
            else:  # no Registration or no Item: once, with the item_name given
                runs = [(body.binds.get("item_name"), {**s.binds(), **body.binds})]
            for item, binds in runs:
                left_ms = int((deadline - time.monotonic()) * 1000)
                try:
                    if left_ms <= 0:
                        raise SyncDbError(None, "제한 시간 초과", timeout=True)
                    n = query_executor.execute_sync(conn, st.sql_text, binds, timeout_ms=left_ms)
                except SyncDbError as e:
                    if e.timeout:
                        raise ApiError(
                            422,
                            "QUERY_REJECTED",
                            "제한 시간을 넘었습니다",
                            [{"seq": seq, "reason": "TIMEOUT", "detail": None}],
                        ) from None
                    return SyncTestOut(
                        ok=False,
                        results=results,
                        error=SyncTestError(seq=seq, item_name=item, message=e.message),
                    )
                except QueryRejected as e:
                    raise ApiError(
                        422,
                        "QUERY_REJECTED",
                        "쿼리 규약을 위반했습니다",
                        [{"seq": seq, **f} for f in e.fields],
                    ) from None
                results.append(SyncTestResult(seq=seq, item_name=item, row_count=n))
        return SyncTestOut(ok=True, results=results, error=None)
    finally:
        if conn.is_healthy():
            conn.rollback()


def _set_baselines(conn, system_id: int, user_id: str) -> None:
    """Turning Sync on applies only what happens from now (spec.md → Sync Query → 트리거): every
    registered Registration gets its current fingerprint and no request."""
    where = "SYSTEM_ID = :s AND STATUS = 'IN_PROGRESS'"
    for reg_id in reg_repo.ids_where(conn, where, s=system_id):
        reg = reg_repo.lock(conn, reg_id)
        ctx = registrations.reg_context(conn, reg)
        state = registrations.load_state(conn, reg_id, ctx)
        sync_request.set_baseline(conn, reg, ctx, state, user_id)
