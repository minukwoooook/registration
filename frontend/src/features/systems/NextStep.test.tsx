import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NextStep } from "./NextStep";

const actions = () => ({
  onResume: vi.fn(),
  onAdd: vi.fn(),
  onPreview: vi.fn(),
  onReview: vi.fn(),
});

// screens.md → 입력 정의 편집기 → 다음 할 일 안내
describe("NextStep (P9zx)", () => {
  it("resumes the first Input that needs settings", async () => {
    const a = actions();
    render(
      <NextStep
        problem={{ name: "실행 환경", text: "선택지를 하나 이상 추가하세요." }}
        inputCount={2}
        mode="edit"
        {...a}
      />,
    );
    expect(screen.getByText("첫 폼 발행 · 다음 할 일")).toBeInTheDocument();
    expect(screen.getByText("실행 환경 · 선택지를 하나 이상 추가하세요.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "설정 이어하기" }));
    expect(a.onResume).toHaveBeenCalled();
  });

  it("asks for a first Input", async () => {
    const a = actions();
    render(<NextStep inputCount={0} mode="edit" {...a} />);
    expect(screen.getByText("사용자에게 받을 정보를 Input으로 추가하세요.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Input 추가" }));
    expect(a.onAdd).toHaveBeenCalled();
  });

  it("leads a ready form to the preview, and the preview to the review", async () => {
    const a = actions();
    const { rerender } = render(<NextStep inputCount={2} mode="edit" {...a} />);
    expect(
      screen.getByText("선택지 설정이 끝났어요. 입력 화면에서 직접 입력해 보세요."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "미리보기" }));
    expect(a.onPreview).toHaveBeenCalled();
    rerender(<NextStep inputCount={2} mode="preview" {...a} />);
    expect(
      screen.getByText("입력할 폼을 확인했으면 발행 전 검토를 진행하세요."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "발행 전 검토" }));
    expect(a.onReview).toHaveBeenCalled();
  });
});
