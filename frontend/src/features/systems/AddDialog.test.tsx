import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { Lookups } from "../../api/types";
import { AddDialog } from "./AddDialog";
import { addGroup, fromDefinition, groupNodeId } from "./definitionModel";

const lookups = {
  codes: {
    INPUT_TYPE: [
      { code: "TEXT", name: "Text" },
      { code: "DROPDOWN", name: "Dropdown" },
    ],
  },
  subcatTypes: [
    { typeCode: "BLOCK", typeName: "Block", needRevision: true, userDefined: false },
    { typeCode: "USER_DEFINED", typeName: "User Defined", needRevision: false, userDefined: true },
  ],
} as unknown as Lookups;
const state = addGroup(
  fromDefinition({
    sections: [
      {
        sectionKey: "common",
        name: "Common",
        subcatType: null,
        minItems: 0,
        inputs: [
          {
            inputKey: "owner",
            label: "Owner",
            type: "TEXT",
            required: false,
            attrs: [],
            options: [],
            inputGroup: "Env",
          },
        ],
      },
    ],
  }),
  "QA",
);
function setup(over: Partial<Parameters<typeof AddDialog>[0]> = {}) {
  const props = {
    state,
    lookups,
    scope: "PR" as const,
    selected: null,
    onCancel: vi.fn(),
    onAddInput: vi.fn(),
    onAddGroup: vi.fn(),
    onAddSection: vi.fn(),
    ...over,
  };
  render(
    <MemoryRouter>
      <AddDialog {...props} />
    </MemoryRouter>,
  );
  return props;
}
async function choose(name: string) {
  await userEvent.click(screen.getByRole("button", { name }));
  return screen.getByRole("dialog");
}

describe("AddDialog", () => {
  it.each([
    [null, "Common"],
    [state[0].uid, "Common"],
    [state[0].inputs[0].uid, "Env"],
    [groupNodeId("QA"), "QA"],
  ])("shows the current destination for selection %s on the choice cards", (selected, name) => {
    setup({ selected });
    const dialog = screen.getByRole("dialog", { name: "무엇을 추가할까요?" });
    expect(within(dialog).getByText(`현재 위치: ${name}`)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Input 추가" })).toHaveAccessibleDescription(
      "텍스트, 목록 선택, 조회 후 선택, 체크로 받을 정보를 만듭니다.",
    );
    expect(within(dialog).getByRole("button", { name: "Group 추가" })).toHaveAccessibleDescription(
      "공통 Input을 묶거나, Item마다 같은 Input을 받습니다.",
    );
    expect(within(dialog).queryByRole("button", { name: "취소" })).not.toBeInTheDocument();
  });

  it("offers Group cards with decorative structure examples and preserves the Group name", async () => {
    setup();
    const dialog = await choose("Group 추가");
    expect(within(dialog).getByText("이 정보는 몇 번 입력받나요?")).toBeInTheDocument();
    const once = within(dialog).getByRole("radio", { name: /한 번 입력받기/ });
    const item = within(dialog).getByRole("radio", { name: /Item마다 입력받기/ });
    expect(once).toHaveAccessibleName("한 번 입력받기 Input Group 한 번만 입력할 정보를 묶습니다.");
    expect(item).toHaveAccessibleName(
      "Item마다 입력받기 Item별 Input Group Item마다 같은 정보를 반복해서 받습니다.",
    );
    for (const text of ["Environment", "Workspace Path", "CPU", "GPU"])
      expect(within(dialog).getByText(text).closest('[aria-hidden="true"]')).not.toBeNull();
    expect(within(dialog).getAllByText("Config Path")).toHaveLength(2);
    expect(within(dialog).getAllByRole("textbox")).toHaveLength(1);
    await userEvent.type(within(dialog).getByLabelText("이름"), "Review");
    await choose("뒤로");
    await choose("Group 추가");
    expect(screen.getByLabelText("이름")).toHaveValue("Review");
  });

  it("keeps a single Modal and preserves typed Input values through Back", async () => {
    setup();
    const dialog = await choose("Input 추가");
    await userEvent.type(within(dialog).getByLabelText("라벨"), "Owner Email");
    expect(within(dialog).getByLabelText("Input Key")).toHaveValue("owner_email");
    await choose("뒤로");
    await choose("Group 추가");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.getByRole("radio", { name: /한 번 입력받기/ })).toBeChecked();
    await choose("뒤로");
    await choose("Input 추가");
    expect(screen.getByLabelText("라벨")).toHaveValue("Owner Email");
  });

  it.each([null, state[0].uid, state[0].inputs[0].uid, groupNodeId("QA")])(
    "defaults the destination from selection %s",
    async (selected) => {
      const p = setup({ selected });
      await choose("Input 추가");
      await userEvent.type(screen.getByLabelText("라벨"), "Email");
      await choose("추가");
      const zone =
        selected === state[0].inputs[0].uid
          ? "group:Env"
          : selected === "group:QA"
            ? selected
            : state[0].uid;
      expect(p.onAddInput).toHaveBeenCalledWith(
        { zone },
        expect.objectContaining({ inputKey: "email", label: "Email", type: "TEXT" }),
      );
    },
  );

  it("explains a Korean-only label, validates keys and keeps a manually edited key", async () => {
    const p = setup();
    await choose("Input 추가");
    await userEvent.type(screen.getByLabelText("라벨"), "담당자");
    expect(screen.getByText(/Input Key를 직접 입력하세요/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "추가" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Input Key"), "owner");
    expect(screen.getByText("이미 쓰는 Key입니다")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Input Key"));
    await userEvent.type(screen.getByLabelText("Input Key"), "Bad-Key");
    expect(screen.getByRole("button", { name: "추가" })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Input Key"));
    await userEvent.type(screen.getByLabelText("Input Key"), "email");
    await userEvent.type(screen.getByLabelText("라벨"), " Email");
    expect(screen.getByLabelText("Input Key")).toHaveValue("email");
    await choose("추가");
    expect(p.onAddInput).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ keyFollowsName: false }),
    );
  });

  it("follows the label again once the edited Input Key is cleared", async () => {
    setup();
    await choose("Input 추가");
    await userEvent.type(screen.getByLabelText("Input Key"), "abc");
    await userEvent.clear(screen.getByLabelText("Input Key"));
    await userEvent.type(screen.getByLabelText("라벨"), "Owner Email");
    expect(screen.getByLabelText("Input Key")).toHaveValue("owner_email");
  });

  it("checks Group name clashes and creates a once-only Group with just a name", async () => {
    const p = setup();
    await choose("Group 추가");
    expect(screen.queryByLabelText("Section Key")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("이름"), "env");
    expect(screen.getByText("같은 이름의 구역이 있습니다")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "추가" })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("이름"));
    await userEvent.type(screen.getByLabelText("이름"), "Regression");
    await choose("추가");
    expect(p.onAddGroup).toHaveBeenCalledWith("Regression");
  });

  it("disables Revision-dependent Item Types for P and preserves User Defined keys", async () => {
    const p = setup({ scope: "P" });
    await choose("Group 추가");
    await userEvent.click(screen.getByRole("radio", { name: /Item마다 입력받기/ }));
    await userEvent.click(screen.getByLabelText("Item Type"));
    expect(screen.getByTitle("Block").closest(".ant-select-item")).toHaveClass(
      "ant-select-item-option-disabled",
    );
    expect(screen.getByText("P System에서 쓸 수 없음")).toBeInTheDocument();
    await userEvent.click(screen.getByTitle("User Defined"));
    await userEvent.type(screen.getByLabelText("이름"), "Repository List");
    expect(screen.getByLabelText("Section Key")).toHaveValue("repository_list");
    await userEvent.clear(screen.getByLabelText("Section Key"));
    await userEvent.type(screen.getByLabelText("이름"), "x");
    await userEvent.type(screen.getByLabelText("이름"), "{Backspace}");
    expect(screen.getByLabelText("Section Key")).toHaveValue("repository_list");
    await choose("추가");
    expect(p.onAddSection).toHaveBeenCalledWith({
      name: "Repository List",
      sectionKey: "repository_list",
      subcatType: "USER_DEFINED",
      keyFollowsName: true,
    });
  });
});
