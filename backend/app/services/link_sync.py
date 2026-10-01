"""Finding the predecessor values a Registration's Link/Prefill Inputs read, and the successor
Registrations a change must reach (spec.md → 선행 Input 연결, ADR-0010).

Only repositories are used here, so the registrations service can call in without a cycle; it
writes the values, recomputes the status and walks the chain.
"""

from dataclasses import dataclass

from app.engine.link_rules import Cell, PredFacts, Resolved, resolve
from app.models.systems import Definition, ReuseMode
from app.repositories import predecessors, systems, versioning
from app.repositories import registrations as repo
from app.repositories.registrations import RegRow


@dataclass
class Pred:
    """A predecessor Registration as a successor sees it."""

    system_id: int
    system_name: str
    reg: RegRow | None
    facts: PredFacts | None


def _facts(conn, reg: RegRow) -> PredFacts:
    defn = versioning.load_definition(conn, reg.version_id)
    section_ids, input_ids = repo.logical_ids(conn, reg.system_id)
    item_sections = {section_ids[s.section_key] for s in defn.sections if s.subcat_type is not None}
    names = {it.id: it.name for it in repo.items(conn, reg.id) if it.use}
    keys = {v: k for k, v in input_ids.items()}
    cells: dict[Cell, list[str]] = {}
    for v in repo.values(conn, reg.id):
        if v.item_id is not None and v.item_id not in names:
            continue  # a removed Item
        cells.setdefault((keys[v.input_id], names.get(v.item_id)), []).append(v.text)
    sources = {
        i.input_key: section_ids[s.section_key] in item_sections
        for s in defn.sections
        for i in s.inputs
    }
    return PredFacts(reg.status == "DEACTIVATED", sources, cells)


class Preds:
    """The predecessor Registrations of one successor Registration, loaded once."""

    def __init__(self, conn, system_id: int, project_id: int, revision_id: int | None):
        self.listed = {p.id: p for p in predecessors.predecessors(conn, system_id)}
        self._conn, self._project, self._revision = conn, project_id, revision_id
        self._by_code: dict[str, Pred] = {}

    def get(self, code: str) -> Pred | None:
        if code not in self._by_code:
            s = systems.get_by_code(self._conn, code)
            if s is None:
                return None
            rev = None if s.scope == "P" else self._revision
            reg_id = repo.find(self._conn, s.id, self._project, rev)
            reg = repo.get(self._conn, reg_id) if reg_id else None
            facts = _facts(self._conn, reg) if reg else None
            self._by_code[code] = Pred(s.id, s.system_name, reg, facts)
        return self._by_code[code]


def resolve_cells(
    conn,
    system_id: int,
    project_id: int,
    revision_id: int | None,
    defn: Definition,
    items: dict[str, list[str]],
) -> dict[Cell, tuple[ReuseMode, Resolved]]:
    """(mode, predecessor value) of every active Link/Prefill cell."""
    preds = Preds(conn, system_id, project_id, revision_id)
    out: dict[Cell, tuple[ReuseMode, Resolved]] = {}
    for s in defn.sections:
        for i in s.inputs:
            if i.reuse is None:
                continue
            pred = preds.get(i.reuse.system_code)
            listed = pred is not None and pred.system_id in preds.listed
            for item in [None] if s.subcat_type is None else items.get(s.section_key, []):
                facts = pred.facts if pred else None
                out[(i.input_key, item)] = (
                    i.reuse.mode,
                    resolve(facts, listed, i.reuse.input_key, item),
                )
    return out


def predecessors_of(conn, system_id: int, project_id: int, revision_id: int | None) -> list[Pred]:
    """Every listed predecessor System with the Registration this one would read."""
    preds = Preds(conn, system_id, project_id, revision_id)
    return [preds.get(p.code) for p in sorted(preds.listed.values(), key=lambda p: p.code)]


def successor_regs(conn, reg: RegRow, *, links_only: bool = False) -> list[int]:
    """Registrations of the successor Systems that read `reg`: in the same Project, and for a PR
    predecessor the same Revision. `links_only`: only those whose version has a LINK Input
    from this System."""
    out: list[int] = []
    for s in predecessors.successors(conn, reg.system_id):
        if reg.revision_id is None:
            ids = repo.ids_where(
                conn, "SYSTEM_ID = :s AND PROJECT_ID = :p", s=s.id, p=reg.project_id
            )
        else:
            ids = repo.ids_where(
                conn, "SYSTEM_ID = :s AND REVISION_ID = :r", s=s.id, r=reg.revision_id
            )
        for reg_id in ids:
            if not links_only or _links_from(conn, reg_id, reg.system_id):
                out.append(reg_id)
    return out


def _links_from(conn, reg_id: int, source_system_id: int) -> bool:
    succ = repo.get(conn, reg_id)
    source = systems.get(conn, source_system_id)
    defn = versioning.load_definition(conn, succ.version_id)
    return any(
        i.reuse is not None
        and i.reuse.mode == ReuseMode.LINK
        and i.reuse.system_code == source.system_code
        for s in defn.sections
        for i in s.inputs
    )
