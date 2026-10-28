import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { InputDef, SubcatType } from "../../api/types";
import { FormCanvas } from "./FormCanvas";
import { addGroup, fromDefinition, groupNodeId } from "./definitionModel";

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
const SUBCATS = [{ typeCode: "BLOCK", typeName: "Block" }] as SubcatType[];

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
    subcatTypes: SUBCATS,
    onAddSection: vi.fn(),
    onAddGroup: vi.fn(),
    onAddInput: vi.fn(),
    onMove: vi.fn(),
    onMoveGroup: vi.fn(),
    onRemove: vi.fn(),
    onRemoveGroup: vi.fn(),
    ...over,
  };
  render(<FormCanvas {...props} />);
  return props;
}
const zone = (name: string) => within(screen.getByRole("group", { name }));

describe("FormCanvas", () => {
  it("distinguishes once-only and per-Item zones, showing one set of Inputs", () => {
    setup();
    expect(zone("Common").getByText("Jira Key")).toBeInTheDocument();
    expect(zone("Common").getByText("한 번 입력")).toBeInTheDocument();
    expect(zone("Block별").getByText("Item마다 입력 · Block")).toBeInTheDocument();
    expect(screen.getAllByText("Jira Key")).toHaveLength(1);
  });

  it("keeps full labels as titles, but hides Input Keys from the form", () => {
    setup();
    for (const name of ["Jira Key", "Block별"])
      expect(screen.getByTitle(name)).toHaveTextContent(name);
    expect(screen.queryByText("jira_key")).not.toBeInTheDocument();
  });

  it("selects an item on click", async () => {
    const p = setup();
    await userEvent.click(screen.getByText("Jira Key"));
    expect(p.onSelect).toHaveBeenCalledWith(state[0].inputs[0].uid);
  });

  it("selects with the keyboard and separates selection from move/delete buttons", async () => {
    const p = setup({ selected: state[0].inputs[0].uid });
    const select = screen.getByRole("button", { name: "Jira Key", pressed: true });
    select.focus();
    await userEvent.keyboard("{Enter}");
    expect(p.onSelect).toHaveBeenCalledWith(state[0].inputs[0].uid);
    expect(select.querySelector("button, input, select")).toBeNull();
    vi.mocked(p.onSelect).mockClear();
    await userEvent.click(screen.getByRole("button", { name: "jira_key 삭제" }));
    expect(p.onRemove).toHaveBeenCalledWith(state[0].inputs[0].uid);
    expect(p.onSelect).not.toHaveBeenCalled();
  });

  it("shows inert type shapes, required, description and Link source without editing values", () => {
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

  it("keeps empty Common when there are groups and explains an empty definition", () => {
    setup({ state: addGroup(fromDefinition({ sections: [commonSection()] }), "Empty") });
    expect(screen.getByRole("group", { name: "Common" })).toBeInTheDocument();
    expect(screen.getByText("아직 Input이 없습니다")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Input 추가" })).toBeInTheDocument();
  });

  it("without Input Groups or Item groups lists the common inputs with no zones", async () => {
    const commonOnly = [state[0]];
    const p = setup({ state: commonOnly });
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Group 바로가기" })).not.toBeInTheDocument();
    expect(screen.getByText("Jira Key")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Input 추가" }));
    expect(p.onAddInput).toHaveBeenCalledWith(commonOnly[0].uid, undefined);
    await userEvent.click(screen.getByRole("button", { name: "Input Group 추가" }));
    expect(p.onAddGroup).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Item별 Input Group 추가" }));
    expect(p.onAddSection).toHaveBeenCalled();
  });

  it("jumps to and selects a zone without filtering the other zones", async () => {
    const scroll = vi.fn();
    const p = setup({ state: grouped, selected: groupNodeId("Env") });
    screen.getByRole("group", { name: "Block별" }).parentElement!.scrollIntoView = scroll;
    const nav = within(screen.getByRole("navigation", { name: "Group 바로가기" }));
    expect(nav.getByRole("button", { name: "Env Input 2개", pressed: true })).toBeInTheDocument();
    await userEvent.click(nav.getByRole("button", { name: "Block별 Input 1개" }));
    expect(p.onSelect).toHaveBeenLastCalledWith(grouped[1].uid);
    expect(scroll).toHaveBeenCalledWith({ block: "start", behavior: "smooth" });
    expect(screen.getAllByRole("group")).toHaveLength(5);
  });

  it("explains the two add buttons", () => {
    setup();
    expect(
      screen.getByText("Input을 Group으로 묶어서 보여주고 싶을 때 추가하세요"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("사전 정의된 Item마다 같은 Input들을 입력받도록 할 때 추가하세요"),
    ).toBeInTheDocument();
  });

  it("orders Common, the Input Groups, then the Item zones; an empty one stays in the tree", () => {
    setup({ state: addGroup(grouped, "QA") });
    expect(screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"))).toEqual([
      "Common",
      "Env",
      "Reg",
      "QA",
      "Block별",
      "Block 2",
    ]);
    expect(zone("Env").getAllByText(/^[BC]$/)).toHaveLength(2);
  });

  it("adds an Input into the zone whose button is pressed", async () => {
    const p = setup({ state: grouped });
    await userEvent.click(screen.getByRole("button", { name: "Common에 Input 추가" }));
    expect(p.onAddInput).toHaveBeenLastCalledWith(grouped[0].uid, undefined);
    await userEvent.click(screen.getByRole("button", { name: "Env에 Input 추가" }));
    expect(p.onAddInput).toHaveBeenLastCalledWith(grouped[0].uid, "Env");
    await userEvent.click(screen.getByRole("button", { name: "blk에 Input 추가" }));
    expect(p.onAddInput).toHaveBeenLastCalledWith(grouped[1].uid, undefined);
  });

  it("selects an Input Group by its head and Common by its head", async () => {
    const p = setup({ state: grouped });
    await userEvent.click(zone("Env").getByText("Env"));
    expect(p.onSelect).toHaveBeenLastCalledWith(groupNodeId("Env"));
    await userEvent.click(zone("Common").getByText("Common"));
    expect(p.onSelect).toHaveBeenLastCalledWith(grouped[0].uid);
  });

  it("moves and removes an Input Group by its head; Common has neither", async () => {
    const p = setup({ state: grouped });
    expect(zone("Env").getByRole("button", { name: "Env 위로" })).toBeDisabled();
    expect(zone("Reg").getByRole("button", { name: "Reg 아래로" })).toBeDisabled();
    await userEvent.click(zone("Reg").getByRole("button", { name: "Reg 위로" }));
    expect(p.onMoveGroup).toHaveBeenCalledWith("Reg", -1);
    await userEvent.click(zone("Env").getByRole("button", { name: "Env 삭제" }));
    expect(p.onRemoveGroup).toHaveBeenCalledWith("Env");
    expect(screen.queryByRole("button", { name: "Common 위로" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Common 삭제" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "common 삭제" })).not.toBeInTheDocument();
  });

  it("moves an Input only inside its zone", async () => {
    const p = setup({ state: grouped });
    expect(screen.getByRole("button", { name: "a 위로" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "a 아래로" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "b 위로" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "c 아래로" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "c 위로" }));
    expect(p.onMove).toHaveBeenCalledWith(grouped[0].inputs[2].uid, -1);
  });

  it("moves and removes Item zones among themselves", async () => {
    const p = setup({ state: grouped });
    expect(screen.getByRole("button", { name: "blk 위로" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "blk2 아래로" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "blk2 위로" }));
    expect(p.onMove).toHaveBeenCalledWith(grouped[2].uid, -1);
    await userEvent.click(screen.getByRole("button", { name: "blk 삭제" }));
    expect(p.onRemove).toHaveBeenCalledWith(grouped[1].uid);
    await userEvent.click(screen.getByRole("button", { name: "x 삭제" }));
    expect(p.onRemove).toHaveBeenCalledWith(grouped[1].inputs[0].uid);
  });

  it("has no edit buttons when read-only", () => {
    setup({ state: grouped, readOnly: true });
    for (const name of ["Input Group 추가", "Item별 Input Group 추가", "a 삭제", "Env 위로"])
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Env" })).toBeInTheDocument();
  });

  it("marks items that have violations", () => {
    setup({ errorKeys: new Set(["jira_key"]) });
    const row = screen.getByText("Jira Key").closest("[data-node]")!;
    expect(within(row as HTMLElement).getByText("오류")).toBeInTheDocument();
  });
});
