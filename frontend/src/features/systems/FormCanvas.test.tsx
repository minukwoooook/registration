import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InputDef } from "../../api/types";
import { FormCanvas } from "./FormCanvas";
import { addGroup, fromDefinition, groupNodeId } from "./definitionModel";

// jsdom has no overlay layout. Keep the real sensors and drop measuring; the visual
// clone is checked in Chromium so it cannot replace the active node with a zero rect here.
vi.mock("@dnd-kit/core", async (original) => ({
  ...(await original<typeof import("@dnd-kit/core")>()),
  DragOverlay: () => null,
}));

const text = (inputKey: string, label: string, inputGroup?: string): InputDef => ({
  inputKey,
  type: "TEXT",
  label,
  required: false,
  attrs: [],
  options: [],
  ...(inputGroup ? { inputGroup } : {}),
});
const commonSection = (...inputs: InputDef[]) => ({
  sectionKey: "common",
  name: "Common",
  subcatType: null,
  minItems: 0,
  inputs,
});
const blockSection = (sectionKey: string, name: string, ...inputs: InputDef[]) => ({
  sectionKey,
  name,
  subcatType: "BLOCK",
  minItems: 1,
  inputs,
});
const state = fromDefinition({
  sections: [commonSection(text("jira_key", "Jira Key")), blockSection("blk", "Block별")],
});
const grouped = fromDefinition({
  sections: [
    commonSection(
      text("a", "A"),
      text("b", "B", "Env"),
      text("c", "C", "Env"),
      text("d", "D", "Reg"),
    ),
    blockSection("blk", "Block별", text("x", "X")),
    blockSection("blk2", "Block 2"),
  ],
});

function setup(over: Partial<Parameters<typeof FormCanvas>[0]> = {}) {
  const props = {
    state,
    selected: null,
    onSelect: vi.fn(),
    readOnly: false,
    errorKeys: new Set<string>(),
    onAddInput: vi.fn(),
    onMove: vi.fn(),
    onMoveGroup: vi.fn(),
    onRemove: vi.fn(),
    onRemoveGroup: vi.fn(),
    onReorder: vi.fn(),
    ...over,
  };
  render(<FormCanvas {...props} />);
  return props;
}
const zone = (name: string) => within(screen.getByRole("group", { name }));
async function menu(label: string, action: string) {
  await userEvent.click(screen.getByRole("button", { name: `${label} 더보기` }));
  const menus = await screen.findAllByRole("menu");
  const opened =
    menus.find((menu) => !menu.closest(".ant-dropdown-hidden, .ant-slide-up-leave")) ??
    menus.at(-1)!;
  return within(opened).findByRole("menuitem", { name: action });
}
afterEach(() => vi.restoreAllMocks());

describe("FormCanvas", () => {
  it("draws the PM's add area, disabled, above a User Defined zone's Inputs (P9zq)", () => {
    const ud = {
      ...blockSection("ud", "Dashboards", text("jql", "JQL")),
      subcatType: "USER_DEFINED",
      itemLabel: "Dashboard",
      itemDescription: "JQL별로 추가하세요.",
    };
    setup({
      state: fromDefinition({ sections: [commonSection(), ud, blockSection("blk", "Block별")] }),
      userDefinedTypes: ["USER_DEFINED"],
    });
    expect(zone("Dashboards").getByLabelText("Dashboard name")).toBeDisabled();
    expect(zone("Dashboards").getByRole("button", { name: "Add Dashboard" })).toBeDisabled();
    expect(zone("Dashboards").getByText("JQL별로 추가하세요.")).toBeInTheDocument();
    expect(zone("Block별").queryByText(/이름$/)).not.toBeInTheDocument();
  });

  it("heads each zone with its kind and count, with one set of Inputs per Item zone and no Keys", () => {
    setup({ state: grouped });
    expect(zone("Common").getByText("별도 Group에 속하지 않은 Input")).toBeInTheDocument();
    expect(zone("Env").getByText("Input Group · 아래 정보를 한 번 입력")).toBeInTheDocument();
    expect(zone("Env").getByText("2개")).toBeInTheDocument();
    expect(
      zone("Block별").getByText("Item별 Input Group · 사용자가 이름 붙인 Item마다 입력"),
    ).toBeInTheDocument();
    expect(zone("Block별").getByText("1개")).toBeInTheDocument();
  });

  it("names each Input once and shows no Keys", () => {
    setup();
    expect(screen.getAllByText("Jira Key")).toHaveLength(1);
    expect(screen.getByTitle("Jira Key")).toHaveTextContent("Jira Key");
    expect(screen.queryByText("jira_key")).not.toBeInTheDocument();
  });

  it("keeps selection separate from handles and menus, with keyboard selection", async () => {
    const p = setup({ selected: state[0].inputs[0].uid });
    const select = screen.getByRole("button", { name: "Jira Key", pressed: true });
    select.focus();
    await userEvent.keyboard("{Enter}");
    expect(p.onSelect).toHaveBeenCalledWith(state[0].inputs[0].uid);
    expect(select.querySelector("button, input, select")).toBeNull();
    vi.mocked(p.onSelect).mockClear();
    await userEvent.click(await menu("Jira Key", "삭제"));
    expect(p.onRemove).toHaveBeenCalledWith(state[0].inputs[0].uid);
    expect(p.onSelect).not.toHaveBeenCalled();
  });

  it("draws each Input as a settings card, not as an input shape (P9zw)", () => {
    const types = { TEXT: "Text", DROPDOWN: "Dropdown", BUTTON: "Button", CHECKBOX: "Checkbox" };
    const inputs = Object.keys(types).map((type, n) => ({
      ...text(`key_${n}`, `Label ${n}`),
      type: type as InputDef["type"],
      required: n === 0,
      description: `Help ${n}`,
      ...(n === 0 ? { reuse: { mode: "LINK" as const, systemCode: "SRC", inputKey: "out" } } : {}),
    }));
    const s = fromDefinition({ sections: [commonSection(...inputs)] });
    setup({ state: s, typeNames: types, selected: s[0].inputs[1].uid });
    const card = (n: number) => within(screen.getByRole("button", { name: `Label ${n}` }));
    expect(card(0).getByText("Text · 직접 적는 짧은 텍스트")).toBeInTheDocument();
    expect(card(1).getByText("Dropdown · 목록에서 하나 선택")).toBeInTheDocument();
    expect(card(2).getByText("Button · 선택지를 버튼으로 표시")).toBeInTheDocument();
    expect(card(3).getByText("Checkbox · 확인 여부를 체크")).toBeInTheDocument();
    expect(card(0).getByText("필수 입력")).toBeInTheDocument();
    expect(card(1).queryByText("필수 입력")).not.toBeInTheDocument();
    expect(card(0).getByText("설정하기")).toBeInTheDocument();
    expect(card(1).getByText("설정 중")).toBeInTheDocument();
    expect(card(0).getByText("텍스트 직접 입력")).toBeInTheDocument();
    expect(card(1).getByText("선택지 설정 필요")).toBeInTheDocument();
    expect(card(3).getByText("확인 여부만 입력")).toBeInTheDocument();
    expect(card(0).getByText("Linked from SRC · read-only")).toBeInTheDocument();
    for (const n of [0, 1, 2, 3]) {
      const row = screen.getByRole("button", { name: `Label ${n}` });
      expect(row.querySelector("[data-input-type], input, select, textarea, button")).toBeNull();
      expect(card(n).queryByText(`Help ${n}`)).not.toBeInTheDocument();
    }
  });

  it("names a multi-select Button and tags a query and a default", () => {
    const button: InputDef = {
      ...text("env", "Env"),
      type: "BUTTON",
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "multi_yn", values: ["Y"] },
        { key: "default_source", values: ["STATIC"] },
        { key: "default_value", values: ["prd"] },
      ],
      options: [
        { value: "dev", label: "개발" },
        { value: "prd", label: "운영" },
      ],
    };
    const query: InputDef = {
      ...text("team", "Team"),
      type: "DROPDOWN",
      attrs: [
        { key: "option_source", values: ["QUERY"] },
        { key: "option_query_id", values: ["7"] },
      ],
    };
    setup({
      state: fromDefinition({ sections: [commonSection(button, query)] }),
      typeNames: { BUTTON: "Button", DROPDOWN: "Dropdown" },
    });
    const env = within(screen.getByRole("button", { name: "Env" }));
    expect(env.getByText("Button · 여러 개 선택")).toBeInTheDocument();
    expect(env.getByText("개발 · 운영")).toBeInTheDocument();
    expect(env.getByText("기본값 운영")).toBeInTheDocument();
    const team = within(screen.getByRole("button", { name: "Team" }));
    expect(team.getByText("조회 쿼리")).toBeInTheDocument();
    expect(team.getByText("선택지를 쿼리로 가져옴")).toBeInTheDocument();
  });

  it("names a multi-select Dropdown (P9zzi)", () => {
    const dd = (key: string, label: string, multi: string): InputDef => ({
      ...text(key, label),
      type: "DROPDOWN",
      attrs: [
        { key: "option_source", values: ["STATIC"] },
        { key: "multi_yn", values: [multi] },
      ],
      options: [{ value: "a", label: "A" }],
    });
    setup({
      state: fromDefinition({
        sections: [commonSection(dd("tags", "Tags", "Y"), dd("pick", "Pick", "N"))],
      }),
      typeNames: { DROPDOWN: "Dropdown" },
    });
    const tags = within(screen.getByRole("button", { name: "Tags" }));
    expect(tags.getByText("Dropdown · 목록에서 여러 개 선택")).toBeInTheDocument();
    const pick = within(screen.getByRole("button", { name: "Pick" }));
    expect(pick.getByText("Dropdown · 목록에서 하나 선택")).toBeInTheDocument();
  });

  it("says what an empty zone takes, and keeps empty Common as a place to drop", async () => {
    const p = setup({
      state: addGroup(
        fromDefinition({ sections: [commonSection(), blockSection("blk", "Block별")] }),
        "Empty",
      ),
    });
    expect(
      zone("Common").getByText("Group에 속하지 않을 Input을 여기에 놓으세요."),
    ).toBeInTheDocument();
    expect(zone("Empty").getByText("아직 Input이 없습니다")).toBeInTheDocument();
    expect(
      zone("Empty").getByText("기존 Input을 여기에 끌어 놓거나, 아래에서 새로 추가하세요."),
    ).toBeInTheDocument();
    expect(zone("Empty").getByText("Input이 없는 Group은 저장되지 않습니다")).toBeInTheDocument();
    expect(
      zone("Block별").getByText("이 Group에서 Item마다 받을 Input을 새로 추가하세요."),
    ).toBeInTheDocument();
    expect(zone("Common").queryByRole("button", { name: /Input 추가/ })).not.toBeInTheDocument();
    await userEvent.click(zone("Empty").getByRole("button", { name: "이 Group에 Input 추가" }));
    expect(p.onAddInput).toHaveBeenCalledWith(p.state[0].uid, "Empty");
    await userEvent.click(zone("Block별").getByRole("button", { name: "이 Group에 Input 추가" }));
    expect(p.onAddInput).toHaveBeenLastCalledWith(p.state[1].uid, undefined);
  });

  it("asks what to collect on an empty form, with first-Input and Group buttons", async () => {
    const onAddGroup = vi.fn();
    const p = setup({ state: fromDefinition({ sections: [commonSection()] }), onAddGroup });
    expect(screen.getByText("사용자에게 어떤 정보를 받을까요?")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Input을 추가하거나 Group을 먼저 만들어 보세요. Input은 나중에 드래그해서 Group으로 옮길 수 있어요.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "첫 Input 추가" }));
    expect(p.onAddInput).toHaveBeenCalledWith(p.state[0].uid, undefined);
    await userEvent.click(screen.getByRole("button", { name: "Group 먼저 만들기" }));
    expect(onAddGroup).toHaveBeenCalled();
  });

  it("has no buttons on an empty read-only form", () => {
    setup({ state: fromDefinition({ sections: [commonSection()] }), readOnly: true });
    expect(screen.getByText("사용자에게 어떤 정보를 받을까요?")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("ends a Group with its add link even when it has Inputs, and selects it from its head", async () => {
    const p = setup({ state: grouped });
    expect(zone("Env").getByRole("button", { name: "이 Group에 Input 추가" })).toBeInTheDocument();
    await userEvent.click(zone("Env").getByRole("button", { name: "Env" }));
    expect(p.onSelect).toHaveBeenCalledWith(groupNodeId("Env"));
    // No separate pencil: the head does the same (2026-11-13).
    expect(screen.queryByRole("button", { name: /Group 설정/ })).not.toBeInTheDocument();
  });

  it("has no zone headers for a plain common list and no add button in a nonempty zone", () => {
    setup({ state: [state[0]] });
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Input 추가/ })).not.toBeInTheDocument();
  });

  it("jumps to and selects a zone without filtering, and orders zone kinds", async () => {
    const scroll = vi.fn();
    const p = setup({ state: addGroup(grouped, "QA"), selected: groupNodeId("Env") });
    screen
      .getByRole("group", { name: "Block별" })
      .closest<HTMLElement>("[data-zone-uid]")!.scrollIntoView = scroll;
    const nav = within(screen.getByRole("navigation", { name: "Group 바로가기" }));
    expect(nav.getByRole("button", { name: "Env Input 2개", pressed: true })).toBeInTheDocument();
    await userEvent.click(nav.getByRole("button", { name: "Block별 Input 1개" }));
    expect(p.onSelect).toHaveBeenLastCalledWith(grouped[1].uid);
    expect(scroll).toHaveBeenCalledWith({ block: "start", behavior: "smooth" });
    expect(screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"))).toEqual([
      "Common",
      "Env",
      "Reg",
      "QA",
      "Block별",
      "Block 2",
    ]);
  });

  it("draws settings cards, not the PM's form sheet (P9zw replaces P9zm here)", () => {
    setup({ state: grouped });
    expect(document.querySelector(".reg-form-sheet")).toBeNull();
    expect(zone("Env").getByRole("button", { name: "B" })).toBeInTheDocument();
  });

  it("disables boundary menu moves and moves only inside the zone", async () => {
    const p = setup({ state: grouped });
    expect(await menu("A", "위로")).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("button", { name: "A 더보기" }));
    expect(await menu("C", "아래로")).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("button", { name: "C 더보기" }));
    const up = await menu("C", "위로");
    await waitFor(
      async () => {
        await userEvent.click(up);
      },
      { timeout: 5000 },
    );
    expect(p.onMove).toHaveBeenCalledWith(grouped[0].inputs[2].uid, -1);
    expect(screen.queryByRole("button", { name: "c 위로" })).not.toBeInTheDocument();
  });

  it("moves and removes Group heads by their visible names; Common has no handle or menu", async () => {
    const p = setup({ state: grouped });
    await userEvent.click(await menu("Reg", "위로"));
    expect(p.onMoveGroup).toHaveBeenCalledWith("Reg", -1);
    await userEvent.click(await menu("Env", "삭제"));
    expect(p.onRemoveGroup).toHaveBeenCalledWith("Env");
    await userEvent.click(await menu("Block별", "삭제"));
    expect(p.onRemove).toHaveBeenCalledWith(grouped[1].uid);
    expect(screen.queryByRole("button", { name: "Common 옮기기" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Common 더보기" })).not.toBeInTheDocument();
  });

  it("moves the selected Input with Alt+arrows without selecting another Input", async () => {
    const p = setup({ state: grouped, selected: grouped[0].inputs[2].uid });
    screen.getByRole("button", { name: "C", pressed: true }).focus();
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");
    expect(p.onMove).toHaveBeenCalledWith(grouped[0].inputs[2].uid, -1);
    expect(p.onSelect).not.toHaveBeenCalled();
  });

  it("has no handles, menus or add buttons when read-only and marks violations", () => {
    setup({ state: grouped, readOnly: true, errorKeys: new Set(["a"]) });
    expect(
      screen.queryByRole("button", { name: /옮기기|더보기|Input 추가/ }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("button", { name: "A" })).getByText("설정 확인 필요"),
    ).toBeInTheDocument();
  });

  function measureTargets() {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const targets = [...document.querySelectorAll("[data-dnd-id]")];
      const active = document.querySelector(
        '[data-dnd-id]:has(button[aria-roledescription="draggable"][aria-pressed="true"])',
      );
      const node = this.querySelector(".reg-canvas-drag-overlay")
        ? active
        : this.closest("[data-dnd-id]");
      const at = targets.indexOf(node ?? this);
      return {
        top: Math.max(0, at) * 80,
        left: 0,
        right: 300,
        bottom: Math.max(0, at) * 80 + 64,
        width: 300,
        height: 64,
        x: 0,
        y: Math.max(0, at) * 80,
        toJSON() {},
      };
    });
  }

  it("uses KeyboardSensor to move a common Input into an empty Input Group", async () => {
    measureTargets();
    const s = addGroup(fromDefinition({ sections: [commonSection(text("a", "A"))] }), "Empty");
    const p = setup({ state: s });
    screen.getByRole("button", { name: "A 옮기기" }).focus();
    await userEvent.keyboard(" ");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "A 옮기기" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(document.querySelector(`[data-drop-end="${s[0].uid}"]`)).toHaveClass(
        "reg-canvas-drop-over",
      ),
    );
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(screen.getByRole("status", { name: "이동 안내" })).toHaveTextContent(
        "Empty의 1번째 위치",
      ),
    );
    await userEvent.keyboard(" ");
    await waitFor(() => expect(p.onReorder).toHaveBeenCalled());
    expect(vi.mocked(p.onReorder).mock.calls.at(-1)![0][0].inputs[0].inputGroup).toBe("Empty");
    expect(screen.getByRole("status", { name: "이동 안내" })).toHaveTextContent(
      "A · Empty의 1번째로 이동했어요.",
    );
  });

  it("says why a common Input cannot go into an Item별 Input Group", async () => {
    measureTargets();
    const s = fromDefinition({
      sections: [commonSection(text("a", "A")), blockSection("blk", "Block", text("path", "Path"))],
    });
    const p = setup({ state: s });
    screen.getByRole("button", { name: "A 옮기기" }).focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    await waitFor(() =>
      expect(screen.getByRole("status", { name: "이동 안내" })).toHaveTextContent(
        "Item별 Input Group에는 기존 Input을 옮길 수 없습니다. 이 Group에서 새 Input을 추가하세요.",
      ),
    );
    await userEvent.keyboard(" ");
    expect(p.onReorder).not.toHaveBeenCalled();
  });

  it("rejects a keyboard drop across Sections and Escape never changes state", async () => {
    measureTargets();
    const s = fromDefinition({
      sections: [commonSection(), blockSection("blk", "Block", text("path", "Path"))],
    });
    const p = setup({ state: s });
    screen.getByRole("button", { name: "Path 옮기기" }).focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}");
    await waitFor(() =>
      expect(screen.getByRole("status", { name: "이동 안내" })).toHaveTextContent(
        "Item별 Input은 같은 Group 안에서만 순서를 바꿀 수 있습니다.",
      ),
    );
    await userEvent.keyboard(" ");
    expect(p.onReorder).not.toHaveBeenCalled();
    screen.getByRole("button", { name: "Path 옮기기" }).focus();
    await userEvent.keyboard(" {ArrowUp}{Escape}");
    expect(p.onReorder).not.toHaveBeenCalled();
  });

  it("announces the actual resulting position when moving to the end of its own zone", async () => {
    measureTargets();
    const s = fromDefinition({ sections: [commonSection(text("a", "A"), text("b", "B"))] });
    const p = setup({ state: s });
    screen.getByRole("button", { name: "A 옮기기" }).focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "B" }).closest("[data-node]")).toHaveClass(
        "reg-canvas-drop-over",
      ),
    );
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(document.querySelector("[data-drop-end]")).toHaveClass("reg-canvas-drop-over"),
    );
    expect(screen.getByRole("status", { name: "이동 안내" })).toHaveTextContent(
      "Common의 2번째 위치",
    );
    await userEvent.keyboard(" ");
    expect(vi.mocked(p.onReorder).mock.calls.at(-1)![0][0].inputs).toMatchObject([
      { inputKey: "b" },
      { inputKey: "a" },
    ]);
  });
});
