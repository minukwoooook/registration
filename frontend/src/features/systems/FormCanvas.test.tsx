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
    expect(zone("Dashboards").getByLabelText("Dashboard 이름")).toBeDisabled();
    expect(zone("Dashboards").getByRole("button", { name: "Dashboard 추가" })).toBeDisabled();
    expect(zone("Dashboards").getByText("JQL별로 추가하세요.")).toBeInTheDocument();
    expect(zone("Block별").queryByText(/이름$/)).not.toBeInTheDocument();
  });

  it("heads zones by name only, with one set of Inputs per Item zone and no Keys", () => {
    setup();
    expect(zone("Common").queryByText(/한 번 입력/)).not.toBeInTheDocument();
    expect(zone("Block별").queryByText(/Item마다 입력/)).not.toBeInTheDocument();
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

  it("shows inert type shapes, required, description and Link source", () => {
    const inputs = ["TEXT", "DROPDOWN", "BUTTON", "CHECKBOX"].map((type, n) => ({
      ...text(`key_${n}`, `Label ${n}`),
      type: type as InputDef["type"],
      required: true,
      description: `Help ${n}`,
      ...(n === 0 ? { reuse: { mode: "LINK" as const, systemCode: "SRC", inputKey: "out" } } : {}),
    }));
    setup({ state: fromDefinition({ sections: [commonSection(...inputs)] }) });
    for (const [n, input] of inputs.entries()) {
      const row = screen.getByRole("button", { name: input.label });
      expect(within(row).getByText(input.type)).toBeInTheDocument();
      expect(within(row).getByText("*")).toBeInTheDocument();
      expect(within(row).getByText(`Help ${n}`)).toBeInTheDocument();
      expect(row.querySelector(`[data-input-type="${input.type}"]`)).toBeInTheDocument();
      expect(row.querySelector("input, select, textarea, button")).toBeNull();
    }
    expect(screen.getByText("SRC에서 연결 · 읽기 전용")).toBeInTheDocument();
  });

  it("has only the first-Input entry in empty zones, and keeps empty Common", async () => {
    const p = setup({ state: addGroup(fromDefinition({ sections: [commonSection()] }), "Empty") });
    expect(screen.getAllByText("아직 Input이 없습니다")).toHaveLength(2);
    await userEvent.click(zone("Empty").getByRole("button", { name: "첫 Input 추가" }));
    expect(p.onAddInput).toHaveBeenCalledWith(p.state[0].uid, "Empty");
    expect(screen.queryByRole("button", { name: "Input Group 추가" })).not.toBeInTheDocument();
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

  it("draws the zones in the PM's form sheet, with the shortcuts outside it (P9zm)", () => {
    setup({ state: grouped });
    const sheet = document.querySelector(".reg-form-sheet") as HTMLElement;
    for (const name of ["Common", "Env", "Reg", "Block별"])
      expect(sheet).toContainElement(screen.getByRole("group", { name }));
    expect(sheet).not.toContainElement(screen.getByRole("navigation", { name: "Group 바로가기" }));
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
    expect(within(screen.getByRole("button", { name: "A" })).getByText("오류")).toBeInTheDocument();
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
        "다른 구역으로 옮길 수 없습니다",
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
