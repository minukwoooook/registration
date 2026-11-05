import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DraftBar } from "./DraftBar";

const handlers = () => ({
  onStartEdit: vi.fn(),
  onSaveDisplay: vi.fn(),
  onSave: vi.fn(),
  onDiscard: vi.fn(),
  onPublish: vi.fn(),
});

describe("DraftBar", () => {
  it("offers to start editing a published version", async () => {
    const h = handlers();
    render(
      <DraftBar
        mode="readonly"
        versionNo={2}
        dirty={false}
        changes={[]}
        errors={[]}
        busy={false}
        {...h}
      />,
    );
    expect(screen.getByText(/v2 · 읽기 전용/)).toBeInTheDocument();
    expect(
      screen.getByText(/라벨·설명·이름·Item 입력 안내는 바로 고칠 수 있고/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "편집 시작" }));
    expect(h.onStartEdit).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "표시 정보 저장" })).not.toBeInTheDocument();
  });

  it("saves label edits made on the published version", async () => {
    const h = handlers();
    render(
      <DraftBar mode="readonly" versionNo={2} dirty changes={[]} errors={[]} busy={false} {...h} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "표시 정보 저장" }));
    expect(h.onSaveDisplay).toHaveBeenCalled();
  });

  it("shows the save state and the number of changes", () => {
    const changes = [
      { kind: "INPUT_ADDED", sectionKey: "common", inputKey: "a" },
      { kind: "REQUIRED_CHANGED", sectionKey: "common", inputKey: "b" },
    ];
    const { rerender } = render(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty
        changes={changes}
        errors={[]}
        busy={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText("저장 안 됨")).toBeInTheDocument();
    expect(screen.getByText("변경 2건")).toBeInTheDocument();
    rerender(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty={false}
        changes={changes}
        errors={[]}
        busy={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText("저장됨")).toBeInTheDocument();
  });

  it("lists the changes in the summary", async () => {
    render(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty={false}
        changes={[{ kind: "INPUT_ADDED", sectionKey: "common", inputKey: "a" }]}
        errors={[]}
        busy={false}
        {...handlers()}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "변경 요약" }));
    expect(await screen.findByText("Input 추가 · common › a")).toBeInTheDocument();
  });

  it("lists the Draft warnings with the changes (they do not block publishing)", async () => {
    render(
      <DraftBar
        mode="draft"
        versionNo={1}
        dirty={false}
        changes={[]}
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
    expect(screen.getByText("경고 1건")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "변경 요약" }));
    expect(
      await screen.findByText(
        "common › path: 필수인데 원본 JIRA.out_path가 선행에서 필수가 아닙니다",
      ),
    ).toBeInTheDocument();
  });

  it("saves, publishes and discards", async () => {
    const h = handlers();
    render(
      <DraftBar mode="draft" versionNo={null} dirty changes={[]} errors={[]} busy={false} {...h} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(h.onSave).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "버전 발행" }));
    expect(h.onPublish).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Draft 폐기" }));
    await userEvent.click(await screen.findByRole("button", { name: "폐기" }));
    expect(h.onDiscard).toHaveBeenCalled();
  });

  it("lists why the last save failed", () => {
    render(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty
        changes={[]}
        errors={[{ text: "blk: P System에서 쓸 수 없는 Item Type (BLOCK)" }]}
        busy={false}
        {...handlers()}
      />,
    );
    expect(screen.getByText("blk: P System에서 쓸 수 없는 Item Type (BLOCK)")).toBeInTheDocument();
  });

  it("links an error to the place to fix it (P9zk)", async () => {
    const go = vi.fn();
    render(
      <DraftBar
        mode="draft"
        versionNo={null}
        dirty
        changes={[]}
        errors={[{ text: "common › os: 옵션이 없음", go }, { text: "SECTION_COUNT" }]}
        busy={false}
        {...handlers()}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "common › os: 옵션이 없음" }));
    expect(go).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "SECTION_COUNT" })).not.toBeInTheDocument();
    expect(screen.getByText("SECTION_COUNT")).toBeInTheDocument();
  });
});
