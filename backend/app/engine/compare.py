"""S12 값 비교: lining up several Registrations of one System (spec.md → 4-1 System 기준 화면).

Pure. Rows are matched by Input Key, Items by name. A cell is absent when the Registration's
version has no such Input (NOT_IN_VERSION) or the Registration has no such Item (NO_ITEM).
A cell differs when it is not the same as the base cell; several values compare as a set.
"""

from dataclasses import dataclass, field

Cell = tuple[str, str | None]  # (input key, item name)


@dataclass(frozen=True)
class RowDef:
    section_key: str
    section_name: str
    item_section: bool
    input_key: str
    label: str
    required: bool


@dataclass(frozen=True)
class RegValues:
    reg_id: int
    version_no: int
    keys: frozenset[str]  # Input Keys of the version the Registration follows
    items: dict[str, list[str]]  # section key -> active Item names
    cells: dict[Cell, tuple[list[str], str]]  # -> (values, source)


@dataclass
class CompareCell:
    values: list[str] = field(default_factory=list)
    source: str | None = None
    absent: str | None = None  # NOT_IN_VERSION / NO_ITEM
    version_no: int | None = None  # NOT_IN_VERSION: the Registration's version
    diff: bool = False


@dataclass
class CompareRow:
    section_key: str
    section_name: str
    item: str | None
    input_key: str
    label: str
    required: bool
    cells: dict[int, CompareCell]


def _cell(reg: RegValues, row: RowDef, item: str | None) -> CompareCell:
    if row.input_key not in reg.keys:
        return CompareCell(absent="NOT_IN_VERSION", version_no=reg.version_no)
    if item is not None and item not in reg.items.get(row.section_key, []):
        return CompareCell(absent="NO_ITEM")
    values, source = reg.cells.get((row.input_key, item), ([], None))
    return CompareCell(values=list(values), source=source if values else None)


def _same(a: CompareCell, b: CompareCell) -> bool:
    return a.absent == b.absent and sorted(a.values) == sorted(b.values)


def compare(rows: list[RowDef], regs: list[RegValues], base: int) -> list[CompareRow]:
    """Rows in the order given, an Item Section's rows grouped Item by Item."""
    sections: dict[str, list[RowDef]] = {}
    for row in rows:
        sections.setdefault(row.section_key, []).append(row)
    out = []
    for key, defs in sections.items():
        if defs[0].item_section:
            names = [n for r in regs for n in r.items.get(key, [])]
            items: list[str | None] = list(dict.fromkeys(names))
        else:
            items = [None]
        for item in items:
            for row in defs:
                cells = {r.reg_id: _cell(r, row, item) for r in regs}
                for rid, c in cells.items():
                    c.diff = rid != base and not _same(c, cells[base])
                out.append(
                    CompareRow(
                        row.section_key,
                        row.section_name,
                        item,
                        row.input_key,
                        row.label,
                        row.required,
                        cells,
                    )
                )
    return out
