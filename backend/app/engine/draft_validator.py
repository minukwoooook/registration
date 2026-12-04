"""Draft checks for System definitions (docs/api.md → PUT /admin/systems/{id}/draft).

Three tiers, checked in order; the first tier with violations is reported in full:
  400 VALIDATION_FAILED  format (keys, attributes and their values, option/query pairing)
  409 RULE_VIOLATION     structure (Section count, P System sub categories, fixed logical values)
  422 QUERY_REJECTED     query context (:revision in a P System, :in_* targets, :item_name)
Pure logic: everything it needs from the DB comes in a DraftContext.
"""

import re
from dataclasses import dataclass, field

from app.actions.templates import template_keys
from app.api.errors import ApiError
from app.engine import query_executor
from app.engine.link_rules import Port, compatible
from app.engine.query_executor import QueryPurpose, QueryRejected
from app.models.systems import (
    COMMON_SECTION_NAME,
    Definition,
    InputDef,
    InputType,
    ReuseMode,
    Scope,
    SectionDef,
)

KEY_FORMAT = re.compile(r"^[a-z][a-z0-9_]{0,29}$")

# Plugin Checkbox params: action_param.<name>, for the names the chosen plugin declares.
PARAM_PREFIX = "action_param."
# Option API params: option_api_param.<name>, for the names the chosen option API declares.
API_PARAM_PREFIX = "option_api_param."
# The option API whose Input a JIRA param may refer to (spec.md → 옵션 API → 인자 종류).
JIRA_LIST_API = "jira_instances"
_WHOLE_TEMPLATE = re.compile(r"^\{\{\s*in\.([a-z][a-z0-9_]*)\s*\}\}$")

# Attribute key -> purpose its ADMIN Query must have.
QUERY_ATTRS = {
    "option_query_id": QueryPurpose.OPTION,
    "default_query_id": QueryPurpose.DEFAULT,
    "action_query_id": QueryPurpose.ACTION,
}


@dataclass(frozen=True)
class AttrSpec:
    value_kind: str  # TEXT / NUMBER / YN / CODE / QUERY_REF / INPUT_REF
    required: bool
    multi: bool


_PARAM_SPEC = AttrSpec("TEXT", False, False)


@dataclass(frozen=True)
class SourceInput:
    """An Input in the latest published version of a predecessor (a link source)."""

    type: str
    multi: bool
    subcat_type: str | None  # None = common Section
    required: bool = False


@dataclass(frozen=True)
class SyncRef:
    """What one saved Sync Query statement refers to (spec.md → Sync Query → 문제 상태)."""

    seq: int
    binds: tuple[str, ...]
    section_key: str | None  # its Item Section; None for once per Registration or a gone row
    per_item: bool


@dataclass(frozen=True)
class Dependent:
    """A Link/Prefill Input in another System's latest published version that reads one of
    this System's Inputs (spec.md → 선후행 관계: 연결을 깨는 다중 선택 여부 변경)."""

    source_key: str  # this System's Input
    system_code: str
    input_key: str
    type: str
    multi: bool


@dataclass(frozen=True)
class DraftContext:
    scope: Scope
    subcat_need_revision: dict[str, bool]  # SUBCAT_TYPE.TYPE_CODE -> NEED_REVISION_YN
    attr_specs: dict[str, dict[str, AttrSpec]]  # INPUT_TYPE -> ATTR_KEY -> spec
    codes: dict[str, set[str]]  # CODE_GROUP -> codes (CODE attributes use the upper-cased key)
    queries: dict[int, tuple[QueryPurpose, str]]  # QUERY_ID -> (purpose, SQL)
    fixed_sections: dict[str, str | None]  # published SECTION_KEY -> subcat type code
    fixed_inputs: dict[str, tuple[str, str]]  # published INPUT_KEY -> (type, SECTION_KEY)
    listed_subcats: frozenset[str] = frozenset()  # types with a list query: one Section each
    plugins: dict[str, dict[str, bool]] = field(default_factory=dict)  # key -> param -> required
    # option API key -> param -> (required, kind TEXT/JIRA)
    option_apis: dict[str, dict[str, tuple[bool, str]]] = field(default_factory=dict)
    jira_keys: frozenset[str] = frozenset()  # configured Jira connection keys
    predecessor_codes: frozenset[str] = frozenset()  # SYSTEM_CODE of the listed predecessors
    pr_predecessor_codes: frozenset[str] = frozenset()  # those of them with Scope PR
    sources: dict[tuple[str, str], SourceInput] = field(default_factory=dict)  # (code, key)
    sync_refs: tuple[SyncRef, ...] = ()  # the System's Sync Query statements
    dependents: tuple[Dependent, ...] = ()  # other Systems' published links to this System


Field = dict[str, str | None]


def _f(section: str | None, inp: str | None, reason: str, detail: str | None = None) -> Field:
    return {"sectionKey": section, "inputKey": inp, "reason": reason, "detail": detail}


def _attrs(inp: InputDef) -> dict[str, list[str]]:
    return {a.key: a.values for a in inp.attrs}


def _first(attrs: dict[str, list[str]], key: str) -> str | None:
    values = attrs.get(key)
    return values[0] if values else None


def _query_id(value: str | None) -> int | None:
    return int(value) if value is not None and value.isdigit() else None


# --- 400 -------------------------------------------------------------------------------------


def _check_attr_values(sk: str, inp: InputDef, ctx: DraftContext) -> list[Field]:
    out: list[Field] = []
    specs = ctx.attr_specs.get(inp.type, {})
    params = _plugin_params(inp, ctx)
    api_params = _api_params(inp, ctx)
    from_api = _first(_attrs(inp), "option_source") == "API"
    seen: set[str] = set()
    for a in inp.attrs:
        spec = specs.get(a.key)
        if a.key.startswith(PARAM_PREFIX) and params is not None:
            spec = _PARAM_SPEC if a.key[len(PARAM_PREFIX) :] in params else None
        if a.key.startswith(API_PARAM_PREFIX) and api_params is not None:
            spec = _PARAM_SPEC if a.key[len(API_PARAM_PREFIX) :] in api_params else None
        if (a.key == "option_api_key" and not from_api) or (
            a.key == "option_query_id" and from_api
        ):
            spec = None  # only the chosen option source's attributes
        if spec is None:
            out.append(_f(sk, inp.input_key, "UNKNOWN_ATTR", a.key))
            continue
        if a.key in seen:
            out.append(_f(sk, inp.input_key, "DUPLICATE_ATTR", a.key))
            continue
        seen.add(a.key)
        if not a.values:
            out.append(_f(sk, inp.input_key, "EMPTY_ATTR", a.key))
            continue
        if len(a.values) > 1 and (
            not spec.multi or (a.key == "default_value" and not inp.takes_many)
        ):  # several fixed defaults only for a multi-select Input
            out.append(_f(sk, inp.input_key, "MULTI_NOT_ALLOWED", a.key))
        for v in a.values:
            reason = _bad_value(a.key, v, spec, ctx)
            if not reason and a.key.startswith(API_PARAM_PREFIX) and api_params is not None:
                kind = api_params[a.key[len(API_PARAM_PREFIX) :]][1]
                if kind == "JIRA" and v not in ctx.jira_keys and not _WHOLE_TEMPLATE.match(v):
                    reason = "BAD_VALUE"  # a configured key, or one Jira list Input
            if reason:
                out.append(_f(sk, inp.input_key, reason, a.key))
                break
    for key, spec in specs.items():
        if spec.required and key not in seen:
            out.append(_f(sk, inp.input_key, "MISSING_ATTR", key))
    return out


def _plugin_params(inp: InputDef, ctx: DraftContext) -> dict[str, bool] | None:
    """The params of the plugin a plugin Checkbox uses (None: not one, or an unknown plugin)."""
    attrs = _attrs(inp)
    if inp.type != InputType.CHECKBOX or _first(attrs, "action_type") != "PLUGIN":
        return None
    return ctx.plugins.get(_first(attrs, "action_key") or "")


def _api_params(inp: InputDef, ctx: DraftContext) -> dict[str, tuple[bool, str]] | None:
    """The params of the option API an API-source Input uses (None: not one, or unknown)."""
    attrs = _attrs(inp)
    if inp.type not in (InputType.DROPDOWN, InputType.BUTTON):
        return None
    if _first(attrs, "option_source") != "API":
        return None
    return ctx.option_apis.get(_first(attrs, "option_api_key") or "")


def option_api_call_violations(
    api_key: str, params: dict[str, str], ctx: DraftContext
) -> list[Field]:
    """The Draft checks of an option API and its params, for params already rendered (the S8
    preview test): unknown API, undeclared or missing param, unknown Jira connection."""
    declared = ctx.option_apis.get(api_key)
    if declared is None:
        return [_f(None, None, "BAD_VALUE", "option_api_key")]
    out = [
        _f(None, None, "UNKNOWN_ATTR", API_PARAM_PREFIX + n) for n in params if n not in declared
    ]
    for name, (required, kind) in declared.items():
        value = params.get(name, "")
        if required and not value:
            out.append(_f(None, None, "MISSING_ATTR", API_PARAM_PREFIX + name))
        elif kind == "JIRA" and value and value not in ctx.jira_keys:
            out.append(_f(None, None, "BAD_VALUE", API_PARAM_PREFIX + name))
    return out


def _bad_value(key: str, value: str, spec: AttrSpec, ctx: DraftContext) -> str | None:
    kind = spec.value_kind
    if key == "action_key" and value not in ctx.plugins:
        return "BAD_VALUE"
    if key == "option_api_key" and value not in ctx.option_apis:
        return "BAD_VALUE"
    if kind == "YN" and value not in ("Y", "N"):
        return "BAD_VALUE"
    if kind == "NUMBER" and not re.fullmatch(r"-?\d+", value):
        return "BAD_VALUE"
    if kind == "CODE" and value not in ctx.codes.get(key.upper(), set()):
        return "BAD_VALUE"
    if kind == "QUERY_REF":
        q = ctx.queries.get(_query_id(value) or -1)
        if q is None:
            return "UNKNOWN_QUERY"
        if key in QUERY_ATTRS and q[0] != QUERY_ATTRS[key]:
            return "WRONG_PURPOSE"
    if key == "regex":
        try:
            re.compile(value)
        except re.error:
            return "BAD_REGEX"
    return None


def _check_pairing(sk: str, inp: InputDef) -> list[Field]:
    out: list[Field] = []
    attrs = _attrs(inp)
    key = inp.input_key

    def need(attr: str) -> None:
        if not attrs.get(attr):
            out.append(_f(sk, key, "MISSING_ATTR", attr))

    has_options = inp.type in (InputType.DROPDOWN, InputType.BUTTON)
    option_source = _first(attrs, "option_source")
    if inp.options and (not has_options or option_source != "STATIC"):
        out.append(_f(sk, key, "OPTIONS_NOT_ALLOWED"))
    if option_source == "QUERY":
        need("option_query_id")
    if option_source == "API":
        need("option_api_key")
    if option_source == "STATIC" and not inp.options:
        out.append(_f(sk, key, "MISSING_OPTIONS"))
    values = [o.value for o in inp.options]
    if len(values) != len(set(values)):
        out.append(_f(sk, key, "DUPLICATE_OPTION"))

    default_source = _first(attrs, "default_source")
    if default_source == "STATIC":
        need("default_value")
    elif default_source == "QUERY":
        need("default_query_id")
    elif ("default_value" in attrs or "default_query_id" in attrs) and default_source != "NONE":
        out.append(_f(sk, key, "MISSING_ATTR", "default_source"))
    # The default source follows the option source (spec.md → 값의 출처와 기본값).
    if (
        has_options
        and default_source in ("STATIC", "QUERY")
        and option_source in ("STATIC", "QUERY", "API")
    ):
        if default_source != option_source:  # an option API takes no default at all
            out.append(_f(sk, key, "DEFAULT_SOURCE_MISMATCH", default_source))

    action_type = _first(attrs, "action_type")
    if action_type == "SQL":
        need("action_query_id")
    elif action_type == "PLUGIN":
        need("action_key")
    return out


def _check_params(sk: str, inp: InputDef, ctx: DraftContext) -> list[Field]:
    params = _plugin_params(inp, ctx) or {}
    api_params = _api_params(inp, ctx) or {}
    attrs = _attrs(inp)
    return [
        _f(sk, inp.input_key, "MISSING_ATTR", PARAM_PREFIX + name)
        for name, required in params.items()
        if required and not attrs.get(PARAM_PREFIX + name)
    ] + [
        _f(sk, inp.input_key, "MISSING_ATTR", API_PARAM_PREFIX + name)
        for name, (required, _) in api_params.items()
        if required and not attrs.get(API_PARAM_PREFIX + name)
    ]


def format_violations(defn: Definition, ctx: DraftContext) -> list[Field]:
    out: list[Field] = []
    section_keys: set[str] = set()
    input_keys: set[str] = set()
    for s in defn.sections:
        sk = s.section_key
        if not KEY_FORMAT.match(sk):
            out.append(_f(sk, None, "KEY_FORMAT"))
        if sk in section_keys:
            out.append(_f(sk, None, "DUPLICATE_KEY"))
        section_keys.add(sk)
        if s.subcat_type is not None and s.subcat_type not in ctx.subcat_need_revision:
            out.append(_f(sk, None, "UNKNOWN_SUBCAT", s.subcat_type))
        for inp in s.inputs:
            if not KEY_FORMAT.match(inp.input_key):
                out.append(_f(sk, inp.input_key, "KEY_FORMAT"))
            if inp.input_key in input_keys:
                out.append(_f(sk, inp.input_key, "DUPLICATE_KEY"))
            input_keys.add(inp.input_key)
            attr_errors = _check_attr_values(sk, inp, ctx)
            out += attr_errors or (_check_pairing(sk, inp) + _check_params(sk, inp, ctx))
            if not label_fits(inp.label):
                out.append(_f(sk, inp.input_key, "LABEL_TOO_LONG"))
            g = inp.input_group
            if g is not None and not _group_name_ok(g):
                out.append(_f(sk, inp.input_key, "INPUT_GROUP_FORMAT", g))
        user_defined = s.subcat_type is not None and s.subcat_type not in ctx.listed_subcats
        out += item_guide_violations(sk, item_guide_of(s), user_defined)
    return out + zone_name_violations(defn)


# Item guidance attribute (API name) -> UTF-8 byte limit (spec.md → Section 정의, P9zq).
ITEM_GUIDE_BYTES = {"itemLabel": 100, "itemDescription": 1000, "itemPlaceholder": 200}


def item_guide_of(s: SectionDef) -> dict[str, str | None]:
    return {
        "itemLabel": s.item_label,
        "itemDescription": s.item_description,
        "itemPlaceholder": s.item_placeholder,
    }


def item_guide_violations(sk: str, guide: dict[str, str | None], user_defined: bool) -> list[Field]:
    """Only a User Defined Section takes Item guidance, each within its byte limit."""
    out: list[Field] = []
    for attr, value in guide.items():
        if value is None:
            continue
        if not user_defined:
            out.append(_f(sk, None, "ITEM_GUIDE_NOT_ALLOWED", attr))
        elif len(value.encode()) > ITEM_GUIDE_BYTES[attr]:
            out.append(_f(sk, None, "ITEM_GUIDE_TOO_LONG", attr))
    return out


LABEL_BYTES = 200  # SYS_INPUT_VER.LABEL VARCHAR2(200), byte semantics


def label_fits(label: str) -> bool:
    return len(label.encode()) <= LABEL_BYTES


def _group_name_ok(name: str) -> bool:
    return name != "" and name == name.strip() and len(name.encode()) <= 100


def zone_name_violations(defn: Definition) -> list[Field]:
    """Zone names clash regardless of case: Common, the Input Groups and the Item Sections
    (spec.md → Input Group). Two Item Sections may share a name."""
    common = COMMON_SECTION_NAME.lower()
    items = [s for s in defn.sections if s.subcat_type is not None]
    out = [
        _f(s.section_key, None, "DUPLICATE_GROUP_NAME", s.name)
        for s in items
        if s.name.lower() == common
    ]
    taken = {common} | {s.name.lower() for s in items}
    groups: set[str] = set()
    for s in defn.sections:
        if s.subcat_type is not None:
            continue
        for inp in s.inputs:
            g = inp.input_group
            if g is None or g in groups or not _group_name_ok(g):
                continue
            groups.add(g)
            if g.lower() in taken:
                out.append(_f(s.section_key, inp.input_key, "DUPLICATE_GROUP_NAME", g))
            taken.add(g.lower())
    return out


# --- 409 -------------------------------------------------------------------------------------


def structure_violations(defn: Definition, ctx: DraftContext) -> list[Field]:
    out: list[Field] = []
    if sum(s.subcat_type is None for s in defn.sections) != 1:
        out.append(_f(None, None, "SECTION_COUNT"))
    out += _jira_ref_violations(defn, ctx)
    listed_seen: set[str] = set()
    for s in defn.sections:
        sk = s.section_key
        if s.subcat_type in ctx.listed_subcats:
            if s.subcat_type in listed_seen:
                out.append(_f(sk, None, "SECTION_COUNT", s.subcat_type))
            listed_seen.add(s.subcat_type)
        if (
            ctx.scope == Scope.P
            and s.subcat_type is not None
            and ctx.subcat_need_revision.get(s.subcat_type)
        ):
            out.append(_f(sk, None, "SUBCAT_NOT_ALLOWED", s.subcat_type))
        if sk in ctx.fixed_sections and ctx.fixed_sections[sk] != s.subcat_type:
            out.append(_f(sk, None, "SUBCAT_CHANGED"))
        for inp in s.inputs:
            fixed = ctx.fixed_inputs.get(inp.input_key)
            if fixed and fixed[0] != inp.type:
                out.append(_f(sk, inp.input_key, "TYPE_CHANGED"))
            if fixed and fixed[1] != sk:
                out.append(_f(sk, inp.input_key, "SECTION_CHANGED"))
            attrs = _attrs(inp)
            has_default = _first(attrs, "default_source") in ("STATIC", "QUERY")
            is_link = inp.reuse is not None and inp.reuse.mode == ReuseMode.LINK
            if has_default and (
                is_link or (inp.type == InputType.CHECKBOX and attrs.get("action_type"))
            ):
                out.append(_f(sk, inp.input_key, "DEFAULT_NOT_ALLOWED"))
            reason = _link_violation(inp, s.subcat_type, ctx)
            if reason:
                detail = f"{inp.reuse.system_code}.{inp.reuse.input_key}"
                out.append(_f(sk, inp.input_key, reason, detail))
            if s.subcat_type is not None and inp.input_group is not None:
                out.append(_f(sk, inp.input_key, "INPUT_GROUP_NOT_COMMON"))
            for dep in ctx.dependents:
                if dep.source_key == inp.input_key and not compatible(
                    Port(inp.type, inp.takes_many), Port(dep.type, dep.multi)
                ):
                    detail = f"{dep.system_code}.{dep.input_key}"
                    out.append(_f(sk, inp.input_key, "LINK_TARGET_MISMATCH", detail))
    return out + input_group_order_violations(defn)


def _jira_ref_violations(defn: Definition, ctx: DraftContext) -> list[Field]:
    """A JIRA param may refer only to a "Jira list" Input (spec.md → 옵션 API → 인자 종류).
    A reference to no Input at all is a bind error (422)."""
    inputs = {i.input_key: i for s in defn.sections for i in s.inputs}
    out: list[Field] = []
    for s in defn.sections:
        for inp in s.inputs:
            for name, (_, kind) in (_api_params(inp, ctx) or {}).items():
                m = _WHOLE_TEMPLATE.match(_first(_attrs(inp), API_PARAM_PREFIX + name) or "")
                target = inputs.get(m.group(1)) if kind == "JIRA" and m else None
                if target is None:
                    continue
                t = _attrs(target)
                if (
                    _first(t, "option_source") != "API"
                    or _first(t, "option_api_key") != JIRA_LIST_API
                ):
                    out.append(
                        _f(s.section_key, inp.input_key, "JIRA_REF_NOT_LIST", f"in_{m.group(1)}")
                    )
    return out


def input_group_order_violations(defn: Definition) -> list[Field]:
    """The common Section lists its ungrouped Inputs first, then one block per Input Group
    (spec.md → Input Group). Also run after a display edit reorders a version."""
    out: list[Field] = []
    for s in defn.sections:
        if s.subcat_type is not None:
            continue
        prev: str | None = None
        closed: set[str] = set()
        for inp in s.inputs:
            g = inp.input_group
            if g != prev:
                if prev is not None:
                    closed.add(prev)
                    if g is None:  # an ungrouped Input after an Input Group
                        out.append(_f(s.section_key, inp.input_key, "INPUT_GROUP_ORDER", prev))
                if g in closed:
                    out.append(_f(s.section_key, inp.input_key, "INPUT_GROUP_ORDER", g))
            prev = g
    return out


def _link_violation(inp: InputDef, subcat_type: str | None, ctx: DraftContext) -> str | None:
    """Why the Input's link may not be made (spec.md → 선행 Input 연결), or None."""
    r = inp.reuse
    if r is None:
        return None
    if r.system_code not in ctx.predecessor_codes:
        return "PRED_NOT_LISTED"
    if ctx.scope == Scope.P and r.system_code in ctx.pr_predecessor_codes:
        return "LINK_PR_TO_P"  # guidance only (spec.md → PR 선행 → P 후행)
    src = ctx.sources.get((r.system_code, r.input_key))
    if src is None:
        return "SOURCE_NOT_FOUND"
    if InputType.CHECKBOX in (inp.type, src.type):
        return "LINK_CHECKBOX"
    if src.subcat_type is not None:
        if subcat_type is None:
            return "LINK_ITEM_TO_COMMON"
        if src.subcat_type != subcat_type:
            return "LINK_SUBCAT_MISMATCH"
    if not compatible(Port(src.type, src.multi), Port(inp.type, inp.takes_many)):
        return "LINK_TYPE_MISMATCH"
    return None


# --- 422 -------------------------------------------------------------------------------------


def query_violations(defn: Definition, ctx: DraftContext) -> list[Field]:
    """Checks that need the System around a query: which binds make sense where."""
    out: list[Field] = []
    where, multi = _input_places(defn)
    for s in defn.sections:
        sk, is_common = s.section_key, s.subcat_type is None
        for inp in s.inputs:
            for attr, values in _attrs(inp).items():
                if attr.startswith((PARAM_PREFIX, API_PARAM_PREFIX)):
                    for key in template_keys(values[0] if values else ""):
                        if _bind_not_allowed(f"in_{key}", sk, is_common, where, multi, ctx.scope):
                            out.append(_f(sk, inp.input_key, "BIND_NOT_ALLOWED", f"in_{key}"))
                    continue
                if attr not in QUERY_ATTRS:
                    continue
                purpose, sql = ctx.queries[int(values[0])]
                try:
                    binds = query_executor.validate(sql, purpose)
                except QueryRejected as e:
                    out += [_f(sk, inp.input_key, f["reason"], f["detail"]) for f in e.fields]
                    continue
                for b in binds:
                    if _bind_not_allowed(b, sk, is_common, where, multi, ctx.scope):
                        out.append(_f(sk, inp.input_key, "BIND_NOT_ALLOWED", b))
    return out


# Spots in the S8 example Input queries the ADMIN must replace (spec.md → 저장과 동시 편집).
TEMPLATE_PLACEHOLDERS = (
    "<CODE_COLUMN>",
    "<NAME_COLUMN>",
    "<VALUE_COLUMN>",
    "<CONDITION>",
    "<MESSAGE_COLUMN>",
    "<YOUR_TABLE>",
)


def placeholder_violations(defn: Definition, ctx: DraftContext) -> list[Field]:
    """Example placeholders left in Input queries: a Draft keeps them, publishing does not."""
    out: list[Field] = []
    for s in defn.sections:
        for inp in s.inputs:
            for attr, values in _attrs(inp).items():
                if attr in QUERY_ATTRS:
                    sql = ctx.queries[int(values[0])][1].upper()
                    out += [
                        _f(s.section_key, inp.input_key, "TEMPLATE_PLACEHOLDER", p)
                        for p in TEMPLATE_PLACEHOLDERS
                        if p in sql
                    ]
    return out


def _input_places(defn: Definition) -> tuple[dict[str, tuple[str, bool]], set[str]]:
    """Input key -> (section key, is common section), and the multi-value Input keys."""
    where: dict[str, tuple[str, bool]] = {}
    multi: set[str] = set()
    for s in defn.sections:
        for inp in s.inputs:
            where[inp.input_key] = (s.section_key, s.subcat_type is None)
            if inp.takes_many:
                multi.add(inp.input_key)
    return where, multi


def health_bind_violations(binds: list[str], defn: Definition | None, scope: Scope) -> list[str]:
    """Binds a Health Check query may not use. It runs per Registration, so it binds like a
    common Section Input of `defn` (the latest definition; None knows no Input)."""
    where, multi = _input_places(defn) if defn else ({}, set())
    return [b for b in binds if _bind_not_allowed(b, "", True, where, multi, scope)]


def sync_bind_violations(
    binds: list[str], section_key: str | None, defn: Definition, scope: Scope
) -> list[tuple[str, str]]:
    """(reason, bind) for the binds a Sync Query statement may not use. `section_key` is the
    Item Section it runs for, None for once per Registration; `defn` is the latest definition.
    Unlike other queries, multi-select Inputs may be bound (spec.md → Sync Query → 바인드)."""
    where, _ = _input_places(defn)
    out: list[tuple[str, str]] = []
    for b in binds:
        if b == "revision" and scope == Scope.P:
            out.append(("BIND_NOT_ALLOWED", b))
        elif b == "item_name" and section_key is None:
            out.append(("SYNC_UNIT_MISMATCH", b))
        elif b.startswith("in_"):
            if b[3:] not in where:
                out.append(("BIND_NOT_ALLOWED", b))
                continue
            target_section, target_common = where[b[3:]]
            if not target_common and target_section != section_key:
                out.append(("SYNC_UNIT_MISMATCH", b))
    return out


def _bind_not_allowed(
    bind: str,
    section_key: str,
    is_common: bool,
    where: dict[str, tuple[str, bool]],
    multi: set[str],
    scope: Scope,
) -> bool:
    if bind == "revision":
        return scope == Scope.P
    if bind == "item_name":
        return is_common
    if not bind.startswith("in_"):
        return False
    target = bind[3:]
    if target not in where or target in multi:
        return True
    target_section, target_common = where[target]
    return not target_common and (is_common or target_section != section_key)


# --- entry points ----------------------------------------------------------------------------


def check_draft(defn: Definition, ctx: DraftContext) -> None:
    """Raise the first tier that has violations (400 → 409 → 422)."""
    if fields := format_violations(defn, ctx):
        raise ApiError(400, "VALIDATION_FAILED", "입력 정의를 확인하세요", fields)
    fields = structure_violations(defn, ctx)
    if fields:
        raise ApiError(409, "RULE_VIOLATION", "입력 정의 규칙을 어겼습니다", fields)
    if fields := query_violations(defn, ctx):
        raise ApiError(422, "QUERY_REJECTED", "쿼리 규약을 위반했습니다", fields)


def draft_warnings(defn: Definition, ctx: DraftContext) -> list[Field]:
    """Notices that never block saving or publishing. LINK_SOURCE_OPTIONAL: a required Link
    reads an Input its predecessor does not require, so this Registration may stay INCOMPLETE
    while the predecessor is IN_PROGRESS."""
    out: list[Field] = []
    for s in defn.sections:
        for inp in s.inputs:
            r = inp.reuse
            if not inp.required or r is None or r.mode != ReuseMode.LINK:
                continue
            src = ctx.sources.get((r.system_code, r.input_key))
            if src is not None and not src.required:
                detail = f"{r.system_code}.{r.input_key}"
                out.append(_f(s.section_key, inp.input_key, "LINK_SOURCE_OPTIONAL", detail))
    for seq, input_key, section_key in sync_ref_missing(ctx.sync_refs, defn):
        out.append(_f(section_key, input_key, "SYNC_REF_MISSING", str(seq)))
    return out


def sync_ref_missing(
    refs: tuple[SyncRef, ...], defn: Definition
) -> list[tuple[int, str | None, str | None]]:
    """(seq, Input key, Section key) of each `:in_*` Input and each per-Item Section the
    statements refer to that `defn` does not have. Runs go on regardless (spec.md → Sync Query →
    문제 상태)."""
    inputs = {i.input_key for s in defn.sections for i in s.inputs}
    item_sections = {s.section_key for s in defn.sections if s.subcat_type is not None}
    out: list[tuple[int, str | None, str | None]] = []
    for r in refs:
        out += [
            (r.seq, b[3:], None) for b in r.binds if b.startswith("in_") and b[3:] not in inputs
        ]
        if r.per_item and r.section_key not in item_sections:
            out.append((r.seq, None, r.section_key))
    return out


def rule_violations(defn: Definition, ctx: DraftContext) -> list[Field]:
    """Structure and query problems together, e.g. for a Scope change (reported as 409)."""
    return structure_violations(defn, ctx) + query_violations(defn, ctx)
