import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PublishReview, type PublishReviewProps } from "./PublishReview";

const props = (over: Partial<PublishReviewProps> = {}): PublishReviewProps => ({
  open: true,
  versionNo: 1,
  first: true,
  system: {
    systemName: "Regression Manager",
    systemCode: "REG_MGR",
    scope: "P",
    owners: [{ userId: "adm01", name: "박서연" }],
  },
  inputs: [
    {
      uid: "a",
      name: "실행 환경",
      required: true,
      kind: "Dropdown · 실행 설정",
      summary: "EVT · DVT",
    },
    {
      uid: "b",
      name: "메모",
      required: false,
      kind: "Text · 별도 Group 없음",
      summary: "텍스트 직접 입력",
    },
  ],
  problems: [],
  emptyGroups: [],
  basicDirty: false,
  draftDirty: false,
  changes: [],
  warnings: [],
  queries: 0,
  actions: 0,
  publishing: false,
  onClose: vi.fn(),
  onPublish: vi.fn(),
  onEditBasic: vi.fn(),
  onEditInput: vi.fn(),
  onEditForm: vi.fn(),
  ...over,
});

const dialog = () => screen.getByRole("dialog", { name: "발행 전 검토" });

describe("PublishReview (P9zx)", () => {
  it("shows what the first version will hold and what publishing changes", () => {
    render(<PublishReview {...props()} />);
    const d = dialog();
    expect(within(d).getByText("이 내용으로 폼을 발행할까요?")).toBeInTheDocument();
    expect(within(d).getByText("첫 버전으로 발행할 수 있어요")).toBeInTheDocument();
    expect(within(d).getByText("Regression Manager / REG_MGR")).toBeInTheDocument();
    expect(within(d).getByText("Project마다 한 번 · P")).toBeInTheDocument();
    expect(within(d).getByText("박서연")).toBeInTheDocument();
    expect(within(d).getByText("Input 2개 · 필수 입력 1개")).toBeInTheDocument();
    expect(within(d).getByText("Dropdown · 실행 설정")).toBeInTheDocument();
    expect(
      within(d).getByText("현재의 Input 정의가 System Version v1으로 만들어집니다."),
    ).toBeInTheDocument();
    // First version: no change list
    expect(within(d).queryByText(/대비 · 마지막 저장 기준/)).not.toBeInTheDocument();
    expect(within(d).getByRole("button", { name: "v1 발행하기" })).toBeEnabled();
  });

  it("lists the problems first, each leading to its setting", async () => {
    const p = props({
      problems: [{ uid: "a", name: "실행 환경", text: "선택지를 하나 이상 추가하세요." }],
    });
    render(<PublishReview {...p} />);
    expect(within(dialog()).getByText("1가지 설정을 먼저 확인해 주세요")).toBeInTheDocument();
    expect(within(dialog()).getByText("선택지를 하나 이상 추가하세요.")).toBeInTheDocument();
    await userEvent.click(within(dialog()).getByRole("button", { name: "수정하기 ›" }));
    expect(p.onEditInput).toHaveBeenCalledWith("a");
    // The server makes the final call: publishing stays possible.
    expect(within(dialog()).getByRole("button", { name: "v1 발행하기" })).toBeEnabled();
  });

  it("tells about unsaved basic info, empty Groups, queries and an Input-less form", async () => {
    const p = props({
      inputs: [],
      basicDirty: true,
      emptyGroups: ["QA", "Env"],
      queries: 2,
      actions: 1,
    });
    render(<PublishReview {...p} />);
    const d = dialog();
    expect(
      within(d).getByText("기본 정보 탭의 변경은 따로 저장합니다. 발행에는 포함되지 않습니다."),
    ).toBeInTheDocument();
    expect(within(d).getByText("Input이 없는 Group 2개")).toBeInTheDocument();
    expect(
      within(d).getByText("QA, Env · 저장되지 않으며 발행한 폼에 나타나지 않습니다."),
    ).toBeInTheDocument();
    expect(within(d).getByText("조회 쿼리 2개 · 외부 Action 1개.")).toBeInTheDocument();
    expect(
      within(d).getByText("Input 없이 사용 · 사용자에게 추가 정보를 받지 않습니다."),
    ).toBeInTheDocument();
    await userEvent.click(within(d).getByRole("button", { name: "구성 수정" }));
    expect(p.onEditForm).toHaveBeenCalled();
    await userEvent.click(within(d).getByRole("button", { name: "수정" }));
    expect(p.onEditBasic).toHaveBeenCalled();
  });

  it("shows a new version's changes since the last save", () => {
    render(
      <PublishReview
        {...props({
          first: false,
          versionNo: 3,
          draftDirty: true,
          changes: ["Input 추가 · common › memo"],
          warnings: ["메모 · 필수인데 원본 JIRA.x가 선행에서 필수가 아닙니다"],
        })}
      />,
    );
    const d = dialog();
    expect(within(d).getByText("v3으로 발행할 수 있어요")).toBeInTheDocument();
    expect(
      within(d).getByText(/발행하면 새 Registration부터 이 버전을 따릅니다/),
    ).toBeInTheDocument();
    expect(within(d).getByText("v2 대비 · 마지막 저장 기준")).toBeInTheDocument();
    expect(within(d).getByText("Input 추가 · common › memo")).toBeInTheDocument();
    expect(
      within(d).getByText("메모 · 필수인데 원본 JIRA.x가 선행에서 필수가 아닙니다"),
    ).toBeInTheDocument();
    expect(
      within(d).getByText("저장하지 않은 변경은 발행할 때 저장된 뒤 반영됩니다"),
    ).toBeInTheDocument();
  });

  it("publishes or goes back to writing", async () => {
    const p = props();
    render(<PublishReview {...p} />);
    await userEvent.click(within(dialog()).getByRole("button", { name: "v1 발행하기" }));
    expect(p.onPublish).toHaveBeenCalled();
    await userEvent.click(within(dialog()).getByRole("button", { name: "계속 작성" }));
    expect(p.onClose).toHaveBeenCalled();
  });
});
