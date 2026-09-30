import { describe, expect, it } from "vitest";
import type { Definition, InputTypeAttrDef } from "../../api/types";
import {
  addInput,
  addSection,
  fromDefinition,
  getAttr,
  moveInput,
  moveSection,
  removeInput,
  removeSection,
  setAttr,
  toDefinition,
  updateInput,
  visibleAttrs,
} from "./definitionModel";

const def = (inputType: string, attrKey: string, sortOrder: number, extra = {}) =>
  ({
    inputType,
    attrKey,
    label: attrKey,
    valueKind: "TEXT",
    required: false,
    multi: false,
    sortOrder,
    ...extra,
  }) as InputTypeAttrDef;

const DEFS: InputTypeAttrDef[] = [
  def("TEXT", "regex", 1),
  def("TEXT", "default_source", 10, { valueKind: "CODE" }),
  def("TEXT", "default_value", 11),
  def("TEXT", "default_query_id", 12, { valueKind: "QUERY_REF" }),
  def("DROPDOWN", "option_source", 1, { valueKind: "CODE", required: true }),
  def("DROPDOWN", "option_query_id", 2, { valueKind: "QUERY_REF" }),
  def("CHECKBOX", "action_type", 1, { valueKind: "CODE" }),
  def("CHECKBOX", "action_query_id", 2, { valueKind: "QUERY_REF" }),
  def("CHECKBOX", "action_key", 3),
];

const DEFN: Definition = {
  sections: [
    {
      sectionKey: "common",
      name: "공통",
      subcatType: null,
      minItems: 0,
      inputs: [
        { inputKey: "a", type: "TEXT", label: "A", required: true, attrs: [], options: [] },
        { inputKey: "b", type: "TEXT", label: "B", required: false, attrs: [], options: [] },
      ],
    },
    { sectionKey: "blk", name: "Block", subcatType: "BLOCK", minItems: 1, inputs: [] },
  ],
};

describe("definitionModel", () => {
  it("round-trips a saved definition unchanged", () => {
    expect(toDefinition(fromDefinition(DEFN), DEFS)).toEqual(DEFN);
  });

  it("marks loaded items as saved and added ones as new", () => {
    let s = fromDefinition(DEFN);
    expect(s[0].isNew).toBe(false);
    s = addSection(s, { sectionKey: "lbl", name: "Label", subcatType: "LABEL" });
    s = addInput(s, s[2].uid, { inputKey: "c", type: "TEXT", label: "C" });
    expect(s[2].isNew).toBe(true);
    expect(s[2].minItems).toBe(1);
    expect(s[2].inputs[0]).toMatchObject({ inputKey: "c", isNew: true, required: false });
  });

  it("only keys in a published version are locked", () => {
    const s = fromDefinition(DEFN, { sections: new Set(["common"]), inputs: new Set(["a"]) });
    expect(s[0].isNew).toBe(false);
    expect(s[1].isNew).toBe(true);
    expect(s[0].inputs.map((i) => i.isNew)).toEqual([false, true]);
  });

  it("a new common section needs no items", () => {
    const s = addSection([], { sectionKey: "c", name: "공통", subcatType: null });
    expect(s[0].minItems).toBe(0);
  });

  it("removes and reorders", () => {
    let s = fromDefinition(DEFN);
    s = moveInput(s, s[0].inputs[1].uid, -1);
    expect(s[0].inputs.map((i) => i.inputKey)).toEqual(["b", "a"]);
    s = moveInput(s, s[0].inputs[0].uid, -1); // already first: no-op
    expect(s[0].inputs.map((i) => i.inputKey)).toEqual(["b", "a"]);
    s = moveSection(s, s[1].uid, -1);
    expect(s.map((x) => x.sectionKey)).toEqual(["blk", "common"]);
    s = removeInput(s, s[1].inputs[0].uid);
    expect(s[1].inputs.map((i) => i.inputKey)).toEqual(["a"]);
    s = removeSection(s, s[0].uid);
    expect(s.map((x) => x.sectionKey)).toEqual(["common"]);
  });

  it("sets and clears attributes", () => {
    let s = fromDefinition(DEFN);
    const uid = s[0].inputs[0].uid;
    s = updateInput(s, uid, (i) => setAttr(i, "regex", ["^x$"]));
    expect(getAttr(s[0].inputs[0], "regex")).toEqual(["^x$"]);
    s = updateInput(s, uid, (i) => setAttr(i, "regex", []));
    expect(s[0].inputs[0].attrs).toEqual([]);
  });

  it("shows only the attributes that apply to the chosen sources", () => {
    const text = fromDefinition(DEFN)[0].inputs[0];
    const keys = (i: typeof text) => visibleAttrs(i, DEFS).map((d) => d.attrKey);
    expect(keys(text)).toEqual(["regex", "default_source"]);
    expect(keys(setAttr(text, "default_source", ["STATIC"]))).toEqual([
      "regex",
      "default_source",
      "default_value",
    ]);
    expect(keys(setAttr(text, "default_source", ["QUERY"]))).toEqual([
      "regex",
      "default_source",
      "default_query_id",
    ]);
    const cb = { ...text, type: "CHECKBOX" as const };
    expect(keys(setAttr(cb, "action_type", ["PLUGIN"]))).toEqual(["action_type", "action_key"]);
  });

  it("drops hidden attributes and unused options when building the save body", () => {
    let s = fromDefinition(DEFN);
    const uid = s[0].inputs[0].uid;
    s = updateInput(s, uid, (i) =>
      setAttr(
        setAttr(setAttr(i, "default_source", ["STATIC"]), "default_value", ["x"]),
        "default_source",
        ["QUERY"],
      ),
    );
    const input = toDefinition(s, DEFS).sections[0].inputs[0];
    expect(input.attrs).toEqual([{ key: "default_source", values: ["QUERY"] }]);

    s = addInput(s, s[0].uid, { inputKey: "dd", type: "DROPDOWN", label: "DD" });
    const dd = s[0].inputs[2].uid;
    s = updateInput(s, dd, (i) => ({
      ...setAttr(i, "option_source", ["QUERY"]),
      options: [{ value: "A", label: "a" }],
    }));
    expect(toDefinition(s, DEFS).sections[0].inputs[2].options).toEqual([]);
  });
});
