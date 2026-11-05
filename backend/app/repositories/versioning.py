"""SYS_VERSION and the definition tables (SYS_SECTION[_VER], SYS_INPUT[_VER], ATTR, OPTION).

Logical rows (SYS_SECTION, SYS_INPUT) are kept only while some version uses them; a Draft that
is saved or discarded removes the logical rows no version uses any more, so their keys are free.
"""

from dataclasses import dataclass

import oracledb

from app.models.systems import (
    COMMON_SECTION_NAME,
    AttrDef,
    Definition,
    DisplayPatch,
    InputDef,
    OptionDef,
    ReuseDef,
    SectionDef,
    VersionSummary,
)
from app.repositories.rows import is_y, yn

_DEF_TABLES = ("R_SYS_INPUT_OPTION", "R_SYS_INPUT_ATTR", "R_SYS_INPUT_VER", "R_SYS_SECTION_VER")


@dataclass
class VersionRow:
    version_id: int
    system_id: int
    version_no: int | None
    state: str


# --- versions --------------------------------------------------------------------------------


def get_version(conn: oracledb.Connection, version_id: int) -> VersionRow | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SYS_VERSION_ID, SYSTEM_ID, VERSION_NO, STATE FROM R_SYS_VERSION"
            " WHERE SYS_VERSION_ID = :id",
            id=version_id,
        )
        row = cur.fetchone()
    return VersionRow(*row) if row else None


def draft_id(conn: oracledb.Connection, system_id: int) -> int | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SYS_VERSION_ID FROM R_SYS_VERSION WHERE SYSTEM_ID = :s AND STATE = 'DRAFT'",
            s=system_id,
        )
        row = cur.fetchone()
    return row[0] if row else None


def latest_published(conn: oracledb.Connection, system_id: int) -> VersionRow | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SYS_VERSION_ID, SYSTEM_ID, VERSION_NO, STATE FROM R_SYS_VERSION"
            " WHERE SYSTEM_ID = :s AND STATE = 'PUBLISHED'"
            " ORDER BY VERSION_NO DESC FETCH FIRST 1 ROWS ONLY",
            s=system_id,
        )
        row = cur.fetchone()
    return VersionRow(*row) if row else None


def create_version(conn: oracledb.Connection, system_id: int, user_id: str) -> int:
    """A new Draft (the unique index allows one per System)."""
    with conn.cursor() as cur:
        new_id = cur.var(int)
        cur.execute(
            "INSERT INTO R_SYS_VERSION (SYSTEM_ID, STATE, CREATED_BY, UPDATED_BY)"
            " VALUES (:s, 'DRAFT', :u, :u) RETURNING SYS_VERSION_ID INTO :new_id",
            s=system_id,
            u=user_id,
            new_id=new_id,
        )
        return new_id.getvalue()[0]


def publish(
    conn: oracledb.Connection, version_id: int, system_id: int, note: str | None, user_id: str
) -> int:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT NVL(MAX(VERSION_NO), 0) + 1 FROM R_SYS_VERSION WHERE SYSTEM_ID = :s",
            s=system_id,
        )
        (version_no,) = cur.fetchone()
        cur.execute(
            "UPDATE R_SYS_VERSION SET STATE = 'PUBLISHED', VERSION_NO = :no, NOTE = :note,"
            " PUBLISHED_BY = :u, PUBLISHED_AT = SYSTIMESTAMP, UPDATED_BY = :u,"
            " UPDATED_AT = SYSTIMESTAMP WHERE SYS_VERSION_ID = :v",
            no=version_no,
            note=note,
            u=user_id,
            v=version_id,
        )
    return version_no


def list_versions(conn: oracledb.Connection, system_id: int) -> list[VersionSummary]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT v.SYS_VERSION_ID, v.VERSION_NO, v.STATE, v.NOTE, v.PUBLISHED_BY,"
            " v.PUBLISHED_AT, (SELECT COUNT(*) FROM R_REGISTRATION r"
            "                   WHERE r.SYS_VERSION_ID = v.SYS_VERSION_ID)"
            " FROM R_SYS_VERSION v WHERE v.SYSTEM_ID = :s"
            " ORDER BY CASE WHEN v.STATE = 'DRAFT' THEN 0 ELSE 1 END, v.VERSION_NO DESC",
            s=system_id,
        )
        return [
            VersionSummary(
                version_id=r[0],
                version_no=r[1],
                state=r[2],
                note=r[3],
                published_by=r[4],
                published_at=r[5],
                registration_count=r[6],
            )
            for r in cur.fetchall()
        ]


def delete_version(conn: oracledb.Connection, version_id: int) -> None:
    with conn.cursor() as cur:
        _delete_definition(cur, version_id)
        cur.execute("DELETE FROM R_SYS_VERSION WHERE SYS_VERSION_ID = :v", v=version_id)


def retire_unused(conn: oracledb.Connection, system_id: int, user_id: str) -> list[int]:
    """RETIRE every published version but the latest that no Registration follows; returns
    their version numbers (spec.md → 버전 관리)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT v.SYS_VERSION_ID, v.VERSION_NO FROM R_SYS_VERSION v"
            " WHERE v.SYSTEM_ID = :s AND v.STATE = 'PUBLISHED'"
            " AND v.VERSION_NO < (SELECT MAX(x.VERSION_NO) FROM R_SYS_VERSION x"
            "                      WHERE x.SYSTEM_ID = :s AND x.STATE = 'PUBLISHED')"
            " AND NOT EXISTS (SELECT 1 FROM R_REGISTRATION r"
            "                  WHERE r.SYS_VERSION_ID = v.SYS_VERSION_ID)"
            " ORDER BY v.VERSION_NO",
            s=system_id,
        )
        rows = cur.fetchall()
        cur.executemany(
            "UPDATE R_SYS_VERSION SET STATE = 'RETIRED', UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP"
            " WHERE SYS_VERSION_ID = :v",
            [{"u": user_id, "v": vid} for vid, _ in rows],
        )
    return [no for _, no in rows]


def touch(conn: oracledb.Connection, version_id: int, user_id: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE R_SYS_VERSION SET UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP"
            " WHERE SYS_VERSION_ID = :v",
            u=user_id,
            v=version_id,
        )


# --- definitions -----------------------------------------------------------------------------


def load_definition(conn: oracledb.Connection, version_id: int) -> Definition:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT s.SECTION_ID, s.SECTION_KEY, sv.SECTION_NAME, t.TYPE_CODE, sv.MIN_ITEMS,"
            " sv.ITEM_LABEL, sv.ITEM_DESC, sv.ITEM_PLACEHOLDER"
            " FROM R_SYS_SECTION_VER sv JOIN R_SYS_SECTION s ON s.SECTION_ID = sv.SECTION_ID"
            " LEFT JOIN R_SUBCAT_TYPE t ON t.SUBCAT_TYPE_ID = s.SUBCAT_TYPE_ID"
            " WHERE sv.SYS_VERSION_ID = :v ORDER BY sv.SORT_ORDER, s.SECTION_KEY",
            v=version_id,
        )
        sections = {
            r[0]: SectionDef(
                section_key=r[1],
                name=r[2],
                subcat_type=r[3],
                min_items=r[4],
                item_label=r[5],
                item_description=r[6],
                item_placeholder=r[7],
            )
            for r in cur.fetchall()
        }
        cur.execute(
            "SELECT i.INPUT_ID, i.SECTION_ID, i.INPUT_KEY, i.INPUT_TYPE, iv.LABEL,"
            " iv.DESCRIPTION, iv.REQUIRED_YN, iv.REUSE_MODE, ss.SYSTEM_CODE, src.INPUT_KEY,"
            " ss.SYSTEM_NAME, iv.INPUT_GROUP"
            " FROM R_SYS_INPUT_VER iv JOIN R_SYS_INPUT i ON i.INPUT_ID = iv.INPUT_ID"
            " LEFT JOIN R_SYS_INPUT src ON src.INPUT_ID = iv.SRC_INPUT_ID"
            " LEFT JOIN R_SYS_SYSTEM ss ON ss.SYSTEM_ID = src.SYSTEM_ID"
            " WHERE iv.SYS_VERSION_ID = :v ORDER BY iv.SORT_ORDER, i.INPUT_KEY",
            v=version_id,
        )
        inputs: dict[int, InputDef] = {}
        for r in cur.fetchall():
            input_id, section_id, key, type_, label, descr, required, mode = r[:8]
            reuse = (
                ReuseDef(mode=mode, system_code=r[8], input_key=r[9], system_name=r[10])
                if mode
                else None
            )
            inp = InputDef(
                input_key=key,
                type=type_,
                label=label,
                description=descr,
                required=is_y(required),
                reuse=reuse,
                input_group=r[11],
            )
            inputs[input_id] = inp
            sections[section_id].inputs.append(inp)
        # Attributes come back in the order INPUT_TYPE_ATTR_DEF defines for the type.
        cur.execute(
            "SELECT a.INPUT_ID, a.ATTR_KEY, a.ATTR_VALUE FROM R_SYS_INPUT_ATTR a"
            " JOIN R_SYS_INPUT i ON i.INPUT_ID = a.INPUT_ID"
            " LEFT JOIN R_INPUT_TYPE_ATTR_DEF d"
            "   ON d.INPUT_TYPE = i.INPUT_TYPE AND d.ATTR_KEY = a.ATTR_KEY"
            " WHERE a.SYS_VERSION_ID = :v"
            " ORDER BY a.INPUT_ID, NVL(d.SORT_ORDER, 99999), a.ATTR_KEY, a.ATTR_SEQ",
            v=version_id,
        )
        for input_id, key, value in cur.fetchall():
            attrs = inputs[input_id].attrs
            if attrs and attrs[-1].key == key:
                attrs[-1].values.append(value)
            else:
                attrs.append(AttrDef(key=key, values=[value]))
        cur.execute(
            "SELECT INPUT_ID, OPT_VALUE, OPT_LABEL FROM R_SYS_INPUT_OPTION"
            " WHERE SYS_VERSION_ID = :v ORDER BY INPUT_ID, SORT_ORDER",
            v=version_id,
        )
        for input_id, value, label in cur.fetchall():
            inputs[input_id].options.append(OptionDef(value=value, label=label))
    return Definition(sections=list(sections.values()))


def _delete_definition(cur: oracledb.Cursor, version_id: int) -> None:
    for table in _DEF_TABLES:
        cur.execute(f"DELETE FROM {table} WHERE SYS_VERSION_ID = :v", v=version_id)


def delete_orphans(conn: oracledb.Connection, system_id: int) -> None:
    """Remove logical Inputs/Sections that no version uses (their keys become free again)."""
    with conn.cursor() as cur:
        cur.execute(
            "DELETE FROM R_SYS_INPUT i WHERE i.SYSTEM_ID = :s AND NOT EXISTS"
            " (SELECT 1 FROM R_SYS_INPUT_VER v WHERE v.INPUT_ID = i.INPUT_ID)",
            s=system_id,
        )
        cur.execute(
            "DELETE FROM R_SYS_SECTION s WHERE s.SYSTEM_ID = :s"
            " AND NOT EXISTS (SELECT 1 FROM R_SYS_SECTION_VER v WHERE v.SECTION_ID = s.SECTION_ID)"
            " AND NOT EXISTS (SELECT 1 FROM R_SYS_INPUT i WHERE i.SECTION_ID = s.SECTION_ID)",
            s=system_id,
        )


def replace_definition(
    conn: oracledb.Connection,
    system_id: int,
    version_id: int,
    defn: Definition,
    subcat_ids: dict[str, int],
    user_id: str,
) -> None:
    """Store `defn` as the whole definition of `version_id` (Array order = SORT_ORDER)."""
    with conn.cursor() as cur:
        _delete_definition(cur, version_id)
    delete_orphans(conn, system_id)
    with conn.cursor() as cur:
        cur.execute(
            "SELECT SECTION_KEY, SECTION_ID FROM R_SYS_SECTION WHERE SYSTEM_ID = :s", s=system_id
        )
        section_ids = dict(cur.fetchall())
        cur.execute("SELECT INPUT_KEY, INPUT_ID FROM R_SYS_INPUT WHERE SYSTEM_ID = :s", s=system_id)
        input_ids = dict(cur.fetchall())

        for s_pos, s in enumerate(defn.sections, start=1):
            if s.section_key not in section_ids:
                new_id = cur.var(int)
                cur.execute(
                    "INSERT INTO R_SYS_SECTION (SYSTEM_ID, SECTION_KEY, SUBCAT_TYPE_ID, CREATED_BY,"
                    " UPDATED_BY) VALUES (:s, :k, :t, :u, :u) RETURNING SECTION_ID INTO :new_id",
                    s=system_id,
                    k=s.section_key,
                    t=subcat_ids[s.subcat_type] if s.subcat_type else None,
                    u=user_id,
                    new_id=new_id,
                )
                section_ids[s.section_key] = new_id.getvalue()[0]
            sid = section_ids[s.section_key]
            cur.execute(
                "INSERT INTO R_SYS_SECTION_VER (SYS_VERSION_ID, SECTION_ID, SECTION_NAME,"
                " MIN_ITEMS, SORT_ORDER, ITEM_LABEL, ITEM_DESC, ITEM_PLACEHOLDER, CREATED_BY,"
                " UPDATED_BY) VALUES (:v, :s, :n, :m, :o, :il, :id, :ip, :u, :u)",
                v=version_id,
                s=sid,
                n=s.name if s.subcat_type else COMMON_SECTION_NAME,
                m=s.min_items,
                o=s_pos,
                il=s.item_label,
                id=s.item_description,
                ip=s.item_placeholder,
                u=user_id,
            )
            for i_pos, inp in enumerate(s.inputs, start=1):
                if inp.input_key not in input_ids:
                    new_id = cur.var(int)
                    cur.execute(
                        "INSERT INTO R_SYS_INPUT (SYSTEM_ID, SECTION_ID, INPUT_KEY, INPUT_TYPE,"
                        " CREATED_BY, UPDATED_BY) VALUES (:sys, :sec, :k, :t, :u, :u)"
                        " RETURNING INPUT_ID INTO :new_id",
                        sys=system_id,
                        sec=sid,
                        k=inp.input_key,
                        t=inp.type,
                        u=user_id,
                        new_id=new_id,
                    )
                    input_ids[inp.input_key] = new_id.getvalue()[0]
                iid = input_ids[inp.input_key]
                reuse = inp.reuse
                cur.execute(
                    "INSERT INTO R_SYS_INPUT_VER (SYS_VERSION_ID, INPUT_ID, LABEL, DESCRIPTION,"
                    " REQUIRED_YN, SORT_ORDER, SRC_INPUT_ID, REUSE_MODE, INPUT_GROUP, CREATED_BY,"
                    " UPDATED_BY)"
                    " VALUES (:v, :i, :l, :d, :r, :o, (SELECT x.INPUT_ID FROM R_SYS_INPUT x"
                    "  JOIN R_SYS_SYSTEM y ON y.SYSTEM_ID = x.SYSTEM_ID"
                    "  WHERE y.SYSTEM_CODE = :sc AND x.INPUT_KEY = :sk), :m, :g, :u, :u)",
                    v=version_id,
                    i=iid,
                    l=inp.label,
                    d=inp.description,
                    r=yn(inp.required),
                    o=i_pos,
                    sc=reuse.system_code if reuse else None,
                    sk=reuse.input_key if reuse else None,
                    m=reuse.mode.value if reuse else None,
                    g=inp.input_group,
                    u=user_id,
                )
                cur.executemany(
                    "INSERT INTO R_SYS_INPUT_ATTR (SYS_VERSION_ID, INPUT_ID, ATTR_KEY, ATTR_SEQ,"
                    " ATTR_VALUE, CREATED_BY, UPDATED_BY) VALUES (:v, :i, :k, :q, :val, :u, :u)",
                    [
                        {
                            "v": version_id,
                            "i": iid,
                            "k": a.key,
                            "q": seq,
                            "val": value,
                            "u": user_id,
                        }
                        for a in inp.attrs
                        for seq, value in enumerate(a.values, start=1)
                    ],
                )
                cur.executemany(
                    "INSERT INTO R_SYS_INPUT_OPTION (SYS_VERSION_ID, INPUT_ID, OPT_VALUE,"
                    " OPT_LABEL, SORT_ORDER, CREATED_BY, UPDATED_BY)"
                    " VALUES (:v, :i, :val, :l, :o, :u, :u)",
                    [
                        {
                            "v": version_id,
                            "i": iid,
                            "val": o.value,
                            "l": o.label,
                            "o": pos,
                            "u": user_id,
                        }
                        for pos, o in enumerate(inp.options, start=1)
                    ],
                )


def fixed_logical(
    conn: oracledb.Connection, system_id: int
) -> tuple[dict[str, str | None], dict[str, tuple[str, str]]]:
    """Logical Sections/Inputs used by any non-Draft version: their subcat/type/section are
    fixed (ADR-0008)."""
    used_outside_draft = (
        "EXISTS (SELECT 1 FROM {t} x JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = x.SYS_VERSION_ID"
        " WHERE x.{c} = {a}.{c} AND v.STATE <> 'DRAFT')"
    )
    with conn.cursor() as cur:
        cur.execute(
            "SELECT s.SECTION_KEY, t.TYPE_CODE FROM R_SYS_SECTION s"
            " LEFT JOIN R_SUBCAT_TYPE t ON t.SUBCAT_TYPE_ID = s.SUBCAT_TYPE_ID"
            " WHERE s.SYSTEM_ID = :s AND "
            + used_outside_draft.format(t="R_SYS_SECTION_VER", c="SECTION_ID", a="s"),
            s=system_id,
        )
        sections = dict(cur.fetchall())
        cur.execute(
            "SELECT i.INPUT_KEY, i.INPUT_TYPE, s.SECTION_KEY FROM R_SYS_INPUT i"
            " JOIN R_SYS_SECTION s ON s.SECTION_ID = i.SECTION_ID"
            " WHERE i.SYSTEM_ID = :s AND "
            + used_outside_draft.format(t="R_SYS_INPUT_VER", c="INPUT_ID", a="i"),
            s=system_id,
        )
        inputs = {k: (t, sk) for k, t, sk in cur.fetchall()}
    return sections, inputs


def patch_display(
    conn: oracledb.Connection, version_ids: list[int], patch: DisplayPatch, user_id: str
) -> None:
    """Apply label/description/name/order edits to each version that has the item."""
    with conn.cursor() as cur:
        for v in version_ids:
            for s in patch.sections:
                guide = s.item_guide_set()  # sent attributes only: left out = kept
                cur.execute(
                    "UPDATE R_SYS_SECTION_VER sv SET SECTION_NAME = NVL(:n, SECTION_NAME),"
                    " SORT_ORDER = NVL(:o, SORT_ORDER),"
                    " ITEM_LABEL = CASE WHEN :set_il = 1 THEN :il ELSE ITEM_LABEL END,"
                    " ITEM_DESC = CASE WHEN :set_id = 1 THEN :id ELSE ITEM_DESC END,"
                    " ITEM_PLACEHOLDER = CASE WHEN :set_ip = 1 THEN :ip ELSE ITEM_PLACEHOLDER END,"
                    " UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP"
                    " WHERE sv.SYS_VERSION_ID = :v AND sv.SECTION_ID = (SELECT s.SECTION_ID"
                    "   FROM R_SYS_SECTION s JOIN R_SYS_VERSION x ON x.SYSTEM_ID = s.SYSTEM_ID"
                    "  WHERE x.SYS_VERSION_ID = :v AND s.SECTION_KEY = :k)",
                    n=s.name,
                    o=s.sort_order,
                    set_il=1 if "itemLabel" in guide else 0,
                    il=s.item_label,
                    set_id=1 if "itemDescription" in guide else 0,
                    id=s.item_description,
                    set_ip=1 if "itemPlaceholder" in guide else 0,
                    ip=s.item_placeholder,
                    u=user_id,
                    v=v,
                    k=s.section_key,
                )
            for i in patch.inputs:
                fields = i.model_dump(exclude_unset=True)
                cur.execute(
                    "UPDATE R_SYS_INPUT_VER iv SET LABEL = NVL(:l, LABEL),"
                    " DESCRIPTION = CASE WHEN :set_d = 1 THEN :d ELSE DESCRIPTION END,"
                    " SORT_ORDER = NVL(:o, SORT_ORDER), UPDATED_BY = :u, UPDATED_AT = SYSTIMESTAMP"
                    " WHERE iv.SYS_VERSION_ID = :v AND iv.INPUT_ID = (SELECT i.INPUT_ID"
                    "   FROM R_SYS_INPUT i JOIN R_SYS_VERSION x ON x.SYSTEM_ID = i.SYSTEM_ID"
                    "  WHERE x.SYS_VERSION_ID = :v AND i.INPUT_KEY = :k)",
                    l=i.label,
                    set_d=1 if "description" in fields else 0,
                    d=i.description,
                    o=i.sort_order,
                    u=user_id,
                    v=v,
                    k=i.input_key,
                )


# --- who uses what ---------------------------------------------------------------------------


@dataclass
class QueryUse:
    version_id: int
    system_id: int
    system_code: str
    version_no: int | None
    state: str
    input_key: str


def query_uses(conn: oracledb.Connection, query_id: int) -> list[QueryUse]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT DISTINCT v.SYS_VERSION_ID, s.SYSTEM_ID, s.SYSTEM_CODE, v.VERSION_NO, v.STATE,"
            " i.INPUT_KEY FROM R_SYS_INPUT_ATTR a"
            " JOIN R_SYS_VERSION v ON v.SYS_VERSION_ID = a.SYS_VERSION_ID"
            " JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = v.SYSTEM_ID"
            " JOIN R_SYS_INPUT i ON i.INPUT_ID = a.INPUT_ID"
            " WHERE a.ATTR_KEY IN ('option_query_id', 'default_query_id', 'action_query_id')"
            " AND a.ATTR_VALUE = TO_CHAR(:q)"
            " ORDER BY s.SYSTEM_CODE, v.SYS_VERSION_ID, i.INPUT_KEY",
            q=query_id,
        )
        return [QueryUse(*r) for r in cur.fetchall()]


def subcat_in_use(conn: oracledb.Connection, subcat_type_id: int) -> bool:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT COUNT(*) FROM R_SYS_SECTION WHERE SUBCAT_TYPE_ID = :t", t=subcat_type_id
        )
        return cur.fetchone()[0] > 0
