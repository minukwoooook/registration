"""S12 System 기준 화면: one System's Registrations and their values side by side
(spec.md → 4-1 System 기준 화면; ADR-0018 screen-level read)."""

from dataclasses import dataclass

from app.api.errors import ApiError
from app.auth.adapter import CurrentUser
from app.engine.compare import RegValues, RowDef, compare
from app.engine.project_rules import display_name
from app.engine.status_engine import default_support_end
from app.models.system_view import (
    CompareCellOut,
    CompareColumn,
    CompareOut,
    CompareRowOut,
    ListColumn,
    ListRow,
    RegistrationListOut,
    ViewSystem,
)
from app.models.systems import Definition, SystemOut
from app.repositories import projects, revisions, systems, versioning
from app.repositories import registrations as repo
from app.repositories.registrations import RegRow

STATUSES = ("IN_PROGRESS", "INCOMPLETE", "DONE", "DEACTIVATED")


def _system_or_404(conn, system_id: int) -> SystemOut:
    s = systems.get(conn, system_id)
    if s is None:
        raise ApiError(404, "NOT_FOUND", "System이 없습니다")
    return s


def _view_system(s: SystemOut) -> ViewSystem:
    return ViewSystem(
        system_id=s.id,
        system_code=s.system_code,
        system_name=s.system_name,
        scope=s.scope,
        description=s.description,
        owners=[o.name for o in s.owners],
        latest_version_no=s.latest_version_no,
    )


@dataclass
class _Reg:
    row: RegRow
    version_no: int
    project_name: str
    revision_name: str | None
    items: dict[str, list[str]]  # section key -> active Item names
    cells: dict[tuple[str, str | None], tuple[list[str], str]]


class _Loader:
    """Values of one System's Registrations, with the definitions loaded once per version."""

    def __init__(self, conn, system: SystemOut, viewer_team: str | None):
        self.conn, self.system, self.team = conn, system, viewer_team
        section_ids, input_ids = repo.logical_ids(conn, system.id)
        self.section_key = {v: k for k, v in section_ids.items()}
        self.input_key = {v: k for k, v in input_ids.items()}
        self.aliases = projects.all_aliases(conn)
        self._defs: dict[int, Definition] = {}
        self._numbers: dict[int, int] = {}

    def definition(self, version_id: int) -> Definition:
        if version_id not in self._defs:
            self._defs[version_id] = versioning.load_definition(self.conn, version_id)
            self._numbers[version_id] = versioning.get_version(self.conn, version_id).version_no
        return self._defs[version_id]

    def load(self, reg: RegRow) -> _Reg:
        self.definition(reg.version_id)
        project = projects.get(self.conn, reg.project_id)
        rev = revisions.get(self.conn, reg.revision_id) if reg.revision_id else None
        names, items = {}, {}
        for it in repo.items(self.conn, reg.id):
            if it.use:
                names[it.id] = it.name
                items.setdefault(self.section_key[it.section_id], []).append(it.name)
        cells: dict[tuple[str, str | None], tuple[list[str], str]] = {}
        for v in repo.values(self.conn, reg.id):
            if v.item_id is not None and v.item_id not in names:
                continue  # a removed Item
            key = (self.input_key[v.input_id], names.get(v.item_id))
            vals, _ = cells.get(key, ([], v.source))
            cells[key] = ([*vals, v.text], v.source)
        name = display_name(project.name, self.aliases.get(project.id, {}), self.team)
        return _Reg(
            reg, self._numbers[reg.version_id], name, rev.name if rev else None, items, cells
        )


# --- 등록 목록 -----------------------------------------------------------------------------------


def _columns(defn: Definition | None) -> list[ListColumn]:
    out = []
    for s in defn.sections if defn else []:
        if s.subcat_type is None:
            out += [ListColumn(key=i.input_key, label=i.label, kind="INPUT") for i in s.inputs]
        elif s.inputs:
            out.append(ListColumn(key=s.section_key, label=s.name, kind="SECTION"))
    return out


def registration_list(
    conn, system_id: int, team: str, status: str | None, user: CurrentUser
) -> RegistrationListOut:
    system = _system_or_404(conn, system_id)
    loader = _Loader(conn, system, user.team_code)
    latest = loader.definition(system.latest_version_id) if system.latest_version_id else None
    columns = _columns(latest)
    regs = [repo.get(conn, rid) for rid in repo.ids_where(conn, "SYSTEM_ID = :s", s=system_id)]
    counts = {s: sum(1 for r in regs if r.status == s) for s in STATUSES}
    teams = projects.all_teams(conn)
    rows = []
    for reg in regs:
        if team != "all" and user.team_code not in teams.get(reg.project_id, set()):
            continue
        if status and reg.status != status:
            continue
        r = loader.load(reg)
        mtos = [x.mto for x in revisions.list_for(conn, reg.project_id)]
        rev_mto = revisions.get(conn, reg.revision_id).mto if reg.revision_id else None
        default_end = default_support_end(system.scope, rev_mto, mtos)
        values = {
            c.key: r.items.get(c.key, [])
            if c.kind == "SECTION"
            else r.cells.get((c.key, None), ([], ""))[0]
            for c in columns
        }
        rows.append(
            ListRow(
                registration_id=reg.id,
                project_id=reg.project_id,
                project_display_name=r.project_name,
                revision_name=r.revision_name,
                status=reg.status,
                missing_count=reg.missing_count,
                version_no=r.version_no,
                support_start=reg.support_start,
                support_end=reg.support_end or default_end,
                support_end_default=reg.support_end is None and default_end is not None,
                values=values,
            )
        )
    rows.sort(key=lambda x: (x.project_display_name, x.revision_name or "", x.registration_id))
    return RegistrationListOut(
        system=_view_system(system), counts=counts, columns=columns, rows=rows
    )


# --- 값 비교 ------------------------------------------------------------------------------------


def _bad(reason: str, field: str = "regs") -> ApiError:
    return ApiError(
        400, "VALIDATION_FAILED", "비교 대상을 확인하세요", [{"field": field, "reason": reason}]
    )


def _row_defs(defs: list[Definition]) -> list[RowDef]:
    """Rows from the definitions, newest first: an Input takes its label from the newest one."""
    seen: dict[str, RowDef] = {}
    for d in defs:
        for s in d.sections:
            for i in s.inputs:
                if i.input_key not in seen:
                    seen[i.input_key] = RowDef(
                        s.section_key,
                        s.name,
                        s.subcat_type is not None,
                        i.input_key,
                        i.label,
                        i.required,
                    )
    return list(seen.values())


def compare_values(
    conn, system_id: int, regs: str, base: int | None, user: CurrentUser
) -> CompareOut:
    system = _system_or_404(conn, system_id)
    try:
        ids = list(dict.fromkeys(int(x) for x in regs.split(",") if x.strip()))
    except ValueError:
        raise _bad("NOT_A_NUMBER") from None
    if not ids:
        raise _bad("EMPTY")
    rows = [repo.get(conn, rid) for rid in ids]
    if any(r is None or r.system_id != system_id for r in rows):
        raise _bad("NOT_OF_SYSTEM")
    base = ids[0] if base is None else base
    if base not in ids:
        raise _bad("BASE_NOT_IN_REGS", "base")
    loader = _Loader(conn, system, user.team_code)
    loaded = [loader.load(r) for r in rows]
    # The latest version gives the order; the followed versions, newest first, add the rest.
    followed = sorted({r.version_no: r.row.version_id for r in loaded}.items(), reverse=True)
    defs = [loader.definition(system.latest_version_id)]
    defs += [loader.definition(vid) for _, vid in followed]

    def keys(version_id: int) -> frozenset[str]:
        return frozenset(
            i.input_key for s in loader.definition(version_id).sections for i in s.inputs
        )

    values = [
        RegValues(r.row.id, r.version_no, keys(r.row.version_id), r.items, r.cells) for r in loaded
    ]
    out_rows = compare(_row_defs(defs), values, base)
    return CompareOut(
        system=_view_system(system),
        base=base,
        columns=[
            CompareColumn(
                registration_id=r.row.id,
                label=f"{r.project_name}/{r.revision_name}" if r.revision_name else r.project_name,
                version_no=r.version_no,
                status=r.row.status,
                missing_count=r.row.missing_count,
            )
            for r in loaded
        ],
        rows=[
            CompareRowOut(
                section_key=x.section_key,
                section_name=x.section_name,
                item=x.item,
                input_key=x.input_key,
                label=x.label,
                required=x.required,
                cells={
                    str(rid): CompareCellOut(
                        values=c.values,
                        source=c.source,
                        absent=c.absent,
                        version_no=c.version_no,
                        diff=c.diff,
                    )
                    for rid, c in x.cells.items()
                },
            )
            for x in out_rows
        ],
    )
