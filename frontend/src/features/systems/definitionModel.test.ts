import { describe, expect, it } from "vitest";
import type { Definition, InputDef, InputType, InputTypeAttrDef } from "../../api/types";
import {
  addGroup,
  addInput,
  addSection,
  canLink,
  canMoveInput,
  chooseAttr,
  defaultSources,
  emptyGroups,
  fromDefinition,
  getAttr,
  moveGroup,
  moveGroupTo,
  moveInput,
  moveInputTo,
  moveSection,
  moveSectionTo,
  removeGroup,
  renameGroup,
  setInputGroup,
  zoneNameError,
  type EditorState,
  type EInput,
  queriesToSave,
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

  it("keeps the Item guidance of a User Defined Section and drops what is not set", () => {
    const ud = {
      sectionKey: "ud",
      name: "Dashboards",
      subcatType: "USER_DEFINED",
      minItems: 1,
      itemLabel: "Dashboard",
      itemDescription: "JQL별로 추가하세요.",
      itemPlaceholder: null,
      inputs: [],
    };
    const [, got] = toDefinition(
      fromDefinition({ sections: [DEFN.sections[0], ud] }),
      DEFS,
    ).sections;
    expect(got).toEqual({
      sectionKey: "ud",
      name: "Dashboards",
      subcatType: "USER_DEFINED",
      minItems: 1,
      itemLabel: "Dashboard",
      itemDescription: "JQL별로 추가하세요.",
      inputs: [],
    });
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
    expect(s.map((x) => x.sectionKey)).toEqual(["common", "blk"]);
    s = removeInput(s, s[0].inputs[0].uid);
    expect(s[0].inputs.map((i) => i.inputKey)).toEqual(["a"]);
    s = removeSection(s, s[1].uid);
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

  it("keeps the static options and the edited SQL while the option source goes back and forth", () => {
    const dd: EInput = {
      ...fromDefinition(DEFN)[0].inputs[0],
      type: "DROPDOWN",
      attrs: [{ key: "option_source", values: ["STATIC"] }],
      options: [{ value: "linux", label: "Linux" }],
    };
    let i = chooseAttr(dd, "option_source", ["QUERY"], "P");
    i = { ...i, querySql: { option_query_id: "SELECT os VALUE, os LABEL FROM t" } };
    i = chooseAttr(i, "option_source", ["STATIC"], "P");
    expect(i.options).toEqual([{ value: "linux", label: "Linux" }]);
    expect(i.querySql).toEqual({ option_query_id: "SELECT os VALUE, os LABEL FROM t" });
    i = chooseAttr(i, "option_source", ["QUERY"], "P");
    expect(i.querySql).toEqual({ option_query_id: "SELECT os VALUE, os LABEL FROM t" });
  });

  it("saves only what the chosen source uses", () => {
    const base: EInput = {
      ...fromDefinition(DEFN)[0].inputs[0],
      type: "DROPDOWN",
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "option_query_id", values: ["7"] },
      ],
      options: [{ value: "linux", label: "Linux" }],
      querySql: { option_query_id: "SELECT broken" },
    };
    const sent = (i: EInput) => toDefinition([{ ...fromDefinition(DEFN)[0], inputs: [i] }], DEFS);
    expect(sent(base).sections[0].inputs[0]).toMatchObject({
      attrs: [{ key: "option_source", values: ["STATIC"] }],
      options: [{ value: "linux", label: "Linux" }],
    });
    expect(queriesToSave(base, DEFS)).toEqual([]);
    const query = setAttr(base, "option_source", ["QUERY"]);
    expect(sent(query).sections[0].inputs[0]).toMatchObject({
      attrs: [
        { key: "option_source", values: ["QUERY"] },
        { key: "option_query_id", values: ["7"] },
      ],
      options: [],
    });
    expect(queriesToSave(query, DEFS)).toEqual([["option_query_id", "SELECT broken"]]);
  });

  it("takes an untouched example out when the source goes back to the static list", () => {
    const dd: EInput = { ...fromDefinition(DEFN)[0].inputs[0], type: "DROPDOWN", attrs: [] };
    const q = chooseAttr(dd, "option_source", ["QUERY"], "P");
    expect(q.querySql.option_query_id).toContain("<CODE_COLUMN>");
    expect(chooseAttr(q, "option_source", ["STATIC"], "P").querySql).toEqual({});
  });

  it("a Checkbox with an Action has no default (spec.md → 기본값)", () => {
    const defs = [...DEFS, def("CHECKBOX", "default_source", 10, { valueKind: "CODE" })];
    const box = { ...fromDefinition(DEFN)[0].inputs[0], type: "CHECKBOX" as const, attrs: [] };
    const keys = (i: typeof box) => visibleAttrs(i, defs).map((d) => d.attrKey);
    expect(keys(box)).toContain("default_source");
    expect(keys(setAttr(box, "action_type", ["SQL"]))).not.toContain("default_source");
  });
});

describe("P9zj move targets", () => {
  function setup() {
    let s = fromDefinition(DEFN);
    s = addGroup(addGroup(s, "Env"), "Reg");
    s = addInput(s, s[0].uid, { inputKey: "env", type: "TEXT", label: "Environment" }, "Env");
    s = addInput(s, s[1].uid, { inputKey: "path", type: "TEXT", label: "Path" });
    s = addInput(s, s[1].uid, { inputKey: "config", type: "TEXT", label: "Config" });
    s = addSection(s, { sectionKey: "lbl", name: "Label", subcatType: "LABEL" });
    return s;
  }

  it("inserts common Inputs before another Input and at the end of an empty Group", () => {
    const s = setup();
    const [a, b, env] = s[0].inputs;
    const moved = moveInputTo(s, b.uid, { zone: "group:Env", beforeUid: env.uid });
    expect(moved[0].inputs.map((i) => i.inputKey)).toEqual(["a", "b", "env"]);
    expect(moved[0].inputs[1].inputGroup).toBe("Env");
    const empty = moveInputTo(moved, a.uid, { zone: "group:Reg" });
    expect(empty[0].inputs.map((i) => i.inputKey)).toEqual(["b", "env", "a"]);
    expect(empty[0].inputs[2].inputGroup).toBe("Reg");
    expect(empty[0].uid).toBe(s[0].uid);
    const common = moveInputTo(empty, env.uid, { zone: s[0].uid });
    expect(common[0].inputs.map((i) => i.inputKey)).toEqual(["env", "b", "a"]);
    expect(common[0].inputs[0].inputGroup).toBeNull();
    expect(s[0].inputs.map((i) => i.inputGroup ?? null)).toEqual([null, null, "Env"]);
  });

  it("reorders an Item Input only inside its own Section", () => {
    const s = setup();
    const [path, config] = s[1].inputs;
    expect(
      moveInputTo(s, config.uid, { zone: s[1].uid, beforeUid: path.uid })[1].inputs.map(
        (i) => i.inputKey,
      ),
    ).toEqual(["config", "path"]);
    expect(moveInputTo(s, path.uid, { zone: s[1].uid })[1].inputs.map((i) => i.inputKey)).toEqual([
      "config",
      "path",
    ]);
    for (const target of [{ zone: s[0].uid }, { zone: "group:Env" }, { zone: s[2].uid }]) {
      expect(canMoveInput(s, path.uid, target)).toMatchObject({
        allowed: false,
        reason: expect.any(String),
      });
      expect(moveInputTo(s, path.uid, target)).toBe(s);
    }
    expect(moveInputTo(s, s[0].inputs[0].uid, { zone: s[1].uid })).toBe(s);
  });

  it("rejects missing targets, foreign beforeUid and stale identifiers without dropping Inputs", () => {
    const s = setup();
    const input = s[0].inputs[0];
    for (const target of [
      { zone: "missing" },
      { zone: s[0].uid, beforeUid: "missing" },
      { zone: "group:Env", beforeUid: s[1].inputs[0].uid },
    ])
      expect(moveInputTo(s, input.uid, target)).toBe(s);
    expect(moveInputTo(s, "missing", { zone: s[0].uid })).toBe(s);
    expect(moveInputTo(s, input.uid, { zone: s[0].uid, beforeUid: input.uid })).toBe(s);
  });

  it("moves whole Groups and Item Sections within their own kind, keeping Common first", () => {
    const s = setup();
    const moved = moveGroupTo(s, "Reg", "Env");
    expect(moved[0].groups).toEqual(["Reg", "Env"]);
    expect(moved[0].inputs).toEqual(s[0].inputs);
    expect(moveGroupTo(s, "Common", "Env")).toBe(s);
    expect(moveGroupTo(s, "Env", "Block")).toBe(s);
    expect(moveSectionTo(s, s[0].uid)).toBe(s);
    expect(moveSectionTo(s, s[2].uid, s[0].uid)).toBe(s);
    const sections = moveSectionTo(s, s[2].uid, s[1].uid);
    expect(sections.map((x) => x.sectionKey)).toEqual(["common", "lbl", "blk"]);
    expect(sections[2].inputs).toEqual(s[1].inputs);
    expect(moveSectionTo(sections, s[2].uid).map((x) => x.sectionKey)).toEqual([
      "common",
      "blk",
      "lbl",
    ]);
  });

  it("keeps every common zone contiguous after a sequence of moves", () => {
    let s = setup();
    const ids = s[0].inputs.map((i) => i.uid);
    s = moveInputTo(s, ids[0], { zone: "group:Reg" });
    s = moveInputTo(s, ids[2], { zone: "group:Reg", beforeUid: ids[0] });
    s = moveGroupTo(s, "Reg", "Env");
    s = moveInputTo(s, ids[1], { zone: "group:Env" });
    expect(s[0].inputs.map((i) => i.inputKey)).toEqual(["env", "a", "b"]);
    expect(s[0].inputs.map((i) => i.inputGroup)).toEqual(["Reg", "Reg", "Env"]);
    expect(new Set(s[0].inputs.map((i) => i.uid))).toEqual(new Set(ids));
  });
});

describe("Input Group (spec.md → Input Group, P9zg)", () => {
  const text = (inputKey: string, inputGroup?: string): InputDef => ({
    inputKey,
    type: "TEXT",
    label: inputKey,
    required: false,
    attrs: [],
    options: [],
    ...(inputGroup ? { inputGroup } : {}),
  });
  const GDEFN: Definition = {
    sections: [
      {
        sectionKey: "common",
        name: "Common",
        subcatType: null,
        minItems: 0,
        inputs: [text("a"), text("b", "Env"), text("c", "Env"), text("d", "Reg")],
      },
      {
        sectionKey: "blk",
        name: "Block",
        subcatType: "BLOCK",
        minItems: 1,
        inputs: [text("x"), text("y")],
      },
    ],
  };
  const keys = (s: EditorState) => s[0].inputs.map((i) => i.inputKey);
  const groupsOf = (s: EditorState) => s[0].inputs.map((i) => i.inputGroup ?? null);
  const uidOf = (s: EditorState, key: string) =>
    s.flatMap((x) => x.inputs).find((i) => i.inputKey === key)!.uid;
  /** The order rule the server checks: ungrouped Inputs first, then one block per group. */
  const inOrder = (s: EditorState) => {
    const seen: (string | null)[] = [];
    for (const g of groupsOf(s)) {
      if (seen.at(-1) !== g) {
        if (seen.includes(g) || (g === null && seen.length > 0)) return false;
        seen.push(g);
      }
    }
    return true;
  };

  it("loads the Input Groups in order and saves them back", () => {
    const s = fromDefinition(GDEFN);
    expect(s[0].groups).toEqual(["Env", "Reg"]);
    expect(toDefinition(s, DEFS)).toEqual(GDEFN);
  });

  it("adds an empty Input Group after the others; it is not saved", () => {
    const s = addGroup(fromDefinition(GDEFN), "QA");
    expect(s[0].groups).toEqual(["Env", "Reg", "QA"]);
    expect(emptyGroups(s)).toEqual(["QA"]);
    expect(toDefinition(s, DEFS)).toEqual(GDEFN);
  });

  it("adds an Input at the end of the zone it is added to", () => {
    let s = fromDefinition(GDEFN);
    s = addInput(s, s[0].uid, { inputKey: "e", type: "TEXT", label: "E" }, "Env");
    expect(keys(s)).toEqual(["a", "b", "c", "e", "d"]);
    s = addInput(s, s[0].uid, { inputKey: "f", type: "TEXT", label: "F" });
    expect(keys(s)).toEqual(["a", "f", "b", "c", "e", "d"]);
  });

  it("moves an Input to the end of another zone", () => {
    let s = fromDefinition(GDEFN);
    s = setInputGroup(s, uidOf(s, "a"), "Reg");
    expect(keys(s)).toEqual(["b", "c", "d", "a"]);
    s = setInputGroup(s, uidOf(s, "b"), null);
    expect(keys(s)).toEqual(["b", "c", "d", "a"]);
    expect(groupsOf(s)).toEqual([null, "Env", "Reg", "Reg"]);
  });

  it("moves an Input up and down only inside its zone", () => {
    let s = fromDefinition(GDEFN);
    s = moveInput(s, uidOf(s, "c"), -1);
    expect(keys(s)).toEqual(["a", "c", "b", "d"]);
    s = moveInput(s, uidOf(s, "c"), -1); // first of Env: no-op
    s = moveInput(s, uidOf(s, "b"), 1); // last of Env: no-op
    s = moveInput(s, uidOf(s, "a"), 1); // the only Common Input: no-op
    expect(keys(s)).toEqual(["a", "c", "b", "d"]);
    s = moveInput(s, uidOf(s, "y"), -1); // Item Sections as before
    expect(s[1].inputs.map((i) => i.inputKey)).toEqual(["y", "x"]);
  });

  it("moves a whole Input Group among the Input Groups", () => {
    let s = addGroup(fromDefinition(GDEFN), "QA");
    s = moveGroup(s, "Reg", -1);
    expect(s[0].groups).toEqual(["Reg", "Env", "QA"]);
    expect(keys(s)).toEqual(["a", "d", "b", "c"]);
    s = moveGroup(s, "Reg", -1); // first: Common stays on top
    s = moveGroup(s, "QA", 1); // last: no-op
    expect(s[0].groups).toEqual(["Reg", "Env", "QA"]);
    s = moveGroup(s, "QA", -1); // an empty Input Group moves too
    expect(s[0].groups).toEqual(["Reg", "QA", "Env"]);
  });

  it("renames an Input Group on all its Inputs", () => {
    const s = renameGroup(fromDefinition(GDEFN), "Env", "Environment");
    expect(s[0].groups).toEqual(["Environment", "Reg"]);
    expect(groupsOf(s)).toEqual([null, "Environment", "Environment", "Reg"]);
  });

  it("removing an Input Group moves its Inputs to the end of Common", () => {
    const s = removeGroup(fromDefinition(GDEFN), "Env");
    expect(s[0].groups).toEqual(["Reg"]);
    expect(keys(s)).toEqual(["a", "b", "c", "d"]);
    expect(groupsOf(s)).toEqual([null, null, null, "Reg"]);
  });

  it("an Input Group whose last Input is removed stays, empty", () => {
    let s = fromDefinition(GDEFN);
    s = removeInput(s, uidOf(s, "d"));
    expect(s[0].groups).toEqual(["Env", "Reg"]);
    expect(emptyGroups(s)).toEqual(["Reg"]);
  });

  it("keeps the order rule after any edit", () => {
    let s = addGroup(fromDefinition(GDEFN), "QA");
    s = setInputGroup(s, uidOf(s, "a"), "QA");
    s = moveGroup(s, "QA", -1);
    s = addInput(s, s[0].uid, { inputKey: "e", type: "TEXT", label: "E" });
    s = setInputGroup(s, uidOf(s, "d"), "Env");
    s = moveInput(s, uidOf(s, "d"), -1);
    s = removeGroup(s, "Env");
    expect(inOrder(s)).toBe(true);
    expect(inOrder(fromDefinition(toDefinition(s, DEFS)))).toBe(true);
  });

  describe("zoneNameError (입력하는 동안 검사)", () => {
    const s = fromDefinition(GDEFN);
    it("refuses Common for an Input Group and an Item Section", () => {
      const msg = "Common은 Input Group이 없는 Input의 구역 이름이라 쓸 수 없습니다";
      expect(zoneNameError(s, "common", { kind: "group" })).toBe(msg);
      expect(zoneNameError(s, "COMMON", { kind: "item" })).toBe(msg);
    });
    it("refuses another zone's name regardless of case", () => {
      const msg = "같은 이름의 구역이 있습니다";
      expect(zoneNameError(s, "env", { kind: "group" })).toBe(msg);
      expect(zoneNameError(s, "block", { kind: "group" })).toBe(msg);
      expect(zoneNameError(s, "Reg", { kind: "item" })).toBe(msg);
    });
    it("lets two Item Sections share a name and a zone keep its own", () => {
      expect(zoneNameError(s, "Block", { kind: "item" })).toBeNull();
      expect(zoneNameError(s, "ENV", { kind: "group", own: "Env" })).toBeNull();
      expect(zoneNameError(s, "QA", { kind: "group" })).toBeNull();
    });
    it("checks the Input Group name format", () => {
      expect(zoneNameError(s, "", { kind: "group" })).toBe("이름을 입력하세요");
      expect(zoneNameError(s, " QA", { kind: "group" })).toBe("앞뒤 공백 없이 입력하세요");
      expect(zoneNameError(s, "가".repeat(34), { kind: "group" })).toBe(
        "100바이트 이내로 입력하세요",
      );
      expect(zoneNameError(s, "가".repeat(33) + "a", { kind: "group" })).toBeNull();
    });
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
    [src("DROPDOWN", null, true), "DROPDOWN", true, null, true], // Dropdown too (P9zzi)
    [src("DROPDOWN"), "DROPDOWN", true, null, false],
    [src("DROPDOWN", null, true), "TEXT", false, null, false], // Text: a single Dropdown only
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

describe("defaultSources (기본값 출처는 옵션 출처를 따른다, P9zu)", () => {
  const dd = (source?: string) => {
    const [sec] = addSection([], { sectionKey: "common", name: "Common", subcatType: null });
    const i = addInput([sec], sec.uid, { inputKey: "mod", type: "DROPDOWN", label: "모듈" })[0]
      .inputs[0];
    return source ? setAttr(i, "option_source", [source]) : i;
  };

  it("offers the source that matches the options", () => {
    expect(defaultSources(dd("STATIC"))).toEqual(["NONE", "STATIC"]);
    expect(defaultSources(dd("QUERY"))).toEqual(["NONE", "QUERY"]);
    const text = { ...dd(), type: "TEXT" as InputType };
    expect(defaultSources(text)).toEqual(["NONE", "STATIC", "QUERY"]);
  });

  it("goes back to 없음 when the option source no longer allows the default", () => {
    const fixed = setAttr(dd("STATIC"), "default_source", ["STATIC"]);
    expect(getAttr(chooseAttr(fixed, "option_source", ["QUERY"], "P"), "default_source")).toEqual(
      [],
    );
    const query = chooseAttr(dd("QUERY"), "default_source", ["QUERY"], "P");
    const back = chooseAttr(query, "option_source", ["STATIC"], "P");
    expect(getAttr(back, "default_source")).toEqual([]);
    expect(back.querySql).toEqual({});
  });

  it("keeps a default the new option source allows", () => {
    const query = setAttr(dd("QUERY"), "default_source", ["QUERY"]);
    expect(getAttr(chooseAttr(query, "option_source", ["QUERY"], "P"), "default_source")).toEqual([
      "QUERY",
    ]);
  });
});

describe("option API Inputs (P9zzh)", () => {
  const [sec] = addSection([], { sectionKey: "common", name: "Common", subcatType: null });
  const withInputs = (...attrsList: { key: string; values: string[] }[][]) => {
    let state: EditorState = [sec];
    attrsList.forEach((attrs, n) => {
      state = addInput(state, sec.uid, { inputKey: `in${n}`, type: "DROPDOWN", label: `L${n}` });
      state = updateInput(state, state[0].inputs[n].uid, (x) => ({ ...x, attrs }));
    });
    return state;
  };
  const API_DEFS = [
    {
      inputType: "DROPDOWN",
      attrKey: "option_source",
      label: "",
      valueKind: "CODE",
      required: true,
      multi: false,
      sortOrder: 1,
    },
    {
      inputType: "DROPDOWN",
      attrKey: "option_api_key",
      label: "",
      valueKind: "TEXT",
      required: false,
      multi: false,
      sortOrder: 3,
    },
  ] as InputTypeAttrDef[];

  it("takes no default", () => {
    const [i] = withInputs([{ key: "option_source", values: ["API"] }])[0].inputs;
    expect(defaultSources(i)).toEqual(["NONE"]);
  });

  it("saves the option API params only while the source is API", () => {
    const params = [
      { key: "option_api_key", values: ["jira_projects"] },
      { key: "option_api_param.jira", values: ["JIRA_A"] },
    ];
    const api = withInputs([{ key: "option_source", values: ["API"] }, ...params]);
    expect(toDefinition(api, API_DEFS).sections[0].inputs[0].attrs).toEqual([
      { key: "option_source", values: ["API"] },
      ...params,
    ]);
    const query = withInputs([{ key: "option_source", values: ["QUERY"] }, ...params]);
    expect(toDefinition(query, API_DEFS).sections[0].inputs[0].attrs).toEqual([
      { key: "option_source", values: ["QUERY"] },
    ]);
  });

  it("marks the Jira list Inputs a Jira param may refer to", () => {
    const state = withInputs(
      [
        { key: "option_source", values: ["API"] },
        { key: "option_api_key", values: ["jira_instances"] },
      ],
      [{ key: "option_source", values: ["STATIC"] }],
      [
        { key: "option_source", values: ["API"] },
        { key: "option_api_key", values: ["jira_projects"] },
      ],
    );
    expect(templateCandidates(state, state[0].inputs[2].uid)).toEqual([
      { inputKey: "in0", label: "L0", jiraList: true },
      { inputKey: "in1", label: "L1" },
    ]);
  });
});

describe("templateCandidates leaves out a multi-select Dropdown (P9zzi)", () => {
  it("like a multi-select Button", () => {
    const dd = (inputKey: string, multi: string): InputDef => ({
      inputKey,
      type: "DROPDOWN",
      label: inputKey,
      required: false,
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "multi_yn", values: [multi] },
      ],
      options: [],
    });
    const state = fromDefinition({
      sections: [
        {
          sectionKey: "common",
          name: "Common",
          subcatType: null,
          minItems: 0,
          inputs: [dd("many", "Y"), dd("one", "N"), dd("me", "N")],
        },
      ],
    });
    const keys = templateCandidates(state, state[0].inputs[2].uid).map((c) => c.inputKey);
    expect(keys).toEqual(["one"]);
  });
});
