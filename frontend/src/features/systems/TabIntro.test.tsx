import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SavedUseTag, TabIntro } from "./TabIntro";

describe("TabIntro", () => {
  it("heads a tab with its description and note", () => {
    render(<TabIntro title="상태 체크" desc="설명" note="안내" />);
    expect(screen.getByRole("heading", { name: "상태 체크" })).toBeInTheDocument();
    expect(screen.getByText("설명")).toBeInTheDocument();
    expect(screen.getByText("안내")).toBeInTheDocument();
  });

  it("says what is saved", () => {
    render(<SavedUseTag use={false} />);
    expect(screen.getByText("저장된 설정 · 사용 안 함")).toBeInTheDocument();
  });
});
