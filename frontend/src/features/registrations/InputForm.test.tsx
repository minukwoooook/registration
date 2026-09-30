import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Form, SubcatType } from "../../api/types";
import { InputForm } from "./InputForm";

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

const FORM: Form = {
  registration: null,
  predecessors: [],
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
    expect(screen.getByLabelText(/Jira/)).toHaveAttribute("placeholder", "필수 입력");
    expect(screen.getByText("User Defined · 최소 1개 · Item 1개")).toBeInTheDocument();
  });

  it("shows an Item row collapsed with its status and values, and its fields when opened", async () => {
    show();
    const cpu = screen.getByText("CPU").closest("[data-item]") as HTMLElement;
    expect(within(cpu).getByText("입력 완료")).toBeInTheDocument();
    expect(within(cpu).getByText("/cpu")).toBeInTheDocument();
    expect(within(cpu).queryByLabelText(/Spec/)).not.toBeInTheDocument();
    await userEvent.click(within(cpu).getByRole("button", { expanded: false }));
    expect(within(cpu).getByLabelText(/Spec/)).toHaveValue("/cpu");
    expect(within(cpu).getByText("기본값")).toBeInTheDocument();
  });

  it("sends only the cells that changed", async () => {
    const { onSave } = show();
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSave).toHaveBeenCalledWith({
      changes: [{ inputKey: "jira_key", item: null, values: ["DV-A"] }],
      itemsAdded: [],
      itemsRemoved: [],
    });
  });

  it("can save without changes when asked (a new Registration made of defaults)", async () => {
    const { onSave } = show(FORM, { saveUnchanged: true, saveLabel: "저장하고 등록" });
    await userEvent.click(screen.getByRole("button", { name: "저장하고 등록" }));
    expect(onSave).toHaveBeenCalledWith({ changes: [], itemsAdded: [], itemsRemoved: [] });
  });

  it("is not dirty again once a value is typed back to what was saved", async () => {
    const { onDirtyChange } = show();
    const memo = screen.getByLabelText(/메모/);
    await userEvent.type(memo, "x");
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    await userEvent.type(memo, "{backspace}");
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  });

  it("adds a User Defined Item and saves its values with it", async () => {
    const { onSave } = show();
    await userEvent.type(screen.getByLabelText("모듈별 Item 이름"), "GPU");
    await userEvent.click(screen.getByRole("button", { name: "Item 추가" }));
    const gpu = screen.getByText("GPU").closest("[data-item]")!;
    await userEvent.click(within(gpu as HTMLElement).getByText("GPU"));
    await userEvent.type(within(gpu as HTMLElement).getByLabelText(/Spec/), "/gpu");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSave).toHaveBeenCalledWith({
      changes: [{ inputKey: "spec", item: "GPU", values: ["/gpu"] }],
      itemsAdded: [{ sectionKey: "items", name: "GPU" }],
      itemsRemoved: [],
    });
  });

  it("removes an Item", async () => {
    const { onSave } = show();
    await userEvent.click(screen.getByRole("button", { name: "CPU 삭제" }));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(onSave).toHaveBeenCalledWith({
      changes: [],
      itemsAdded: [],
      itemsRemoved: [{ sectionKey: "items", name: "CPU" }],
    });
  });

  it("shows the reason a cell was refused", () => {
    show(FORM, { errors: [{ inputKey: "jira_key", item: null, reason: "REGEX_MISMATCH" }] });
    expect(screen.getByText("형식이 맞지 않습니다")).toBeInTheDocument();
  });

  it("offers no free-text Items for listed sub categories (P5 picks them from the list)", () => {
    const form: Form = {
      ...FORM,
      sections: [
        {
          sectionKey: "blk",
          name: "Block별",
          subcatType: "BLOCK",
          minItems: 1,
          inputs: [text("spec", "Spec")],
        },
      ],
      items: [],
      values: [],
    };
    show(form);
    expect(screen.queryByRole("button", { name: "Item 추가" })).not.toBeInTheDocument();
    expect(screen.getByText(/목록에서 고르는 기능은 다음 단계/)).toBeInTheDocument();
  });
});
