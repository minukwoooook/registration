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

// Attributes that only apply when another attribute has a given value.
const SHOWN_WHEN: Record<string, [string, string]> = {
  option_query_id: ["option_source", "QUERY"],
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
  // A Link Input takes its value from the predecessor, so it has no default (spec.md → 기본값).
  const link = input.reuse?.mode === "LINK";
  return defs
    .filter((d) => d.inputType === input.type)
    .filter((d) => !(link && d.attrKey.startsWith("default_")))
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
    (source.type === "DROPDOWN" || (source.type === "BUTTON" && !source.multi))
  );
}

/** Inputs a plugin param of `inputUid` may put in as `{{in.<key>}}`: single-value Inputs of the
 * common Section, plus its own Section's when that is an Item Section (spec.md → 플러그인
 * Action; the server's draft_validator._bind_not_allowed checks the same). */
export function templateCandidates(
  state: EditorState,
  inputUid: string,
): { inputKey: string; label: string }[] {
  const own = state.find((s) => s.inputs.some((i) => i.uid === inputUid));
  return state
    .filter((s) => s.subcatType === null || s === own)
    .flatMap((s) => s.inputs)
    .filter((i) => i.uid !== inputUid)
    .filter((i) => !(i.type === "BUTTON" && getAttr(i, "multi_yn")[0] === "Y"))
    .map((i) => ({ inputKey: i.inputKey, label: i.label }));
}

export function hasStaticOptions(input: InputDef): boolean {
  return (
    (input.type === "DROPDOWN" || input.type === "BUTTON") &&
    getAttr(input, "option_source")[0] === "STATIC"
  );
}

export function toDefinition(state: EditorState, defs: InputTypeAttrDef[]): Definition {
  return {
    sections: state.map((s) => ({
      sectionKey: s.sectionKey,
      name: s.name,
      subcatType: s.subcatType,
      minItems: s.minItems,
      inputs: s.inputs.map((i) => {
        const shown = new Set(visibleAttrs(i, defs).map((d) => d.attrKey));
        const plugin = getAttr(i, "action_type")[0] === "PLUGIN";
        const kept = (key: string) => shown.has(key) || (plugin && key.startsWith(PARAM_PREFIX));
        return {
          inputKey: i.inputKey,
          type: i.type,
          label: i.label,
          description: i.description,
          required: i.required,
          attrs: i.attrs.filter((a) => kept(a.key) && a.values.length > 0),
          options: hasStaticOptions(i) ? i.options : [],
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

export function addInput(
  state: EditorState,
  sectionUid: string,
  {
    keyFollowsName = true,
    ...i
  }: { inputKey: string; type: InputType; label: string; keyFollowsName?: boolean },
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
  };
  return state.map((s) => (s.uid === sectionUid ? { ...s, inputs: [...s.inputs, input] } : s));
}

export function removeSection(state: EditorState, sectionUid: string): EditorState {
  return state.filter((s) => s.uid !== sectionUid);
}

export function removeInput(state: EditorState, inputUid: string): EditorState {
  return state.map((s) => ({ ...s, inputs: s.inputs.filter((i) => i.uid !== inputUid) }));
}

function move<T extends { uid: string }>(items: T[], id: string, dir: -1 | 1): T[] {
  const from = items.findIndex((x) => x.uid === id);
  const to = from + dir;
  if (from < 0 || to < 0 || to >= items.length) return items;
  const out = [...items];
  [out[from], out[to]] = [out[to], out[from]];
  return out;
}

export function moveSection(state: EditorState, sectionUid: string, dir: -1 | 1): EditorState {
  return move(state, sectionUid, dir);
}

export function moveInput(state: EditorState, inputUid: string, dir: -1 | 1): EditorState {
  return state.map((s) => ({ ...s, inputs: move(s.inputs, inputUid, dir) }));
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
