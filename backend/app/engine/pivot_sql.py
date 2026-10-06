"""The owner's PIVOT SQL for one System Version and Section (spec.md → PIVOT SQL 복사, ADR-0015).

Pure: builds text only. Rows come from V_REG_SUMMARY so a Registration without values still
shows; values come from V_REG_VALUE, several values of a cell joined in VALUE_SEQ order. Columns
are the Input Keys as quoted lower-case identifiers, so they never clash with the fixed columns
or reserved words.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class PivotSpec:
    system_code: str
    scope: str  # P / PR
    section_key: str
    item_section: bool
    input_keys: list[str]
    active_only: bool


def _lit(text: str) -> str:
    return "'" + text.replace("'", "''") + "'"


def build(spec: PivotSpec) -> str:
    keys = ["PROJECT_CODE"] + (["REVISION_NAME"] if spec.scope == "PR" else [])
    where = f"s.SYSTEM_CODE = {_lit(spec.system_code)}"
    if spec.active_only:
        where += "\n           AND s.STATUS = 'IN_PROGRESS'"
    if not spec.input_keys:
        cols = ", ".join(f"s.{k}" for k in keys)
        return (
            f"SELECT {cols}\n  FROM R_V_REG_SUMMARY s\n WHERE {where}\n ORDER BY {', '.join(keys)}"
        )
    row_keys = [f"s.{k}" for k in keys] + (["v.ITEM_NAME"] if spec.item_section else [])
    order = keys + (["ITEM_NAME"] if spec.item_section else [])
    group = ", ".join([*row_keys, "v.INPUT_KEY"])
    pivot_in = ", ".join(f'{_lit(k)} AS "{k}"' for k in spec.input_keys)
    return (
        f"SELECT *\n"
        f"  FROM (SELECT {group},\n"
        f"               LISTAGG(v.VALUE_TEXT, ', ' ON OVERFLOW TRUNCATE)\n"
        f"                 WITHIN GROUP (ORDER BY v.VALUE_SEQ) AS VALUE_TEXT\n"
        f"          FROM R_V_REG_SUMMARY s\n"
        f"          LEFT JOIN R_V_REG_VALUE v\n"
        f"            ON v.SYSTEM_CODE = s.SYSTEM_CODE\n"
        f"           AND v.PROJECT_CODE = s.PROJECT_CODE\n"
        f"           AND NVL(v.REVISION_NAME, '-') = NVL(s.REVISION_NAME, '-')\n"
        f"           AND v.SECTION_KEY = {_lit(spec.section_key)}\n"
        f"         WHERE {where}\n"
        f"         GROUP BY {group})\n"
        f" PIVOT (MAX(VALUE_TEXT) FOR INPUT_KEY IN ({pivot_in}))\n"
        f" ORDER BY {', '.join(order)}"
    )
