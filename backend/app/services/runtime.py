"""Running an Input's ADMIN Query or Checkbox Action (spec.md → ADMIN Query 바인드 변수).

Shared by the runtime APIs (screen values, before saving) and the value save (saved values).
The caller says where :in_* values come from with a Lookup; queries always go through the query
executor (ADR-0005).
"""

from collections.abc import Callable
from typing import TYPE_CHECKING

from app.actions import registry
from app.actions.registry import ActionContext
from app.actions.templates import render, template_keys
from app.api.errors import ApiError
from app.engine import query_executor
from app.engine.draft_validator import PARAM_PREFIX, QUERY_ATTRS
from app.engine.query_executor import QueryPurpose, QueryRejected, QueryResult
from app.models.systems import InputDef, SectionDef

if TYPE_CHECKING:
    from app.services.registrations import Ctx

# (input key, item name or None for a common value) -> the cell's values
Lookup = Callable[[str, str | None], list[str]]

OPTION_ATTRS = ("option_query_id",)
DEFAULT_ATTRS = ("default_query_id",)
ACTION_ATTRS = ("action_query_id",)


def _attr(inp: InputDef, key: str) -> list[str]:
    return next((a.values for a in inp.attrs if a.key == key), [])


def is_plugin(inp: InputDef) -> bool:
    return _attr(inp, "action_type")[:1] == ["PLUGIN"]


def depends_on(
    inp: InputDef,
    queries: dict[int, tuple[QueryPurpose, str]],
    attrs: tuple[str, ...] = tuple(QUERY_ATTRS),
) -> list[str]:
    """Input Keys the Input's queries (only `attrs`) bind as :in_<key>, plus a plugin's
    {{in.<key>}} templates when the Action is asked for."""
    out: list[str] = []
    for attr in attrs:
        qid = _attr(inp, attr)
        if not qid or int(qid[0]) not in queries:
            continue
        try:
            binds = query_executor.validate(queries[int(qid[0])][1], QUERY_ATTRS[attr])
        except QueryRejected:
            continue
        out += [b[3:] for b in binds if b.startswith("in_") and b[3:] not in out]
    if "action_query_id" in attrs and is_plugin(inp):
        for a in inp.attrs:
            if a.key.startswith(PARAM_PREFIX):
                out += [k for v in a.values for k in template_keys(v) if k not in out]
    return out


class InputsEmpty(ApiError):
    """A referenced Input is empty; the screen keeps the button or Checkbox disabled."""

    def __init__(self, cells: list[tuple[str, str | None]]):
        super().__init__(
            400,
            "VALIDATION_FAILED",
            "A field this depends on is empty",
            [{"inputKey": k, "item": i, "reason": "INPUT_EMPTY"} for k, i in cells],
        )


def binds(
    ctx: "Ctx",
    inp: InputDef,
    item: str | None,
    lookup: Lookup,
    user_id: str,
    attrs: tuple[str, ...] = tuple(QUERY_ATTRS),
) -> tuple[dict, list[tuple[str, str | None]]]:
    """Bind values for the Input's queries, and the referenced cells that are still empty.
    A key in the Input's own Item Section means the same Item; anything else the common value."""
    out = {
        "project_code": ctx.project.code,
        "revision": ctx.revision.name if ctx.revision else None,
        "item_name": item,
        "user_id": user_id,
    }
    _, own_section = ctx.inputs[inp.input_key]
    empty: list[tuple[str, str | None]] = []
    for key in depends_on(inp, ctx.queries, attrs):
        target = ctx.inputs.get(key)
        cell = (key, item if target and target[1].section_key == own_section.section_key else None)
        value = lookup(*cell)
        if value:
            out[f"in_{key}"] = value[0]
        else:
            empty.append(cell)
    return out, empty


def _query(ctx: "Ctx", inp: InputDef, attr: str) -> str:
    return ctx.queries[int(_attr(inp, attr)[0])][1]


def options(conn, ctx: "Ctx", inp: InputDef, item: str | None, lookup: Lookup, user_id: str):
    """Rows of the Input's option query as (value, label). Raises InputsEmpty or QueryRejected."""
    b, empty = binds(ctx, inp, item, lookup, user_id, OPTION_ATTRS)
    if empty:
        raise InputsEmpty(empty)
    result = query_executor.execute(
        conn, _query(ctx, inp, "option_query_id"), QueryPurpose.OPTION, b
    )
    return _pairs(result), result.truncated


def _pairs(result: QueryResult) -> list[tuple[str, str]]:
    """(VALUE, LABEL) rows; LABEL falls back to VALUE (SUBCAT_LIST may omit it)."""
    v = result.columns.index("VALUE")
    lab = result.columns.index("LABEL") if "LABEL" in result.columns else None
    out = []
    for row in result.rows:
        if row[v] is None:
            continue
        value = str(row[v])
        label = row[lab] if lab is not None and row[lab] is not None else value
        out.append((value, str(label)))
    return out


def action(
    conn, ctx: "Ctx", inp: InputDef, item: str | None, lookup: Lookup, user_id: str
) -> tuple[str, str]:
    """(OK | FAIL | ERROR, message) of the Checkbox's Action; a Checkbox without one is OK.
    Raises InputsEmpty when a referenced Input is empty."""
    kind = _attr(inp, "action_type")[:1]
    if not kind:
        return "OK", ""
    b, empty = binds(ctx, inp, item, lookup, user_id, ACTION_ATTRS)
    if empty:
        raise InputsEmpty(empty)
    if kind == ["SQL"]:
        return _sql_action(conn, _query(ctx, inp, "action_query_id"), b)
    return _plugin_action(inp, b, item, user_id)


def _sql_action(conn, sql: str, b: dict) -> tuple[str, str]:
    try:
        result = query_executor.execute(conn, sql, QueryPurpose.ACTION, b)
    except QueryRejected as e:
        detail = ", ".join(f"{f['reason']} {f['detail'] or ''}".strip() for f in e.fields)
        return "ERROR", f"Check query failed: {detail}"
    if not result.rows:
        return "FAIL", "The check returned no result"
    row = result.rows[0]
    status = str(row[result.columns.index("STATUS")] or "").upper()
    message = row[result.columns.index("MESSAGE")]
    if status not in ("OK", "FAIL"):
        return "ERROR", f"Check query STATUS must be OK or FAIL: {status}"
    return status, "" if message is None else str(message)


def _plugin_action(inp: InputDef, b: dict, item: str | None, user_id: str) -> tuple[str, str]:
    key = (_attr(inp, "action_key") or [""])[0]
    plugin = registry.get(key)
    if plugin is None:
        return "ERROR", f"Unknown plugin: {key}"
    values = {k[3:]: v for k, v in b.items() if k.startswith("in_")}
    params = {
        a.key[len(PARAM_PREFIX) :]: render(a.values[0], values)
        for a in inp.attrs
        if a.key.startswith(PARAM_PREFIX) and a.values
    }
    ctx = ActionContext(
        project_code=b["project_code"], revision=b["revision"], item_name=item, user_id=user_id
    )
    try:
        status, message = plugin.run(params, ctx)
    except Exception as e:  # a plugin failing is an execution error, not a server error
        return "ERROR", f"Plugin failed: {e}"
    return (status, message) if status in ("OK", "FAIL") else ("ERROR", f"Invalid result: {status}")


def candidates(conn, ctx: "Ctx", section: SectionDef, lookup: Lookup, user_id: str):
    """Item candidates of a listed Sub Category Section as (value, label). Raises QueryRejected."""
    query_id = ctx.list_queries.get(section.subcat_type or "")
    if query_id is None:
        raise ApiError(404, "NOT_FOUND", "This Sub Category Section has no list")
    b = {
        "project_code": ctx.project.code,
        "revision": ctx.revision.name if ctx.revision else None,
        "user_id": user_id,
    }
    for key, (_, s) in ctx.inputs.items():
        if s.subcat_type is None and (value := lookup(key, None)):
            b[f"in_{key}"] = value[0]
    sql = ctx.queries[query_id][1]
    result = query_executor.execute(conn, sql, QueryPurpose.SUBCAT_LIST, b)
    return _pairs(result), result.truncated
