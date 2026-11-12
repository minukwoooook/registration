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
      { code: "BUTTON", name: "Button" },
      { code: "CHECKBOX", name: "Checkbox" },
    ],
  },
  subcatTypes: [
    { typeCode: "BLOCK", typeName: "Block", needRevision: true, userDefined: false },
    { typeCode: "USER_DEFINED", typeName: "User Defined", needRevision: false, userDefined: true },
  ],
} as unknown as Lookups;
const commonOnly = fromDefinition({
  sections: [{ sectionKey: "common", name: "Common", subcatType: null, minItems: 0, inputs: [] }],
});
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
    kind: "input" as const,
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
const name = () => screen.getByLabelText("Input 이름");
const addInput = () => userEvent.click(screen.getByRole("button", { name: "추가하고 설정하기" }));

describe("AddDialog · Input 추가 (P9zw)", () => {
  it("opens straight on the Input form with type cards and guidance", async () => {
    const p = setup();
    const dialog = screen.getByRole("dialog", { name: "Input 추가" });
    expect(
      within(dialog).getByText("사용자에게 받을 정보 한 가지를 만듭니다."),
    ).toBeInTheDocument();
    expect(name()).toHaveAttribute("placeholder", "예: 실행 환경, Jira Project Key");
    expect(within(dialog).getByText("어떤 방식으로 받을까요?")).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: /Text 직접 적는 짧은 텍스트/ })).toBeChecked();
    for (const card of [
      /Dropdown 목록에서 하나 선택/,
      /Button 선택지를 버튼으로 표시/,
      /Checkbox 확인 여부를 체크/,
    ])
      expect(within(dialog).getByRole("radio", { name: card })).toBeInTheDocument();
    expect(
      within(dialog).getByText("추가한 뒤 오른쪽에서 이름과 필요한 값 규칙을 정할 수 있어요."),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText("무엇을 추가할까요?")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "뒤로" })).not.toBeInTheDocument();
    await userEvent.type(name(), "실행 환경 Env");
    await userEvent.click(within(dialog).getByRole("radio", { name: /Dropdown/ }));
    await addInput();
    expect(p.onAddInput).toHaveBeenCalledWith(
      { zone: state[0].uid },
      expect.objectContaining({ label: "실행 환경 Env", type: "DROPDOWN", inputKey: "env" }),
    );
  });

  it("asks for no location when Common is the only place", () => {
    setup({ state: commonOnly });
    expect(screen.queryByLabelText("추가할 위치")).not.toBeInTheDocument();
  });

  it("names Common as no Group among several places", async () => {
    setup();
    await userEvent.click(screen.getByLabelText("추가할 위치"));
    // The chosen value and its option both carry the title.
    expect((await screen.findAllByTitle("Common · 별도 Group 없음")).length).toBeGreaterThan(0);
    expect(screen.getByTitle("Env")).toBeInTheDocument();
  });

  it("fixes the Group it was started from instead of asking", async () => {
    const p = setup({ initial: { zone: groupNodeId("QA") } });
    expect(screen.queryByLabelText("추가할 위치")).not.toBeInTheDocument();
    expect(screen.getByText("QA")).toBeInTheDocument();
    expect(screen.getByText("이 Group의 Input으로 추가합니다.")).toBeInTheDocument();
    await userEvent.type(name(), "Email");
    await addInput();
    expect(p.onAddInput).toHaveBeenCalledWith({ zone: "group:QA" }, expect.anything());
  });

  it.each([null, state[0].uid, state[0].inputs[0].uid, groupNodeId("QA")])(
    "defaults the destination from selection %s",
    async (selected) => {
      const p = setup({ selected });
      await userEvent.type(name(), "Email");
      await addInput();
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

  it("hides the Key it can make and shows it only when it cannot", async () => {
    const p = setup();
    await userEvent.type(name(), "Owner Email");
    expect(screen.queryByLabelText("Input Key")).not.toBeInTheDocument();
    await userEvent.clear(name());
    await userEvent.type(name(), "담당자");
    expect(screen.getByText(/Input Key를 직접 입력하세요/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "추가하고 설정하기" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Input Key"), "owner");
    expect(screen.getByText("이미 쓰는 Key입니다")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Input Key"));
    await userEvent.type(screen.getByLabelText("Input Key"), "Bad-Key");
    expect(screen.getByRole("button", { name: "추가하고 설정하기" })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Input Key"));
    await userEvent.type(screen.getByLabelText("Input Key"), "manager");
    await userEvent.type(name(), " 이름");
    expect(screen.getByLabelText("Input Key")).toHaveValue("manager");
    await addInput();
    expect(p.onAddInput).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ inputKey: "manager", keyFollowsName: false }),
    );
  });
});

describe("AddDialog · Group 추가 (P9zw)", () => {
  const group = (over: Partial<Parameters<typeof AddDialog>[0]> = {}) =>
    setup({ kind: "group", ...over });

  it("asks how to group, with no structure examples", () => {
    group();
    const dialog = screen.getByRole("dialog", { name: "Input을 Group으로 묶기" });
    expect(
      within(dialog).getByText(
        "Group은 관련된 Input을 묶는 영역입니다. 실제로 받을 정보는 Group 안의 Input으로 만듭니다.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("어떻게 묶을까요?")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("radio", { name: /관련된 Input을 한곳에 모으기/ }),
    ).toHaveAccessibleName(
      "관련된 Input을 한곳에 모으기 Input Group · 실행 환경과 실행 모드를 '실행 설정'으로 묶습니다. 값은 한 번 입력합니다.",
    );
    expect(
      within(dialog).getByRole("radio", { name: /Item마다 같은 Input 받기/ }),
    ).toHaveAccessibleName(
      "Item마다 같은 Input 받기 Item별 Input Group · 사용자가 이름 붙인 각 Item에 같은 정보를 받습니다.",
    );
    expect(within(dialog).queryByText("Workspace Path")).not.toBeInTheDocument();
    expect(
      within(dialog).getByText("Group만 먼저 만들 수 있습니다. 기존 Input은 나중에 끌어 놓으세요."),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "취소" })).toBeInTheDocument();
  });

  it("checks Group name clashes and creates an Input Group with just a name", async () => {
    const p = group();
    expect(screen.queryByLabelText("Section Key")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Group 이름"), "env");
    expect(screen.getByText("같은 이름의 구역이 있습니다")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Group 만들기" })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText("Group 이름"));
    await userEvent.type(screen.getByLabelText("Group 이름"), "Regression");
    await userEvent.click(screen.getByRole("button", { name: "Group 만들기" }));
    expect(p.onAddGroup).toHaveBeenCalledWith("Regression");
  });

  it("disables Revision-dependent Item Types for P and preserves User Defined keys", async () => {
    const p = group({ scope: "P" });
    await userEvent.click(screen.getByRole("radio", { name: /Item마다 같은 Input 받기/ }));
    await userEvent.click(screen.getByLabelText("Item Type"));
    expect(screen.getByTitle("Block").closest(".ant-select-item")).toHaveClass(
      "ant-select-item-option-disabled",
    );
    expect(screen.getByText("P System에서 쓸 수 없음")).toBeInTheDocument();
    await userEvent.click(screen.getByTitle("User Defined"));
    await userEvent.type(screen.getByLabelText("Group 이름"), "Repository List");
    expect(screen.getByLabelText("Section Key")).toHaveValue("repository_list");
    await userEvent.clear(screen.getByLabelText("Section Key"));
    await userEvent.type(screen.getByLabelText("Group 이름"), "x");
    await userEvent.type(screen.getByLabelText("Group 이름"), "{Backspace}");
    expect(screen.getByLabelText("Section Key")).toHaveValue("repository_list");
    await userEvent.click(screen.getByRole("button", { name: "Group 만들기" }));
    expect(p.onAddSection).toHaveBeenCalledWith({
      name: "Repository List",
      sectionKey: "repository_list",
      subcatType: "USER_DEFINED",
      keyFollowsName: true,
    });
  });
});
