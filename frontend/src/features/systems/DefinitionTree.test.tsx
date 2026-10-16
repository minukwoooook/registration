import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DefinitionTree } from "./DefinitionTree";
import { fromDefinition } from "./definitionModel";

const state = fromDefinition({
  sections: [
    {
      sectionKey: "common",
      name: "공통",
      subcatType: null,
      minItems: 0,
      inputs: [
        {
          inputKey: "jira_key",
          type: "TEXT",
          label: "Jira Key",
          required: true,
          attrs: [],
          options: [],
        },
      ],
    },
    { sectionKey: "blk", name: "Block별", subcatType: "BLOCK", minItems: 1, inputs: [] },
  ],
});

function setup(over: Partial<Parameters<typeof DefinitionTree>[0]> = {}) {
  const props = {
    state,
    selected: null,
    onSelect: vi.fn(),
    readOnly: false,
    errorKeys: new Set<string>(),
    onAddSection: vi.fn(),
    onAddInput: vi.fn(),
    onMove: vi.fn(),
    onRemove: vi.fn(),
    ...over,
  };
  render(<DefinitionTree {...props} />);
  return props;
}

describe("DefinitionTree", () => {
  it("lists sections and their inputs", () => {
    setup();
    expect(screen.getByText("공통")).toBeInTheDocument();
    expect(screen.getByText("Jira Key")).toBeInTheDocument();
    const blk = screen.getByText("Block별").closest("[data-node]")!;
    expect(within(blk as HTMLElement).getByText("BLOCK")).toBeInTheDocument();
  });

  it("keeps the full label and key as a title, since a narrow tree cuts them with …", () => {
    setup();
    for (const name of ["Jira Key", "jira_key", "Block별"])
      expect(screen.getByTitle(name)).toHaveTextContent(name);
  });

  it("selects an item on click", async () => {
    const p = setup();
    await userEvent.click(screen.getByText("Jira Key"));
    expect(p.onSelect).toHaveBeenCalledWith(state[0].inputs[0].uid);
  });

  it("without Item groups shows only the common inputs, with no Section row", async () => {
    const commonOnly = [state[0]];
    const p = setup({ state: commonOnly });
    expect(screen.queryByText("공통")).not.toBeInTheDocument();
    expect(screen.getByText("Jira Key")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Input 추가" }));
    expect(p.onAddInput).toHaveBeenCalledWith(commonOnly[0].uid);
    await userEvent.click(screen.getByRole("button", { name: "Item별 입력 그룹 추가" }));
    expect(p.onAddSection).toHaveBeenCalled();
  });

  it("the common Section cannot be removed", () => {
    setup();
    expect(screen.queryByRole("button", { name: "common 삭제" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "blk 삭제" })).toBeInTheDocument();
  });

  it("adds, moves and removes", async () => {
    const p = setup();
    await userEvent.click(screen.getByRole("button", { name: "Item별 입력 그룹 추가" }));
    expect(p.onAddSection).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "blk에 Input 추가" }));
    expect(p.onAddInput).toHaveBeenCalledWith(state[1].uid);
    await userEvent.click(screen.getByRole("button", { name: "blk 위로" }));
    expect(p.onMove).toHaveBeenCalledWith(state[1].uid, -1);
    await userEvent.click(screen.getByRole("button", { name: "jira_key 삭제" }));
    expect(p.onRemove).toHaveBeenCalledWith(state[0].inputs[0].uid);
  });

  it("has no edit buttons when read-only", () => {
    setup({ readOnly: true });
    expect(screen.queryByRole("button", { name: "Item별 입력 그룹 추가" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "jira_key 삭제" })).not.toBeInTheDocument();
  });

  it("marks items that have violations", () => {
    setup({ errorKeys: new Set(["jira_key"]) });
    const row = screen.getByText("Jira Key").closest("[data-node]")!;
    expect(within(row as HTMLElement).getByText("오류")).toBeInTheDocument();
  });
});
