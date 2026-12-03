import { describe, expect, it } from "vitest";
import type { InputType, InputTypeAttrDef } from "../../api/types";
import type { EditorState, EInput } from "./definitionModel";
import { draftProblems, publishCounts } from "./reviewModel";

const def = (inputType: string, attrKey: string, required = false, label = attrKey) =>
  ({
    inputType,
    attrKey,
    label,
    valueKind: attrKey.endsWith("_query_id") ? "QUERY_REF" : "TEXT",
    required,
    multi: false,
    sortOrder: 1,
  }) as InputTypeAttrDef;

const DEFS = [
  def("DROPDOWN", "option_source", true),
  def("DROPDOWN", "option_query_id"),
  def("TEXT", "regex"),
  def("CHECKBOX", "action_type"),
  def("CHECKBOX", "action_query_id"),
];

let n = 0;
const input = (type: InputType, patch: Partial<EInput> = {}): EInput => ({
  uid: `u${++n}`,
  inputKey: `k${n}`,
  type,
  label: `Input ${n}`,
  description: null,
  required: false,
  attrs: [],
  options: [],
  isNew: true,
  keyFollowsName: true,
  querySql: {},
  ...patch,
});
const attrs = (o: Record<string, string[]>) =>
  Object.entries(o).map(([key, values]) => ({ key, values }));
const state = (...inputs: EInput[]): EditorState => [
  {
    uid: "s1",
    sectionKey: "common",
    name: "Common",
    isNew: false,
    keyFollowsName: false,
    inputs,
  } as EditorState[number],
];

// Only what the client already knows (cardSummary's rules, names and keys), worded like the
// server's refusals (progress/P9zx → 문구 대조표 C).
describe("draftProblems", () => {
  it("says what each Dropdown still needs", () => {
    const none = input("DROPDOWN", { label: "실행 환경" });
    const empty = input("DROPDOWN", { attrs: attrs({ option_source: ["STATIC"] }) });
    const noQuery = input("DROPDOWN", { attrs: attrs({ option_source: ["QUERY"] }) });
    const ready = input("DROPDOWN", {
      attrs: attrs({ option_source: ["STATIC"] }),
      options: [{ value: "a", label: "A" }],
    });
    expect(draftProblems(state(none, empty, noQuery, ready), DEFS)).toEqual([
      {
        uid: none.uid,
        inputKey: none.inputKey,
        sectionKey: "common",
        name: "실행 환경",
        area: "rules",
        text: "선택지를 직접 작성할지, 쿼리나 API로 가져올지 고르세요.",
      },
      expect.objectContaining({ uid: empty.uid, text: "선택지를 하나 이상 추가하세요." }),
      expect.objectContaining({
        uid: noQuery.uid,
        text: "선택지를 가져올 조회 쿼리를 작성하세요.",
      }),
    ]);
  });

  it("counts an SQL being written as a query", () => {
    const written = input("DROPDOWN", {
      attrs: attrs({ option_source: ["QUERY"] }),
      querySql: { option_query_id: "SELECT 1 VALUE, 1 LABEL FROM DUAL" },
    });
    expect(draftProblems(state(written), DEFS)).toEqual([]);
  });

  it("names a missing required setting by its label", () => {
    const defs = [...DEFS, def("TEXT", "max_len", true, "최대 길이")];
    expect(draftProblems(state(input("TEXT", { label: "메모" })), defs)).toEqual([
      expect.objectContaining({ name: "메모", text: "최대 길이을 설정하세요." }),
    ]);
  });

  it("asks for a name and for a key no other Input has", () => {
    const a = input("TEXT", { label: "", inputKey: "dup" });
    const b = input("TEXT", { label: "B", inputKey: "dup" });
    expect(draftProblems(state(a, b), DEFS)).toEqual([
      expect.objectContaining({
        uid: a.uid,
        name: "이름 없는 Input",
        text: "Input 이름을 입력하세요.",
      }),
      expect.objectContaining({
        uid: a.uid,
        area: "key",
        text: "Input Key가 다른 Input과 같습니다.",
      }),
      expect.objectContaining({
        uid: b.uid,
        area: "key",
        text: "Input Key가 다른 Input과 같습니다.",
      }),
    ]);
  });
});

describe("publishCounts", () => {
  it("counts required Inputs, query lookups and external Actions", () => {
    const s = state(
      input("TEXT", { required: true }),
      input("DROPDOWN", { attrs: attrs({ option_source: ["QUERY"], option_query_id: ["8"] }) }),
      input("CHECKBOX", { attrs: attrs({ action_type: ["PLUGIN"] }) }),
      input("CHECKBOX", {
        attrs: attrs({ action_type: ["SQL"] }),
        querySql: { action_query_id: "x" },
      }),
    );
    expect(publishCounts(s)).toEqual({ inputs: 4, required: 1, queries: 1, actions: 2 });
  });
});
