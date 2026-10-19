import { describe, expect, it } from "vitest";
import type { Definition, InputDef, InputType, InputTypeAttrDef } from "../../api/types";
import {
  addInput,
  addSection,
  canLink,
  chooseAttr,
  fromDefinition,
  getAttr,
  moveInput,
  moveSection,
  rekeyInput,
  rekeySection,
  relabelInput,
  templateCandidates,
  removeInput,
  removeSection,
  renameSection,
  setAttr,
  takenKeys,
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

  it("collects the keys already used", () => {
    expect(takenKeys(fromDefinition(DEFN))).toEqual({
      sections: new Set(["common", "blk"]),
      inputs: new Set(["a", "b"]),
    });
  });

  it("the key of an input added now follows its label until the key is edited", () => {
    let s = fromDefinition(DEFN);
    s = addInput(s, s[0].uid, { inputKey: "jira_key", type: "TEXT", label: "Jira Key" });
    const uid = s[0].inputs[2].uid;
    s = relabelInput(s, uid, "Jira Project Key");
    expect(s[0].inputs[2]).toMatchObject({
      label: "Jira Project Key",
      inputKey: "jira_project_key",
    });
    s = relabelInput(s, uid, "A"); // "a" is taken
    expect(s[0].inputs[2].inputKey).toBe("a_2");
    s = rekeyInput(s, uid, "jira");
    s = relabelInput(s, uid, "Jira Project");
    expect(s[0].inputs[2]).toMatchObject({ label: "Jira Project", inputKey: "jira" });
  });

  it("loaded inputs keep their key when relabelled", () => {
    let s = fromDefinition(DEFN, { sections: new Set(), inputs: new Set() }); // all unpublished
    s = relabelInput(s, s[0].inputs[0].uid, "Renamed");
    expect(s[0].inputs[0]).toMatchObject({ label: "Renamed", inputKey: "a" });
  });

  it("the key of a User Defined section added now follows its name", () => {
    let s = fromDefinition(DEFN);
    s = addSection(s, {
      sectionKey: "repo",
      name: "Repo",
      subcatType: "USER_DEFINED",
      keyFollowsName: true,
    });
    s = renameSection(s, s[2].uid, "Repository List");
    expect(s[2]).toMatchObject({ name: "Repository List", sectionKey: "repository_list" });
    s = rekeySection(s, s[2].uid, "repos");
    s = renameSection(s, s[2].uid, "Repositories");
    expect(s[2].sectionKey).toBe("repos");
    s = renameSection(s, s[1].uid, "Blocks"); // listed: the key stays the type code
    expect(s[1]).toMatchObject({ name: "Blocks", sectionKey: "blk" });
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

  it("keeps a plugin Checkbox's params (they are not attribute definitions)", () => {
    const base = fromDefinition(DEFN);
    let s = addInput(base, base[0].uid, {
      inputKey: "ok",
      type: "CHECKBOX",
      label: "OK",
    });
    const uid = s[0].inputs[s[0].inputs.length - 1].uid;
    s = updateInput(s, uid, (i) =>
      setAttr(
        setAttr(setAttr(i, "action_type", ["PLUGIN"]), "action_key", ["dev_prefix"]),
        "action_param.value",
        ["{{in.jira_key}}"],
      ),
    );
    const last = (st: typeof s) => toDefinition(st, DEFS).sections[0].inputs.at(-1)!;
    expect(last(s).attrs).toEqual([
      { key: "action_type", values: ["PLUGIN"] },
      { key: "action_key", values: ["dev_prefix"] },
      { key: "action_param.value", values: ["{{in.jira_key}}"] },
    ]);
    s = updateInput(s, uid, (i) => setAttr(i, "action_type", ["SQL"]));
    expect(last(s).attrs).toEqual([{ key: "action_type", values: ["SQL"] }]);
  });

  it("sends the predecessor link without the read-back System name", () => {
    let s = fromDefinition(DEFN);
    const uid = s[0].inputs[0].uid;
    const reuse = { mode: "LINK" as const, systemCode: "JIRA", systemName: "Jira", inputKey: "o" };
    s = updateInput(s, uid, (i) => ({ ...i, reuse }));
    expect(toDefinition(s, DEFS).sections[0].inputs[0].reuse).toEqual({
      mode: "LINK",
      systemCode: "JIRA",
      inputKey: "o",
    });
  });

  it("a Link Input has no default; a Prefill may", () => {
    const text = setAttr(fromDefinition(DEFN)[0].inputs[0], "default_source", ["STATIC"]);
    const keys = (i: typeof text) => visibleAttrs(i, DEFS).map((d) => d.attrKey);
    const link = { mode: "LINK" as const, systemCode: "JIRA", inputKey: "o" };
    expect(keys({ ...text, reuse: link })).toEqual(["regex"]);
    expect(keys({ ...text, reuse: { ...link, mode: "PREFILL" } })).toContain("default_value");
  });
});

describe("canLink (spec.md → 선행 Input 연결)", () => {
  const src = (type: string, subcatType: string | null = null, multi = false) => ({
    type,
    multi,
    subcatType,
  });
  it.each([
    [src("TEXT"), "TEXT", false, null, true],
    [src("DROPDOWN"), "TEXT", false, null, true], // Text takes a Dropdown …
    [src("BUTTON"), "TEXT", false, null, true], // … and a single Button
    [src("BUTTON", null, true), "TEXT", false, null, false],
    [src("BUTTON", null, true), "BUTTON", true, null, true],
    [src("BUTTON"), "BUTTON", true, null, false], // Button: the same multi
    [src("TEXT"), "DROPDOWN", false, null, false],
    [src("CHECKBOX"), "CHECKBOX", false, null, false],
    [src("TEXT"), "TEXT", false, "BLOCK", true], // 공통 → Item
    [src("TEXT", "BLOCK"), "TEXT", false, "BLOCK", true], // Item → Item, same type
    [src("TEXT", "BLOCK"), "TEXT", false, "LABEL", false],
    [src("TEXT", "BLOCK"), "TEXT", false, null, false], // Item → 공통
  ])("%o → %s (multi %s) in %s: %s", (source, type, multi, subcat, ok) => {
    expect(canLink(source, { type, multi }, subcat)).toBe(ok);
  });
});

describe("templateCandidates ({{in.<key>}}, spec.md → 플러그인 Action)", () => {
  const inp = (
    inputKey: string,
    type: InputType = "TEXT",
    attrs: { key: string; values: string[] }[] = [],
  ): InputDef => ({
    inputKey,
    type,
    label: inputKey.toUpperCase(),
    required: false,
    attrs,
    options: [],
  });
  const state = fromDefinition({
    sections: [
      {
        sectionKey: "common",
        name: "Common",
        subcatType: null,
        minItems: 0,
        inputs: [
          inp("jira_key"),
          inp("mods", "BUTTON", [{ key: "multi_yn", values: ["Y"] }]),
          inp("one", "BUTTON", [{ key: "multi_yn", values: ["N"] }]),
          inp("chk", "CHECKBOX"),
        ],
      },
      {
        sectionKey: "block",
        name: "Block",
        subcatType: "BLOCK",
        minItems: 1,
        inputs: [inp("owner"), inp("bchk", "CHECKBOX")],
      },
      {
        sectionKey: "label",
        name: "Label",
        subcatType: "LABEL",
        minItems: 1,
        inputs: [inp("tag")],
      },
    ],
  });
  const keys = (uid: string) => templateCandidates(state, uid).map((c) => c.inputKey);

  it("a common Input takes single-value common Inputs but itself", () => {
    expect(keys(state[0].inputs[3].uid)).toEqual(["jira_key", "one"]);
  });

  it("an Item Input also takes its own Section's Inputs, never another Item Section's", () => {
    expect(keys(state[1].inputs[1].uid)).toEqual(["jira_key", "one", "chk", "owner"]);
  });

  it("names each candidate by label and key", () => {
    expect(templateCandidates(state, state[0].inputs[3].uid)[0]).toEqual({
      inputKey: "jira_key",
      label: "JIRA_KEY",
    });
  });
});

describe("chooseAttr (예제 쿼리, screens.md → S8 입력 정의)", () => {
  const added = (type: InputType) => {
    const [sec] = addSection([], {
      sectionKey: "common",
      name: "Common",
      subcatType: null,
    });
    return addInput([sec], sec.uid, { inputKey: "mod", type, label: "모듈" })[0].inputs[0];
  };

  it("puts the option example in when the option source becomes a query", () => {
    const next = chooseAttr(added("DROPDOWN"), "option_source", ["QUERY"], "P");
    expect(getAttr(next, "option_source")).toEqual(["QUERY"]);
    expect(next.querySql.option_query_id).toBe(
      "SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL\nFROM <YOUR_TABLE>\nWHERE PROJECT = :project_code",
    );
  });

  it("adds the Revision condition in a PR System, and covers defaults and Actions", () => {
    expect(
      chooseAttr(added("TEXT"), "default_source", ["QUERY"], "PR").querySql.default_query_id,
    ).toBe(
      "SELECT <VALUE_COLUMN> AS VALUE\nFROM <YOUR_TABLE>\nWHERE PROJECT = :project_code AND REVISION = :revision",
    );
    expect(
      chooseAttr(added("CHECKBOX"), "action_type", ["SQL"], "P").querySql.action_query_id,
    ).toBe(
      "SELECT CASE WHEN <CONDITION> THEN 'OK' ELSE 'FAIL' END AS STATUS, <MESSAGE_COLUMN> AS MESSAGE\nFROM <YOUR_TABLE>\nWHERE PROJECT = :project_code",
    );
  });

  it("takes an untouched example out again when another source is chosen", () => {
    const query = chooseAttr(added("DROPDOWN"), "option_source", ["QUERY"], "P");
    const back = chooseAttr(query, "option_source", ["STATIC"], "P");
    expect(back.querySql).toEqual({});
  });

  it("keeps SQL the ADMIN wrote or already saved", () => {
    const query = chooseAttr(added("DROPDOWN"), "option_source", ["QUERY"], "P");
    const typed = { ...query, querySql: { option_query_id: "SELECT 1 VALUE, 1 LABEL FROM DUAL" } };
    expect(chooseAttr(typed, "option_source", ["STATIC"], "P").querySql).toEqual(typed.querySql);
    const saved = setAttr(added("DROPDOWN"), "option_query_id", ["42"]);
    expect(chooseAttr(saved, "option_source", ["QUERY"], "P").querySql).toEqual({});
  });
});
