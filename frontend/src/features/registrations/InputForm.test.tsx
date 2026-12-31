import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { Form, FormInput, SubcatType } from "../../api/types";
import { hangulIn } from "../../test/hangul";
import { InputForm } from "./InputForm";
import type { Runtime } from "./runtime";

const SUBCATS: SubcatType[] = [
  {
    id: 1,
    typeCode: "UD",
    typeName: "User Defined",
    listQueryId: null,
    needRevision: false,
    use: true,
    userDefined: true,
  },
  {
    id: 2,
    typeCode: "BLOCK",
    typeName: "Block",
    listQueryId: 5,
    needRevision: true,
    use: true,
    userDefined: false,
  },
];

const text = (inputKey: string, label: string, required = false) => ({
  inputKey,
  type: "TEXT" as const,
  label,
  required,
  attrs: [],
  options: [],
  dependsOn: [],
});

// S5: a saved Registration (S4's input step has none).
const REG: NonNullable<Form["registration"]> = {
  id: 1,
  system: { id: 3, code: "BUSCFG", name: "Bus Config", scope: "PR" },
  project: { id: 7, code: "PRJ7", displayName: "칠번" },
  revision: { id: 5, name: "EVT1" },
  versionId: 12,
  versionNo: 2,
  status: "INCOMPLETE",
  missingCount: 1,
  origin: "MANUAL",
  supportStart: null,
  supportEnd: null,
  supportEndDefault: "2026-12-31",
};

const FORM: Form = {
  registration: REG,
  versionId: 12,
  predecessors: [],
  linkIssues: [],
  sections: [
    {
      sectionKey: "common",
      name: "공통",
      subcatType: null,
      minItems: 0,
      inputs: [text("jira_key", "Jira", true), text("memo", "메모")],
    },
    {
      sectionKey: "items",
      name: "모듈별",
      subcatType: "UD",
      minItems: 1,
      inputs: [text("spec", "Spec", true)],
    },
  ],
  items: [{ sectionKey: "items", name: "CPU", inSourceList: true }],
  values: [
    { inputKey: "memo", item: null, values: ["old"], source: "USER" },
    { inputKey: "spec", item: "CPU", values: ["/cpu"], source: "DEFAULT" },
  ],
  missing: [
    { sectionKey: "common", inputKey: "jira_key", item: null, cause: "DIRECT", detail: null },
  ],
};

function show(form: Form = FORM, extra: Partial<Parameters<typeof InputForm>[0]> = {}) {
  const onSave = vi.fn();
  const onDirtyChange = vi.fn();
  render(
    <InputForm
      form={form}
      subcatTypes={SUBCATS}
      saving={false}
      onSave={onSave}
      onDirtyChange={onDirtyChange}
      {...extra}
    />,
  );
  return { onSave, onDirtyChange };
}

describe("InputForm", () => {
  it("shows saved values, defaults and what is missing", () => {
    show();
    expect(screen.getByLabelText(/메모/)).toHaveValue("old");
    expect(screen.getByLabelText(/Jira/)).toHaveAttribute("placeholder", "Required");
    expect(screen.getByText("At least 1 · 1 Item")).toBeInTheDocument();
  });

  it("shows an Item row collapsed with its status and values, and its fields when opened", async () => {
    show();
    const cpu = screen.getByText("CPU").closest("[data-item]") as HTMLElement;
    expect(within(cpu).getByText("Done")).toBeInTheDocument();
    expect(within(cpu).getByText("/cpu")).toBeInTheDocument();
    expect(within(cpu).queryByLabelText(/Spec/)).not.toBeInTheDocument();
    await userEvent.click(within(cpu).getByRole("button", { expanded: false }));
    expect(within(cpu).getByLabelText(/Spec/)).toHaveValue("/cpu");
    expect(within(cpu).getByText("Default")).toBeInTheDocument();
  });

  it("sends only the cells that changed", async () => {
    const { onSave } = show();
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      changes: [{ inputKey: "jira_key", item: null, values: ["DV-A"] }],
      itemsAdded: [],
      itemsRemoved: [],
    });
  });

  it("can save without changes when asked (a new Registration made of defaults)", async () => {
    const { onSave } = show(FORM, { saveUnchanged: true, saveLabel: "Save and add" });
    await userEvent.click(screen.getByRole("button", { name: "Save and add" }));
    expect(onSave).toHaveBeenCalledWith({ changes: [], itemsAdded: [], itemsRemoved: [] });
  });

  it("tells a System without Inputs is complete once registered, and still saves", async () => {
    const empty = { ...FORM, sections: [], items: [], values: [], missing: [] };
    const { onSave } = show(empty, { saveUnchanged: true, saveLabel: "Save and add" });
    expect(
      screen.getByText("This System has no inputs. Adding it makes it Registered."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save and add" }));
    expect(onSave).toHaveBeenCalledWith({ changes: [], itemsAdded: [], itemsRemoved: [] });
  });

  it("is not dirty again once a value is typed back to what was saved", async () => {
    const { onDirtyChange } = show();
    const memo = screen.getByLabelText(/메모/);
    await userEvent.type(memo, "x");
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    await userEvent.type(memo, "{backspace}");
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
  });

  it("shows 저장됨 ✓ instead of a dead 저장 while nothing has changed, 저장 once it has", async () => {
    show();
    expect(screen.getByRole("button", { name: "Saved ✓" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/메모/), "x");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("keeps the custom label when saving without changes is allowed (S4)", () => {
    show(FORM, { saveUnchanged: true, saveLabel: "Save and add" });
    expect(screen.getByRole("button", { name: "Save and add" })).toBeEnabled();
    expect(screen.queryByText("Saved ✓")).not.toBeInTheDocument();
  });

  it("adds a User Defined Item and saves its values with it", async () => {
    const { onSave } = show();
    await userEvent.type(screen.getByLabelText("Item name"), "GPU");
    await userEvent.click(screen.getByRole("button", { name: "Add Item" }));
    const gpu = screen.getByText("GPU").closest("[data-item]")!;
    // A new card opens by itself (spec.md → 입력 폼 → User Defined Item 추가 영역).
    await userEvent.type(within(gpu as HTMLElement).getByLabelText(/Spec/), "/gpu");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      changes: [{ inputKey: "spec", item: "GPU", values: ["/gpu"] }],
      itemsAdded: [{ sectionKey: "items", name: "GPU" }],
      itemsRemoved: [],
    });
  });

  describe("User Defined Item guidance (P9zq)", () => {
    const guided = (guide: Partial<Form["sections"][number]>, items = FORM.items): Form => ({
      ...FORM,
      sections: [FORM.sections[0], { ...FORM.sections[1], ...guide }],
      items,
    });
    const DASHBOARD = {
      itemLabel: "Dashboard",
      itemDescription: "같은 Jira Project라도\nJQL별로 추가하세요.",
      itemPlaceholder: "예: ABC 버그 현황",
    };

    it("words the add area with the Item label, shows the guidance and the example", () => {
      show(guided(DASHBOARD));
      const name = screen.getByLabelText("Dashboard name");
      expect(name).toHaveAttribute("placeholder", "예: ABC 버그 현황");
      expect(name).toHaveAccessibleDescription(/같은 Jira Project라도/);
      expect(screen.getByText(/JQL별로 추가하세요/)).toBeVisible();
      expect(screen.getByRole("button", { name: "Add Dashboard" })).toBeInTheDocument();
      expect(screen.getByText("At least 1 · 1 Dashboard")).toBeInTheDocument();
    });

    it("falls back to Item and '<label> 이름' when the guidance is not set", () => {
      show(guided({ itemLabel: "Board" }));
      expect(screen.getByLabelText("Board name")).toHaveAttribute("placeholder", "Board name");
      show(guided({}), {});
      expect(screen.getAllByLabelText("Item name").at(-1)).toHaveAttribute(
        "placeholder",
        "Item name",
      );
    });

    it("tells what is missing without particles, from minItems", () => {
      show(guided({ ...DASHBOARD, minItems: 2 }, []));
      expect(screen.getByText("No Dashboard yet")).toBeInTheDocument();
      expect(screen.getByText("Type a name above to add one")).toBeInTheDocument();
      expect(screen.getByText("Add at least 2 Dashboard")).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("has no shortage line when no Item is required", () => {
      show(guided({ ...DASHBOARD, minItems: 0 }, []));
      expect(screen.queryByText(/Add at least/)).not.toBeInTheDocument();
    });

    it("adds with Enter, but not while a Korean word is being composed", async () => {
      const { onSave } = show(guided(DASHBOARD));
      const name = screen.getByLabelText("Dashboard name");
      await userEvent.type(name, "버그");
      name.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, isComposing: true }),
      );
      expect(screen.queryByText("버그", { selector: "b" })).not.toBeInTheDocument();
      await userEvent.type(name, "{Enter}");
      expect(screen.getByText("버그", { selector: "b" })).toBeInTheDocument();
      expect(name).toHaveValue("");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      expect(onSave.mock.calls[0][0].itemsAdded).toEqual([{ sectionKey: "items", name: "버그" }]);
    });

    it("cannot add a blank name and says why a duplicate is not added", async () => {
      show(guided(DASHBOARD));
      const add = screen.getByRole("button", { name: "Add Dashboard" });
      expect(add).toBeDisabled();
      await userEvent.type(screen.getByLabelText("Dashboard name"), "   ");
      expect(add).toBeDisabled();
      await userEvent.clear(screen.getByLabelText("Dashboard name"));
      await userEvent.type(screen.getByLabelText("Dashboard name"), " CPU ");
      expect(screen.getByText("That name is already added. Enter a different one.")).toBeVisible();
      expect(add).toBeDisabled();
      expect(screen.getByLabelText("Dashboard name")).toHaveAttribute("aria-invalid", "true");
    });

    it("opens the new card and focuses its first Input", async () => {
      show(guided(DASHBOARD));
      await userEvent.type(screen.getByLabelText("Dashboard name"), "버그{Enter}");
      const card = screen.getByText("버그", { selector: "b" }).closest("[data-item]")!;
      expect(within(card as HTMLElement).getByRole("button", { expanded: true })).toBeVisible();
      expect(within(card as HTMLElement).getByLabelText(/Spec/)).toHaveFocus();
    });

    it("adds an Item in the preview without a sample Project", async () => {
      show(guided(DASHBOARD), { preview: true });
      await userEvent.type(screen.getByLabelText("Dashboard name"), "버그{Enter}");
      expect(screen.getByText("버그", { selector: "b" })).toBeInTheDocument();
    });
  });

  it("removes an Item", async () => {
    const { onSave } = show();
    await userEvent.click(screen.getByRole("button", { name: "Remove CPU" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      changes: [],
      itemsAdded: [],
      itemsRemoved: [{ sectionKey: "items", name: "CPU" }],
    });
  });

  it("has no save button as a preview", () => {
    show(FORM, { preview: true });
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });

  it("shows the reason a cell was refused", () => {
    show(FORM, { errors: [{ inputKey: "jira_key", item: null, reason: "REGEX_MISMATCH" }] });
    expect(screen.getByText("Invalid format")).toBeInTheDocument();
  });

  it("adds the server's detail to the reason, such as the Jira that failed", () => {
    show(FORM, {
      errors: [
        {
          inputKey: "jira_key",
          item: null,
          reason: "OPTIONS_UNAVAILABLE",
          detail: "DS Jira could not be reached: timed out",
        },
      ],
    });
    expect(
      screen.getByText("Couldn't check the options: DS Jira could not be reached: timed out"),
    ).toBeInTheDocument();
  });
});

// --- P5: queries and Actions run against the screen's current values ------------------------

const queryInput = (inputKey: string, type: "DROPDOWN" | "BUTTON", multi = false) => ({
  ...text(inputKey, inputKey === "mods" ? "담당 모듈" : "Power Domain"),
  type,
  attrs: [
    { key: "option_source", values: ["QUERY"] },
    { key: "option_query_id", values: ["8"] },
    ...(multi ? [{ key: "multi_yn", values: ["Y"] }] : []),
  ],
  dependsOn: ["jira_key"],
});

const checkbox = {
  ...text("perm_ok", "권한 확인"),
  type: "CHECKBOX" as const,
  attrs: [
    { key: "action_type", values: ["SQL"] },
    { key: "action_query_id", values: ["9"] },
  ],
  dependsOn: ["jira_key"],
};

const withCommon = (...inputs: FormInput[]): Form => ({
  ...FORM,
  sections: [{ ...FORM.sections[0], inputs: [text("jira_key", "Jira", true), ...inputs] }],
  items: [],
  values: [],
  missing: [],
});

function fakeRuntime(over: Partial<Runtime> = {}): Runtime {
  return {
    options: vi.fn(async () => ({
      options: [
        { value: "mod_core", label: "Core" },
        { value: "mod_l2", label: "L2" },
      ],
      truncated: false,
    })),
    action: vi.fn(async () => ({ status: "OK", message: "확인했습니다" })),
    candidates: vi.fn(async () => ({
      candidates: [
        { value: "CPU", label: "CPU cluster" },
        { value: "NPU", label: "NPU" },
      ],
      truncated: false,
    })),
    ...over,
  };
}

describe("InputForm runtime (P5)", () => {
  it("keeps a query option closed until the Input it reads is filled", async () => {
    const runtime = fakeRuntime();
    show(withCommon(queryInput("pd", "DROPDOWN")), { runtime });
    expect(screen.getByText("Enter Jira first")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    expect(screen.queryByText("Enter Jira first")).not.toBeInTheDocument();
  });

  it("lists a query Dropdown with the unsaved value and saves the pick", async () => {
    const runtime = fakeRuntime();
    const { onSave } = show(withCommon(queryInput("pd", "DROPDOWN")), { runtime });
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByLabelText(/Power Domain/));
    await userEvent.click(await screen.findByTitle("L2"));
    expect(runtime.options).toHaveBeenCalledWith("pd", null, {
      common: { jira_key: "DV-A" },
      item: {},
    });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      changes: [
        { inputKey: "jira_key", item: null, values: ["DV-A"] },
        { inputKey: "pd", item: null, values: ["mod_l2"] },
      ],
      itemsAdded: [],
      itemsRemoved: [],
    });
  });

  it("picks several values from a query Button", async () => {
    const runtime = fakeRuntime();
    const { onSave } = show(withCommon(queryInput("mods", "BUTTON", true)), { runtime });
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    const lookUp = screen.getByRole("button", { name: "Look up 담당 모듈" });
    await userEvent.click(lookUp);
    const dialog = await screen.findByRole("dialog", { name: "담당 모듈" });
    await userEvent.click(within(dialog).getByLabelText("Core"));
    await userEvent.click(within(dialog).getByLabelText("L2"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Select" }));
    // The chosen values are not listed beside the button; the dialog shows them.
    expect(lookUp.closest(".ant-space")).not.toHaveTextContent(/Core|L2/);
    await userEvent.click(lookUp);
    const again = await screen.findByRole("dialog", { name: "담당 모듈" });
    expect(within(again).getByLabelText("Core")).toBeChecked();
    expect(within(again).getByLabelText("L2")).toBeChecked();
    await userEvent.click(within(again).getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave.mock.calls[0][0].changes).toContainEqual({
      inputKey: "mods",
      item: null,
      values: ["mod_core", "mod_l2"],
    });
  });

  it("does not check a Checkbox whose Action fails, and says why", async () => {
    const runtime = fakeRuntime({
      action: vi.fn(async () => ({ status: "FAIL", message: "Jira Admin 권한 없음" })),
    });
    const { onDirtyChange } = show(withCommon(checkbox), { runtime });
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    onDirtyChange.mockClear();
    await userEvent.click(screen.getByRole("checkbox", { name: /권한 확인/ }));
    expect(await screen.findByText("Jira Admin 권한 없음")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /권한 확인/ })).not.toBeChecked();
    expect(runtime.action).toHaveBeenCalledWith("perm_ok", null, {
      common: { jira_key: "DV-A" },
      item: {},
    });
  });

  it("checks a Checkbox whose Action passes", async () => {
    const runtime = fakeRuntime();
    const { onSave } = show(withCommon(checkbox), { runtime });
    expect(screen.getByRole("checkbox", { name: /권한 확인/ })).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByRole("checkbox", { name: /권한 확인/ }));
    expect(await screen.findByRole("checkbox", { name: /권한 확인/ })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave.mock.calls[0][0].changes).toContainEqual({
      inputKey: "perm_ok",
      item: null,
      values: ["Y"],
    });
  });

  const blockForm: Form = {
    ...FORM,
    sections: [
      FORM.sections[0],
      {
        sectionKey: "blk",
        name: "Block별",
        subcatType: "BLOCK",
        minItems: 1,
        inputs: [text("spec", "Spec")],
      },
    ],
    items: [{ sectionKey: "blk", name: "GPU", inSourceList: false }],
    values: [],
  };

  it("picks Block Items from the list and flags one that left it", async () => {
    const runtime = fakeRuntime();
    const { onSave } = show(blockForm, { runtime });
    const gpu = screen.getByText("GPU").closest("[data-item]") as HTMLElement;
    expect(within(gpu).getByText("Not in list")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Item" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "+ Choose Block" }));
    const dialog = await screen.findByRole("dialog", { name: "Choose Block" });
    await userEvent.click(within(dialog).getByLabelText("CPU cluster"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    expect(runtime.candidates).toHaveBeenCalledWith("blk", {
      common: {},
      item: {},
    });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      changes: [],
      itemsAdded: [{ sectionKey: "blk", name: "CPU" }],
      itemsRemoved: [],
    });
  });

  it("starts from copied values, saved with the COPY source", async () => {
    const { onSave } = show(FORM, {
      copy: {
        changes: [{ inputKey: "jira_key", item: null, values: ["DV-C"], current: [] }],
        itemsAdded: [{ sectionKey: "items", name: "NPU" }],
        unmatchedItems: [],
        skipped: [],
      },
    });
    expect(screen.getByLabelText(/Jira/)).toHaveValue("DV-C");
    expect(screen.getByText("NPU")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      changes: [{ inputKey: "jira_key", item: null, values: ["DV-C"], source: "COPY" }],
      itemsAdded: [{ sectionKey: "items", name: "NPU" }],
      itemsRemoved: [],
    });
  });

  it("shows Link cells read-only with their predecessor cause, also per Item", async () => {
    const reuse = { mode: "LINK" as const, systemCode: "Z", systemName: "Zeta", inputKey: "o" };
    const form: Form = {
      ...FORM,
      sections: [
        { ...FORM.sections[0], inputs: [{ ...text("path", "경로", true), reuse }] },
        { ...FORM.sections[1], inputs: [{ ...text("spec", "Spec", true), reuse }] },
      ],
      values: [{ inputKey: "spec", item: "CPU", values: ["/cpu"], source: "LINK" }],
      missing: [
        { sectionKey: "common", inputKey: "path", item: null, cause: "PREDECESSOR", detail: null },
        { sectionKey: "items", inputKey: "spec", item: "CPU", cause: "PREDECESSOR", detail: null },
      ],
      linkIssues: [
        {
          inputKey: "path",
          item: null,
          detail: "PRED_EMPTY",
          predecessorSystemId: 9,
          predecessorRegistrationId: null,
        },
        {
          inputKey: "spec",
          item: "CPU",
          detail: "PRED_DEACTIVATED",
          predecessorSystemId: 9,
          predecessorRegistrationId: 20,
        },
      ],
    };
    show(form);
    expect(screen.getByLabelText(/경로/)).toHaveAttribute("readonly");
    expect(
      screen.getByText("Predecessor value missing · Fill it in the predecessor System"),
    ).toBeInTheDocument();
    // The CPU card counts its Link as missing although a copied value is kept.
    expect(screen.getByText("1 to fill")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /CPU/, expanded: false }));
    expect(screen.getByText("Predecessor deactivated · Link broken")).toBeInTheDocument();
  });

  describe("blocked Link exits and focus (spec.md → 막힌 Link 안내)", () => {
    const reuse = { mode: "LINK" as const, systemCode: "Z", systemName: "Zeta", inputKey: "o" };
    const linked: Form = {
      ...FORM,
      sections: [
        { ...FORM.sections[0], inputs: [{ ...text("path", "경로", true), reuse }] },
        { ...FORM.sections[1], inputs: [{ ...text("spec", "Spec", true), reuse }] },
      ],
      values: [],
    };
    const inRouter = (form: Form, extra: Partial<Parameters<typeof InputForm>[0]>) =>
      render(
        <MemoryRouter>
          <InputForm form={form} subcatTypes={SUBCATS} saving={false} onSave={vi.fn()} {...extra} />
        </MemoryRouter>,
      );

    it("opens the predecessor at its source field, or S4 when it is not registered", async () => {
      inRouter(
        {
          ...linked,
          linkIssues: [
            {
              inputKey: "path",
              item: null,
              detail: "PRED_EMPTY",
              predecessorSystemId: 9,
              predecessorRegistrationId: null,
            },
            {
              inputKey: "spec",
              item: "CPU",
              detail: "PRED_EMPTY",
              predecessorSystemId: 9,
              predecessorRegistrationId: 20,
            },
          ],
        },
        { linkExits: { projectId: 1, revisionId: 5 } },
      );
      expect(screen.getByRole("link", { name: "Add Zeta →" })).toHaveAttribute(
        "href",
        "/projects/1/systems/new?revision=5&system=9",
      );
      await userEvent.click(screen.getByRole("button", { name: /CPU/, expanded: false }));
      expect(screen.getByRole("link", { name: "Enter in Zeta →" })).toHaveAttribute(
        "href",
        "/registrations/20?focus=o&item=CPU",
      );
    });

    it("shows no exits without linkExits (S4 input step)", () => {
      inRouter(
        {
          ...linked,
          linkIssues: [
            {
              inputKey: "path",
              item: null,
              detail: "PRED_EMPTY",
              predecessorSystemId: 9,
              predecessorRegistrationId: 20,
            },
          ],
        },
        {},
      );
      expect(
        screen.getByText("Predecessor value missing · Fill it in the predecessor System"),
      ).toBeInTheDocument();
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
    });

    it("opens the focused Item and scrolls to the highlighted field", () => {
      const scroll = vi.fn();
      Element.prototype.scrollIntoView = scroll;
      show(FORM, { focus: { inputKey: "spec", item: "CPU" } });
      expect(screen.getByRole("button", { name: /CPU/, expanded: true })).toBeInTheDocument();
      const field = screen.getByLabelText(/Spec/).closest("[data-input]")!;
      expect(field).toHaveAttribute("data-focused", "true");
      expect(scroll).toHaveBeenCalledTimes(1);
    });

    it("focuses a common field and ignores the Item there", () => {
      Element.prototype.scrollIntoView = vi.fn();
      show(FORM, { focus: { inputKey: "memo", item: "CPU" } });
      const field = screen.getByLabelText(/메모/).closest("[data-input]")!;
      expect(field).toHaveAttribute("data-focused", "true");
      expect(screen.getByRole("button", { name: /CPU/, expanded: false })).toBeInTheDocument();
    });
  });
});

// --- P9zg: zones and the remaining counts of the last save (spec.md → 입력 폼) ----------------

describe("InputForm zones (P9zg)", () => {
  const grouped = (key: string, label: string, inputGroup: string, required = true) => ({
    ...text(key, label, required),
    inputGroup,
  });
  const ZONED: Form = {
    ...FORM,
    sections: [
      {
        ...FORM.sections[0],
        inputs: [
          text("jira_key", "Jira", true),
          grouped("reg_a", "Reg A", "Regression"),
          grouped("reg_b", "Reg B", "Regression"),
          grouped("env", "Env", "Environment"),
          grouped("note", "Note", "Notes", false),
        ],
      },
      { ...FORM.sections[1], minItems: 2 },
    ],
    values: [{ inputKey: "env", item: null, values: ["x"], source: "USER" }],
    missing: [
      { sectionKey: "common", inputKey: "jira_key", item: null, cause: "DIRECT", detail: null },
      { sectionKey: "common", inputKey: "reg_a", item: null, cause: "DIRECT", detail: null },
      { sectionKey: "common", inputKey: "reg_b", item: null, cause: "DIRECT", detail: null },
      { sectionKey: "items", inputKey: null, item: null, cause: "DIRECT", detail: "MIN_ITEMS" },
      { sectionKey: "items", inputKey: "spec", item: "CPU", cause: "DIRECT", detail: null },
    ],
  };
  const zone = (name: string) => screen.getByRole("group", { name });

  it("draws Common, the Input Groups, then the Item zones, with no description", () => {
    show(ZONED);
    expect(screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"))).toEqual([
      "Common",
      "Regression",
      "Environment",
      "Notes",
      "모듈별",
    ]);
    expect(within(zone("Regression")).getByLabelText(/Reg B/)).toBeInTheDocument();
    expect(screen.queryByText(/한 번 입력|Item마다 반복 입력/)).not.toBeInTheDocument();
  });

  it("hides a zone without Inputs", () => {
    show({
      ...ZONED,
      sections: [{ ...ZONED.sections[0], inputs: ZONED.sections[0].inputs.slice(1) }],
    });
    expect(screen.queryByRole("group", { name: "Common" })).not.toBeInTheDocument();
    expect(zone("Regression")).toBeInTheDocument();
  });

  it("keeps the plain list without Input Groups or Item Sections", () => {
    show({ ...FORM, sections: [FORM.sections[0]], items: [] });
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Jira/)).toBeInTheDocument();
  });

  it("counts the saved missing list per zone: N left, ✓, or nothing without required Inputs", () => {
    show(ZONED);
    expect(within(zone("Common")).getByText("1 required left")).toBeInTheDocument();
    expect(within(zone("Regression")).getByText("2 required left")).toBeInTheDocument();
    expect(
      within(zone("Environment")).getByLabelText("All required fields filled"),
    ).toBeInTheDocument();
    expect(within(zone("Notes")).queryByText(/required left/)).not.toBeInTheDocument();
    expect(
      within(zone("Notes")).queryByLabelText("All required fields filled"),
    ).not.toBeInTheDocument();
    // MIN_ITEMS counts the Items short (2 - 1) in the Item zone, plus CPU's empty Spec.
    expect(within(zone("모듈별")).getByText("2 required left")).toBeInTheDocument();
  });

  it("keeps the counts until the next save, whatever is typed", async () => {
    show(ZONED);
    await userEvent.type(screen.getByLabelText(/Reg A/), "v");
    expect(within(zone("Regression")).getByText("2 required left")).toBeInTheDocument();
  });

  it.each([
    ["the S4 input step", { ...ZONED, registration: null }, {}],
    [
      "a deactivated Registration",
      { ...ZONED, registration: { ...REG, status: "DEACTIVATED" } },
      {},
    ],
    ["the S8 preview", ZONED, { preview: true }],
  ])("hides the counts and Item card states on %s", (_, form, extra) => {
    show(form, extra);
    expect(screen.queryByText(/required left/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("All required fields filled")).not.toBeInTheDocument();
    expect(screen.queryByText(/\d to fill/)).not.toBeInTheDocument();
  });

  it("states an Item card from the saved missing list, not from what is typed", async () => {
    show(ZONED);
    const cpu = screen.getByText("CPU").closest("[data-item]") as HTMLElement;
    expect(within(cpu).getByText("1 to fill")).toBeInTheDocument();
    await userEvent.click(within(cpu).getByRole("button", { expanded: false }));
    await userEvent.type(within(cpu).getByLabelText(/Spec/), "x");
    expect(within(cpu).getByText("1 to fill")).toBeInTheDocument();
  });

  it("shows no state on an Item card not saved yet", async () => {
    show(ZONED);
    await userEvent.type(screen.getByLabelText("Item name"), "GPU");
    await userEvent.click(screen.getByRole("button", { name: "Add Item" }));
    const gpu = screen.getByText("GPU").closest("[data-item]") as HTMLElement;
    expect(within(gpu).queryByText(/\d to fill|^Done$/)).not.toBeInTheDocument();
  });

  describe("form sheet (P9zm)", () => {
    const sheet = () => document.querySelector(".reg-form-sheet") as HTMLElement;
    const fieldLists = () =>
      [...sheet().querySelectorAll("[data-input]")].map((f) => f.parentElement!);

    it("draws the zones and the save row inside one sheet", () => {
      show(ZONED, { extraActions: <button>Enter later</button> });
      expect(sheet()).toContainElement(zone("Common"));
      expect(sheet()).toContainElement(zone("모듈별"));
      expect(sheet()).toContainElement(screen.getByRole("button", { name: "Enter later" }));
      expect(sheet()).toContainElement(screen.getByRole("button", { name: /Saved ✓/ }));
    });

    it("stacks the Inputs in one column in a zone and in an opened Item", async () => {
      show(ZONED);
      const cpu = screen.getByText("CPU").closest("[data-item]") as HTMLElement;
      await userEvent.click(within(cpu).getByRole("button", { expanded: false }));
      expect(within(cpu).getByLabelText(/Spec/)).toBeInTheDocument();
      expect(fieldLists().length).toBeGreaterThan(0);
      for (const list of fieldLists()) {
        expect(list).toHaveClass("reg-form-fields");
        expect(list.style.gridTemplateColumns).toBe("");
      }
    });

    it("stacks the plain list in one column in the sheet too", () => {
      show({ ...FORM, sections: [FORM.sections[0]], items: [] });
      expect(sheet()).toContainElement(screen.getByLabelText(/Jira/));
      for (const list of fieldLists()) expect(list).toHaveClass("reg-form-fields");
    });
  });

  it("has no definition move controls in the PM preview", () => {
    show(ZONED, { preview: true });
    expect(within(zone("Common")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(zone("모듈별")).queryByRole("button", { name: /위로|아래로/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /위로|아래로/ })).not.toBeInTheDocument();
  });

  it("has no Input Group move buttons on the PM screen", () => {
    show(ZONED);
    expect(screen.queryByRole("button", { name: /위로|아래로/ })).not.toBeInTheDocument();
  });
});

// P9zze (ADR-0040): the form's own words are in English (S5, the S4 input step and the S8
// preview share it). Data keeps its own language: the ADMIN's Section names and labels.
describe("InputForm in English (P9zze)", () => {
  const DATA = ["공통", "모듈별", "메모", "Block별"];
  const MIXED: Form = {
    ...FORM,
    sections: [
      {
        ...FORM.sections[0],
        inputs: [
          text("jira_key", "Jira", true),
          { ...text("env", "Env", true), inputGroup: "Env" },
        ],
      },
      { ...FORM.sections[1], minItems: 2 },
      {
        sectionKey: "blk",
        name: "Block별",
        subcatType: "BLOCK",
        minItems: 0,
        inputs: [text("b", "B")],
      },
      {
        sectionKey: "none",
        name: "Board",
        subcatType: "UD",
        minItems: 1,
        inputs: [text("n", "N")],
      },
    ],
    items: [...FORM.items, { sectionKey: "blk", name: "GPU", inSourceList: false }],
    values: [{ inputKey: "env", item: null, values: ["x"], source: "USER" }],
    missing: [
      { sectionKey: "common", inputKey: "jira_key", item: null, cause: "DIRECT", detail: null },
      { sectionKey: "items", inputKey: "spec", item: "CPU", cause: "DIRECT", detail: null },
    ],
  };

  it("shows no Korean in zones, Item cards, the add area and its errors", async () => {
    show(MIXED, { runtime: fakeRuntime() });
    expect(hangulIn(document.body, DATA)).toEqual([]);
    const name = screen.getAllByLabelText("Item name")[0];
    await userEvent.type(name, "CPU{Enter}");
    await screen.findByText("That name is already added. Enter a different one.");
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });

  it("shows no Korean in the Block picker", async () => {
    show(MIXED, { runtime: fakeRuntime() });
    await userEvent.click(screen.getByRole("button", { name: "+ Choose Block" }));
    await screen.findByLabelText("CPU cluster");
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });

  it("shows no Korean for a System without Inputs", () => {
    show({ ...FORM, sections: [], items: [], values: [], missing: [] });
    expect(screen.getByText(/This System has no inputs/)).toBeInTheDocument();
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });
});

// spec.md → 옵션 API, 입력 폼 → 목록에서 고르는 칸 (P9zzh)
describe("InputForm option APIs", () => {
  const apiInput = {
    ...text("proj", "Jira Project"),
    type: "DROPDOWN" as const,
    attrs: [
      { key: "option_source", values: ["API"] },
      { key: "option_api_key", values: ["jira_projects"] },
      { key: "option_api_param.jira", values: ["{{in.jira_key}}"] },
    ],
    dependsOn: ["jira_key"],
  };

  it("lists an option API field with the unsaved value it reads", async () => {
    const runtime = fakeRuntime();
    show(withCommon(apiInput), { runtime });
    expect(screen.getByText("Enter Jira first")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: /^Jira/ }), "JIRA_A");
    await userEvent.click(screen.getByLabelText(/Jira Project/));
    expect(await screen.findByTitle("L2")).toBeInTheDocument();
    expect(runtime.options).toHaveBeenCalledWith("proj", null, {
      common: { jira_key: "JIRA_A" },
      item: {},
    });
  });
});
