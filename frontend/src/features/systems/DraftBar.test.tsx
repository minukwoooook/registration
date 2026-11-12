import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DraftBar } from "./DraftBar";

const handlers = () => ({
  onStartEdit: vi.fn(),
  onSaveDisplay: vi.fn(),
  onSave: vi.fn(),
  onDiscard: vi.fn(),
  onReview: vi.fn(),
});

describe("DraftBar", () => {
  it("offers to start editing a published version", async () => {
    const h = handlers();
    render(
      <DraftBar mode="readonly" versionNo={2} dirty={false} errors={[]} busy={false} {...h} />,
    );
    expect(screen.getByText("v2 · 발행됨")).toBeInTheDocument();
    expect(
      screen.getByText(/라벨·설명·이름·Item 입력 안내는 바로 고칠 수 있고/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "편집 시작" }));
    expect(h.onStartEdit).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "표시 정보 저장" })).not.toBeInTheDocument();
  });

  it("saves label edits made on the published version", async () => {
    const h = handlers();
    render(<DraftBar mode="readonly" versionNo={2} dirty errors={[]} busy={false} {...h} />);
    await userEvent.click(screen.getByRole("button", { name: "표시 정보 저장" }));
    expect(h.onSaveDisplay).toHaveBeenCalled();
  });

  it("shows the save state, with the time of a save made here (P9zx)", () => {
    const { rerender } = render(
      <DraftBar mode="draft" versionNo={null} dirty errors={[]} busy={false} {...handlers()} />,
    );
    expect(screen.getByText("저장해도 사용자에게 공개되지 않습니다")).toBeInTheDocument();
    expect(screen.getByText("저장하지 않은 변경")).toBeInTheDocument();
    rerender(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty={false}
        errors={[]}
        busy={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText("Draft 저장됨")).toBeInTheDocument();
    rerender(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty={false}
        savedAt="14:05"
        errors={[]}
        busy={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText("Draft 저장됨 · 14:05")).toBeInTheDocument();
  });

  it("says which version a Draft builds on, and counts warnings without the change list (P9zx)", () => {
    render(
      <DraftBar
        mode="draft"
        versionNo={1}
        dirty={false}
        warnings={[
          {
            sectionKey: "common",
            inputKey: "path",
            reason: "LINK_SOURCE_OPTIONAL",
            detail: "JIRA.out_path",
          },
        ]}
        errors={[]}
        busy={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText("v1 기준")).toBeInTheDocument();
    expect(screen.getByText("경고 1건")).toBeInTheDocument();
    // The changes are reviewed in the publish review dialog (decision 1).
    expect(screen.queryByRole("button", { name: "변경 요약" })).not.toBeInTheDocument();
    expect(screen.queryByText(/변경 \d+건/)).not.toBeInTheDocument();
  });

  it("saves, opens the review and discards, in that order of buttons (P9zx)", async () => {
    const h = handlers();
    render(<DraftBar mode="draft" versionNo={null} dirty errors={[]} busy={false} {...h} />);
    const names = screen.getAllByRole("button").map((b) => b.textContent);
    expect(names).toEqual(["Draft 폐기", "Draft 저장", "발행 전 검토 →"]);
    await userEvent.click(screen.getByRole("button", { name: "Draft 저장" }));
    expect(h.onSave).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "발행 전 검토 →" }));
    expect(h.onReview).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Draft 폐기" }));
    await userEvent.click(await screen.findByRole("button", { name: "폐기" }));
    expect(h.onDiscard).toHaveBeenCalled();
  });

  it("lists why the last save or publish failed, with the Key in a tooltip", () => {
    const { rerender } = render(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty
        errors={[{ text: "실행 환경 · 선택지를 하나 이상 추가하세요.", title: "common › env" }]}
        busy={false}
        {...handlers()}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("저장하지 못했습니다")).toBeInTheDocument();
    expect(within(alert).getByText("실행 환경 · 선택지를 하나 이상 추가하세요.")).toHaveAttribute(
      "title",
      "common › env",
    );
    rerender(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty
        errors={[{ text: "x" }]}
        errorTitle="발행하지 못했습니다"
        busy={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText("발행하지 못했습니다")).toBeInTheDocument();
  });

  it("links an error to the place to fix it (P9zk)", async () => {
    const go = vi.fn();
    render(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty
        errors={[{ text: "실행 환경 · 옵션", go }, { text: "SECTION_COUNT" }]}
        busy={false}
        {...handlers()}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "실행 환경 · 옵션" }));
    expect(go).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "SECTION_COUNT" })).not.toBeInTheDocument();
    expect(screen.getByText("SECTION_COUNT")).toBeInTheDocument();
  });
});
