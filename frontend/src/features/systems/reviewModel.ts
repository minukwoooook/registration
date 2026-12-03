// What the publish review and the next-step guide know before the server checks
// (screens.md → 입력 정의 편집기 → 발행 전 검토 대화상자). No rule of its own: the card
// summary's rules (settingSummary → cardSummary), names and keys, worded like the server.
import type { InputTypeAttrDef } from "../../api/types";
import { getAttr, type EditorState, type EInput } from "./definitionModel";
import { violationFix } from "./labels";
import type { SettingArea } from "./settingSummary";

export type Problem = {
  uid: string;
  inputKey: string;
  sectionKey: string;
  /** The Input's name, or "이름 없는 Input". */
  name: string;
  /** The settings area to open, if any. */
  area?: SettingArea;
  text: string;
};

const has = (i: EInput, key: string) => getAttr(i, key).length > 0 || key in i.querySql;

/** The client-side problems of each Input, in the Draft's order. */
export function draftProblems(state: EditorState, attrDefs: InputTypeAttrDef[]): Problem[] {
  const all = state.flatMap((s) => s.inputs.map((i) => ({ s, i })));
  const keyCount = new Map<string, number>();
  for (const { i } of all) keyCount.set(i.inputKey, (keyCount.get(i.inputKey) ?? 0) + 1);
  return all.flatMap(({ s, i }) => {
    const label = (key: string) =>
      attrDefs.find((d) => d.inputType === i.type && d.attrKey === key)?.label;
    const at = { uid: i.uid, inputKey: i.inputKey, sectionKey: s.sectionKey };
    const name = i.label.trim() || "이름 없는 Input";
    const out: Problem[] = [];
    const add = (reason: string, detail?: string, area?: SettingArea) =>
      out.push({ ...at, name, area, text: violationFix({ reason, detail }, label) });
    if (!i.label.trim()) out.push({ ...at, name, text: "Input 이름을 입력하세요." });
    if ((keyCount.get(i.inputKey) ?? 0) > 1) add("DUPLICATE_KEY", undefined, "key");
    const options = i.type === "DROPDOWN" || i.type === "BUTTON";
    const source = getAttr(i, "option_source")[0];
    if (options && !source) add("MISSING_ATTR", "option_source", "rules");
    else if (options && source === "STATIC" && i.options.length === 0)
      add("MISSING_OPTIONS", undefined, "rules");
    else if (options && source === "QUERY" && !has(i, "option_query_id"))
      add("MISSING_ATTR", "option_query_id", "rules");
    else if (options && source === "API" && !has(i, "option_api_key"))
      add("MISSING_ATTR", "option_api_key", "rules");
    else {
      const missing = attrDefs.find(
        (d) => d.inputType === i.type && d.required && !has(i, d.attrKey),
      );
      if (missing) add("MISSING_ATTR", missing.attrKey, "rules");
    }
    return out;
  });
}

/** The numbers the review dialog shows: Inputs, required ones, query lookups, Actions. */
export function publishCounts(state: EditorState) {
  const inputs = state.flatMap((s) => s.inputs);
  return {
    inputs: inputs.length,
    required: inputs.filter((i) => i.required).length,
    queries: inputs.filter(
      (i) =>
        getAttr(i, "option_source")[0] === "QUERY" || getAttr(i, "default_source")[0] === "QUERY",
    ).length,
    actions: inputs.filter((i) => getAttr(i, "action_type").length > 0).length,
  };
}
