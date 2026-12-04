// Editing state for the S8 input-definition editor, and the rules for building the
// PUT /admin/systems/{id}/draft body from it. Pure functions; the server validates again.
import type {
  Definition,
  InputDef,
  InputType,
  InputTypeAttrDef,
  QueryPurpose,
  Scope,
  SectionDef,
} from "../../api/types";
import { inputQueryExample } from "../../components/queryExamples";
import { COMMON } from "../registrations/zones";
import { keyFromName } from "./keyGen";

export type EInput = InputDef & {
  uid: string;
  /** Added in this editor session: its key and type can still change. */
  isNew: boolean;
  /** The key is still the one suggested from the label (added now, key not edited). */
  keyFollowsName: boolean;
  /** Edited SQL of QUERY_REF attributes (attr key → SQL), saved as ADMIN Queries first. */
  querySql: Record<string, string>;
};
export type ESection = Omit<SectionDef, "inputs"> & {
  uid: string;
  isNew: boolean;
  /** A User Defined Section added now whose key is still suggested from its name. */
  keyFollowsName: boolean;
  inputs: EInput[];
  /** Common Section only: the Input Group order, empty ones included (editor only, not saved:
   * an Input Group exists through its Inputs). */
  groups?: string[];
};
export type EditorState = ESection[];

/** Purpose of the ADMIN Query each QUERY_REF attribute points to. */
export const QUERY_ATTR_PURPOSE: Record<string, QueryPurpose> = {
  option_query_id: "OPTION",
  default_query_id: "DEFAULT",
  action_query_id: "ACTION",
};

/** Plugin Checkbox params: `action_param.<name>`, declared by the plugin, not by
 * INPUT_TYPE_ATTR_DEF (spec.md → 플러그인 Action). */
export const PARAM_PREFIX = "action_param.";

/** Option API params: `option_api_param.<name>`, declared by the option API (spec.md → 옵션 API). */
export const API_PARAM_PREFIX = "option_api_param.";
/** The option API a JIRA param's Input must use (spec.md → 옵션 API → 인자 종류). */
export const JIRA_LIST_API = "jira_instances";

// Attributes that only apply when another attribute has a given value.
const SHOWN_WHEN: Record<string, [string, string]> = {
  option_query_id: ["option_source", "QUERY"],
  option_api_key: ["option_source", "API"],
  default_value: ["default_source", "STATIC"],
  default_query_id: ["default_source", "QUERY"],
  action_query_id: ["action_type", "SQL"],
  action_key: ["action_type", "PLUGIN"],
};

let counter = 0;
const uid = () => `u${++counter}`;

export type FixedKeys = { sections: Set<string>; inputs: Set<string> };

/** Keys used by a published version (their key, type and Section can no longer change). */
export function fixedKeysOf(defn: Definition | null | undefined): FixedKeys {
  const sections = defn?.sections ?? [];
  return {
    sections: new Set(sections.map((s) => s.sectionKey)),
    inputs: new Set(sections.flatMap((s) => s.inputs.map((i) => i.inputKey))),
  };
}

/** `fixed` omitted: everything loaded counts as fixed. */
export function fromDefinition(defn: Definition, fixed?: FixedKeys): EditorState {
  const isNewSection = (key: string) => (fixed ? !fixed.sections.has(key) : false);
  const isNewInput = (key: string) => (fixed ? !fixed.inputs.has(key) : false);
  return defn.sections.map((s) => ({
    ...s,
    uid: uid(),
    isNew: isNewSection(s.sectionKey),
    keyFollowsName: false,
    inputs: s.inputs.map((i) => ({
      ...i,
      uid: uid(),
      isNew: isNewInput(i.inputKey),
      keyFollowsName: false,
      querySql: {},
    })),
    ...(s.subcatType
      ? {}
      : { groups: [...new Set(s.inputs.flatMap((i) => (i.inputGroup ? [i.inputGroup] : [])))] }),
  }));
}

export function takenKeys(state: EditorState): { sections: Set<string>; inputs: Set<string> } {
  return {
    sections: new Set(state.map((s) => s.sectionKey)),
    inputs: new Set(state.flatMap((s) => s.inputs.map((i) => i.inputKey))),
  };
}

const without = (keys: Set<string>, own: string) => new Set([...keys].filter((k) => k !== own));

export function getAttr(input: InputDef, key: string): string[] {
  return input.attrs.find((a) => a.key === key)?.values ?? [];
}

/** A Dropdown or Button with multi_yn = Y takes several values (spec.md → Input 타입; the
 * server's InputDef.takes_many). Every multi-value rule asks this. */
export function isMulti(input: InputDef): boolean {
  return (
    (input.type === "DROPDOWN" || input.type === "BUTTON") && getAttr(input, "multi_yn")[0] === "Y"
  );
}

export function setAttr<T extends InputDef>(input: T, key: string, values: string[]): T {
  const others = input.attrs.filter((a) => a.key !== key);
  const exists = input.attrs.some((a) => a.key === key);
  if (values.length === 0) return { ...input, attrs: others };
  const attrs = exists
    ? input.attrs.map((a) => (a.key === key ? { key, values } : a))
    : [...input.attrs, { key, values }];
  return { ...input, attrs };
}

export function visibleAttrs(input: InputDef, defs: InputTypeAttrDef[]): InputTypeAttrDef[] {
  // A Link Input takes its value from the predecessor, and a Checkbox with an Action is checked
  // by it, so neither has a default (spec.md → 기본값).
  const noDefault =
    input.reuse?.mode === "LINK" ||
    (input.type === "CHECKBOX" && getAttr(input, "action_type").length > 0);
  return defs
    .filter((d) => d.inputType === input.type)
    .filter((d) => !(noDefault && d.attrKey.startsWith("default_")))
    .filter((d) => {
      const rule = SHOWN_WHEN[d.attrKey];
      return !rule || getAttr(input, rule[0])[0] === rule[1];
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/** Set an attribute; when that shows a query field with no SQL yet, write its example, and take
 * an untouched example out when it hides it again (ui/screens.md → S8 입력 정의). */
export function chooseAttr(input: EInput, key: string, values: string[], scope: Scope): EInput {
  const next = setAttr(input, key, values);
  // A default source the new option source does not allow goes back to 없음 (P9zu).
  const source = getAttr(next, "default_source")[0];
  if (key === "option_source" && source && !defaultSources(next).includes(source))
    return chooseAttr(withExamples(next, key, values, scope), "default_source", [], scope);
  return withExamples(next, key, values, scope);
}

/** Default sources an Input may take: a Dropdown·Button's follow its option source (spec.md →
 * 값의 출처와 기본값). */
export function defaultSources(input: InputDef): string[] {
  const options =
    input.type === "DROPDOWN" || input.type === "BUTTON"
      ? getAttr(input, "option_source")[0]
      : undefined;
  if (options === "STATIC") return ["NONE", "STATIC"];
  if (options === "QUERY") return ["NONE", "QUERY"];
  if (options === "API") return ["NONE"]; // an option API takes no default (P9zzh)
  return ["NONE", "STATIC", "QUERY"];
}

function withExamples(next: EInput, key: string, values: string[], scope: Scope): EInput {
  const querySql = { ...next.querySql };
  for (const [attr, [on, value]] of Object.entries(SHOWN_WHEN)) {
    const purpose = QUERY_ATTR_PURPOSE[attr];
    if (on !== key || !purpose) continue;
    const example = inputQueryExample(purpose, scope);
    if (values[0] === value) {
      if (querySql[attr] === undefined && getAttr(next, attr).length === 0)
        querySql[attr] = example;
    } else if (querySql[attr] === example) {
      delete querySql[attr];
    }
  }
  return { ...next, querySql };
}

/** A link end: an Input's type, whether a Button takes many values, its Sub Category. */
export type LinkEnd = { type: string; multi: boolean; subcatType: string | null };

/** Whether `target` (in a Section of `targetSubcat`, null = common) may take `source`'s value
 * (spec.md → 선행 Input 연결: Section 조합, 타입 호환). The server checks the same on save. */
export function canLink(
  source: LinkEnd,
  target: { type: string; multi: boolean },
  targetSubcat: string | null,
): boolean {
  if (source.type === "CHECKBOX" || target.type === "CHECKBOX") return false;
  if (source.subcatType !== null && source.subcatType !== targetSubcat) return false;
  if (source.type === target.type) return source.multi === target.multi;
  return (
    target.type === "TEXT" &&
    (source.type === "DROPDOWN" || source.type === "BUTTON") &&
    !source.multi
  );
}

/** Inputs a plugin param of `inputUid` may put in as `{{in.<key>}}`: single-value Inputs of the
 * common Section, plus its own Section's when that is an Item Section (spec.md → 플러그인
 * Action; the server's draft_validator._bind_not_allowed checks the same). */
export type TemplateInput = {
  inputKey: string;
  label: string;
  /** Its options come from the "Jira list" option API: a JIRA param may refer to it. */
  jiraList?: boolean;
};

export function templateCandidates(state: EditorState, inputUid: string): TemplateInput[] {
  const own = state.find((s) => s.inputs.some((i) => i.uid === inputUid));
  return state
    .filter((s) => s.subcatType === null || s === own)
    .flatMap((s) => s.inputs)
    .filter((i) => i.uid !== inputUid)
    .filter((i) => !isMulti(i))
    .map((i) => ({
      inputKey: i.inputKey,
      label: i.label,
      ...(isJiraList(i) ? { jiraList: true } : {}),
    }));
}

export function isJiraList(input: InputDef): boolean {
  return (
    getAttr(input, "option_source")[0] === "API" &&
    getAttr(input, "option_api_key")[0] === JIRA_LIST_API
  );
}

/** Edited SQL to save as ADMIN Queries before the Draft: only the query fields in use. SQL of a
 * source not chosen stays in the editor and is not saved (plan P9zk → 옵션 출처). */
export function queriesToSave(input: EInput, defs: InputTypeAttrDef[]): [string, string][] {
  const shown = new Set(visibleAttrs(input, defs).map((d) => d.attrKey));
  return Object.entries(input.querySql).filter(([key]) => shown.has(key));
}

export function hasStaticOptions(input: InputDef): boolean {
  return (
    (input.type === "DROPDOWN" || input.type === "BUTTON") &&
    getAttr(input, "option_source")[0] === "STATIC"
  );
}

/** A User Defined Section's Item guidance (P9zq), its set fields only. */
export const ITEM_GUIDE_KEYS = ["itemLabel", "itemDescription", "itemPlaceholder"] as const;
export type ItemGuideKey = (typeof ITEM_GUIDE_KEYS)[number];

export function itemGuideOf(
  s: Pick<SectionDef, ItemGuideKey>,
): Partial<Record<ItemGuideKey, string>> {
  return Object.fromEntries(ITEM_GUIDE_KEYS.flatMap((k) => (s[k] ? [[k, s[k]]] : [])));
}

export function toDefinition(state: EditorState, defs: InputTypeAttrDef[]): Definition {
  return {
    sections: state.map((s) => ({
      sectionKey: s.sectionKey,
      name: s.name,
      subcatType: s.subcatType,
      minItems: s.minItems,
      ...itemGuideOf(s),
      inputs: s.inputs.map((i) => {
        const shown = new Set(visibleAttrs(i, defs).map((d) => d.attrKey));
        const plugin = getAttr(i, "action_type")[0] === "PLUGIN";
        const api = shown.has("option_api_key");
        const kept = (key: string) =>
          shown.has(key) ||
          (plugin && key.startsWith(PARAM_PREFIX)) ||
          (api && key.startsWith(API_PARAM_PREFIX));
        return {
          inputKey: i.inputKey,
          type: i.type,
          label: i.label,
          description: i.description,
          required: i.required,
          attrs: i.attrs.filter((a) => kept(a.key) && a.values.length > 0),
          options: hasStaticOptions(i) ? i.options : [],
          ...(i.inputGroup ? { inputGroup: i.inputGroup } : {}),
          ...(i.reuse
            ? {
                reuse: {
                  mode: i.reuse.mode,
                  systemCode: i.reuse.systemCode,
                  inputKey: i.reuse.inputKey,
                },
              }
            : {}),
        };
      }),
    })),
  };
}

export function addSection(
  state: EditorState,
  {
    keyFollowsName = false,
    ...s
  }: { sectionKey: string; name: string; subcatType: string | null; keyFollowsName?: boolean },
): EditorState {
  const minItems = s.subcatType ? 1 : 0;
  return [...state, { ...s, minItems, uid: uid(), isNew: true, keyFollowsName, inputs: [] }];
}

/** `inputGroup`: the Input Group zone it is added to (common Section only). */
export function addInput(
  state: EditorState,
  sectionUid: string,
  {
    keyFollowsName = true,
    ...i
  }: { inputKey: string; type: InputType; label: string; keyFollowsName?: boolean },
  inputGroup?: string,
): EditorState {
  const input: EInput = {
    ...i,
    required: false,
    attrs: [],
    options: [],
    uid: uid(),
    isNew: true,
    keyFollowsName,
    querySql: {},
    ...(inputGroup ? { inputGroup } : {}),
  };
  return state.map((s) =>
    s.uid === sectionUid ? arrange({ ...s, inputs: [...s.inputs, input] }) : s,
  );
}

export function removeSection(state: EditorState, sectionUid: string): EditorState {
  return state.filter((s) => s.uid !== sectionUid);
}

export function removeInput(state: EditorState, inputUid: string): EditorState {
  return state.map((s) => ({ ...s, inputs: s.inputs.filter((i) => i.uid !== inputUid) }));
}

export function moveSection(state: EditorState, sectionUid: string, dir: -1 | 1): EditorState {
  const items = state.filter((s) => s.subcatType);
  const at = items.findIndex((s) => s.uid === sectionUid);
  if (at < 0 || !items[at + dir]) return state;
  return moveSectionTo(state, sectionUid, items[at + (dir === -1 ? -1 : 2)]?.uid);
}

/** In the common Section an Input only moves inside its zone (Common or its Input Group). */
export function moveInput(state: EditorState, inputUid: string, dir: -1 | 1): EditorState {
  const section = state.find((s) => s.inputs.some((i) => i.uid === inputUid));
  const input = section?.inputs.find((i) => i.uid === inputUid);
  if (!section || !input) return state;
  const inputs = section.inputs.filter(
    (i) => (i.inputGroup ?? null) === (input.inputGroup ?? null),
  );
  const at = inputs.findIndex((i) => i.uid === inputUid);
  if (!inputs[at + dir]) return state;
  return moveInputTo(state, inputUid, {
    zone: input.inputGroup ? groupNodeId(input.inputGroup) : section.uid,
    beforeUid: inputs[at + (dir === -1 ? -1 : 2)]?.uid,
  });
}

/** Selection id of the destination zone; an omitted beforeUid means its end. */
export type InputTarget = { zone: string; beforeUid?: string };

function inputDestination(state: EditorState, target: InputTarget) {
  for (const section of state) {
    if (section.uid === target.zone) return { section, group: null };
    const group = section.groups?.find((g) => groupNodeId(g) === target.zone);
    if (!section.subcatType && group) return { section, group };
  }
  return null;
}

export function canMoveInput(
  state: EditorState,
  inputUid: string,
  target: InputTarget,
): { allowed: boolean; reason?: string } {
  const source = state.find((s) => s.inputs.some((i) => i.uid === inputUid));
  const dest = inputDestination(state, target);
  if (!source || !dest) return { allowed: false, reason: "이동할 Input이나 구역이 없습니다" };
  if (source.uid !== dest.section.uid)
    return {
      allowed: false,
      reason: source.subcatType
        ? "Item별 Input은 같은 Group 안에서만 순서를 바꿀 수 있습니다."
        : "Item별 Input Group에는 기존 Input을 옮길 수 없습니다. 이 Group에서 새 Input을 추가하세요.",
    };
  if (
    target.beforeUid &&
    !dest.section.inputs.some(
      (i) => i.uid === target.beforeUid && (i.inputGroup ?? null) === dest.group,
    )
  )
    return { allowed: false, reason: "놓을 위치의 Input이 해당 구역에 없습니다" };
  return { allowed: true };
}

export function moveInputTo(
  state: EditorState,
  inputUid: string,
  target: InputTarget,
): EditorState {
  if (!canMoveInput(state, inputUid, target).allowed || target.beforeUid === inputUid) return state;
  const dest = inputDestination(state, target)!;
  const input = dest.section.inputs.find((i) => i.uid === inputUid)!;
  const inputs = dest.section.inputs.filter((i) => i.uid !== inputUid);
  const at = target.beforeUid ? inputs.findIndex((i) => i.uid === target.beforeUid) : inputs.length;
  inputs.splice(at, 0, { ...input, inputGroup: dest.group });
  const section = arrange({ ...dest.section, inputs });
  if (
    section.inputs.every(
      (i, n) =>
        i.uid === dest.section.inputs[n]?.uid &&
        (i.inputGroup ?? null) === (dest.section.inputs[n]?.inputGroup ?? null),
    )
  )
    return state;
  return state.map((s) => (s === dest.section ? section : s));
}

export function moveGroupTo(state: EditorState, name: string, beforeName?: string): EditorState {
  const common = state.find((s) => !s.subcatType);
  const groups = common?.groups ?? [];
  if (!groups.includes(name) || beforeName === name || (beforeName && !groups.includes(beforeName)))
    return state;
  const next = groups.filter((g) => g !== name);
  next.splice(beforeName ? next.indexOf(beforeName) : next.length, 0, name);
  if (next.every((g, n) => g === groups[n])) return state;
  return onCommon(state, (s) => ({ ...s, groups: next }));
}

export function moveSectionTo(
  state: EditorState,
  sectionUid: string,
  beforeUid?: string,
): EditorState {
  const section = state.find((s) => s.uid === sectionUid);
  if (
    !section?.subcatType ||
    beforeUid === sectionUid ||
    (beforeUid && !state.some((s) => s.uid === beforeUid && s.subcatType))
  )
    return state;
  const next = state.filter((s) => s !== section);
  next.splice(beforeUid ? next.findIndex((s) => s.uid === beforeUid) : next.length, 0, section);
  return next.every((s, n) => s === state[n]) ? state : next;
}

// --- Input Group (spec.md → Input Group): the common Section's Inputs always read "ungrouped
// Inputs, then one block per Input Group in `groups` order"; every edit below keeps that.

/** Put the common Section's Inputs back in zone order, keeping each zone's own order. */
function arrange(s: ESection): ESection {
  if (s.subcatType) return s;
  const groups = s.groups ?? [];
  const inputs = [
    ...s.inputs.filter((i) => !i.inputGroup),
    ...groups.flatMap((g) => s.inputs.filter((i) => i.inputGroup === g)),
  ];
  return { ...s, inputs };
}

function onCommon(state: EditorState, edit: (s: ESection) => ESection): EditorState {
  return state.map((s) => (s.subcatType ? s : arrange(edit(s))));
}

const groupsOf = (s: ESection) => s.groups ?? [];

/** The tree's selection id of an Input Group head (an Input Group has no uid of its own). */
export const groupNodeId = (name: string) => `group:${name}`;

export function addGroup(state: EditorState, name: string): EditorState {
  return onCommon(state, (s) => ({ ...s, groups: [...groupsOf(s), name] }));
}

export function renameGroup(state: EditorState, from: string, to: string): EditorState {
  return onCommon(state, (s) => ({
    ...s,
    groups: groupsOf(s).map((g) => (g === from ? to : g)),
    inputs: s.inputs.map((i) => (i.inputGroup === from ? { ...i, inputGroup: to } : i)),
  }));
}

/** Its Inputs stay and go to the end of Common. */
export function removeGroup(state: EditorState, name: string): EditorState {
  return onCommon(state, (s) => ({
    ...s,
    groups: groupsOf(s).filter((g) => g !== name),
    inputs: s.inputs.map((i) => (i.inputGroup === name ? { ...i, inputGroup: null } : i)),
  }));
}

/** The whole block moves among the Input Groups; Common stays on top. */
export function moveGroup(state: EditorState, name: string, dir: -1 | 1): EditorState {
  const groups = state.find((s) => !s.subcatType)?.groups ?? [];
  const at = groups.indexOf(name);
  if (at < 0 || !groups[at + dir]) return state;
  return moveGroupTo(state, name, groups[at + (dir === -1 ? -1 : 2)]);
}

/** Move an Input to the end of another zone (`null`: Common). */
export function setInputGroup(
  state: EditorState,
  inputUid: string,
  inputGroup: string | null,
): EditorState {
  const common = state.find((s) => !s.subcatType);
  return common
    ? moveInputTo(state, inputUid, {
        zone: inputGroup ? groupNodeId(inputGroup) : common.uid,
      })
    : state;
}

/** Input Groups without Inputs: saving drops them, so the editor asks first. */
export function emptyGroups(state: EditorState): string[] {
  const common = state.find((s) => !s.subcatType);
  if (!common) return [];
  return groupsOf(common).filter((g) => !common.inputs.some((i) => i.inputGroup === g));
}

/** Why `name` cannot name a zone, checked while typing (spec.md → Input Group 이름). An Input
 * Group clashes with Common, the other Input Groups and the Item Sections; an Item Section with
 * Common and the Input Groups (two Item Sections may share a name). `own`: the zone's own name
 * when renaming it. */
export function zoneNameError(
  state: EditorState,
  name: string,
  opts: { kind: "group" | "item"; own?: string },
): string | null {
  if (opts.kind === "group") {
    if (name === "") return "이름을 입력하세요";
    if (name !== name.trim()) return "앞뒤 공백 없이 입력하세요";
    if (new TextEncoder().encode(name).length > 100) return "100바이트 이내로 입력하세요";
  }
  const lower = name.toLowerCase();
  if (lower === COMMON.toLowerCase())
    return "Common은 Input Group이 없는 Input의 구역 이름이라 쓸 수 없습니다";
  const common = state.find((s) => !s.subcatType);
  const items = opts.kind === "group" ? state.filter((s) => s.subcatType).map((s) => s.name) : [];
  const taken = [...(common ? groupsOf(common) : []), ...items].filter((n) => n !== opts.own);
  return taken.some((n) => n.toLowerCase() === lower) ? "같은 이름의 구역이 있습니다" : null;
}

export function updateSection(
  state: EditorState,
  sectionUid: string,
  patch: Partial<Omit<ESection, "uid" | "inputs">>,
): EditorState {
  return state.map((s) => (s.uid === sectionUid ? { ...s, ...patch } : s));
}

export function updateInput(
  state: EditorState,
  inputUid: string,
  change: (i: EInput) => EInput,
): EditorState {
  return state.map((s) => ({
    ...s,
    inputs: s.inputs.map((i) => (i.uid === inputUid ? change(i) : i)),
  }));
}

// Key suggestion (spec.md → Key 자동 생성): while the key still follows, a new label or name
// suggests a new key; editing the key stops that.

export function relabelInput(state: EditorState, inputUid: string, label: string): EditorState {
  const taken = takenKeys(state).inputs;
  return updateInput(state, inputUid, (i) =>
    i.keyFollowsName
      ? { ...i, label, inputKey: keyFromName(label, "in_", without(taken, i.inputKey)) }
      : { ...i, label },
  );
}

export function rekeyInput(state: EditorState, inputUid: string, inputKey: string): EditorState {
  return updateInput(state, inputUid, (i) => ({ ...i, inputKey, keyFollowsName: false }));
}

export function renameSection(state: EditorState, sectionUid: string, name: string): EditorState {
  const taken = takenKeys(state).sections;
  return state.map((s) => {
    if (s.uid !== sectionUid) return s;
    if (!s.keyFollowsName) return { ...s, name };
    return { ...s, name, sectionKey: keyFromName(name, "sec_", without(taken, s.sectionKey)) };
  });
}

export function rekeySection(
  state: EditorState,
  sectionUid: string,
  sectionKey: string,
): EditorState {
  return updateSection(state, sectionUid, { sectionKey, keyFollowsName: false });
}
