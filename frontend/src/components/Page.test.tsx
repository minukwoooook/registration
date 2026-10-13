import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Notice, PageHeader, Panel, StatPanel } from "./Page";

describe("PageHeader", () => {
  it("shows the title as the page heading, its description and actions", () => {
    render(
      <PageHeader title="등록 현황" description="한눈에 확인" actions={<button>추가</button>} />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "등록 현황" })).toBeInTheDocument();
    expect(screen.getByText("한눈에 확인")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "추가" })).toBeInTheDocument();
  });
});

describe("StatPanel", () => {
  const items = [
    { key: "a", label: "Project", value: 3, foot: "현재 조건" },
    { key: "b", label: "입력 필요", value: 1 },
  ];

  it("shows each figure with its label in one panel", () => {
    render(<StatPanel label="요약" items={items} />);
    const panel = screen.getByRole("region", { name: "요약" });
    expect(panel).toHaveTextContent("Project3현재 조건");
    expect(panel).toHaveTextContent("입력 필요1");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("makes the cells pressable when it filters", async () => {
    const onSelect = vi.fn();
    render(<StatPanel label="요약" items={items} selected="b" onSelect={onSelect} />);
    expect(screen.getByRole("button", { name: /입력 필요/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: /Project/ }));
    expect(onSelect).toHaveBeenCalledWith("a");
  });
});

describe("Panel", () => {
  it("draws its tabs as tabs and reports the picked one", async () => {
    const onTab = vi.fn();
    render(
      <Panel
        label="목록"
        tabs={[
          { key: "p", label: "Project 기준" },
          { key: "s", label: "System 기준" },
        ]}
        tab="p"
        onTab={onTab}
        meta="메타"
        filters={<input aria-label="검색" />}
        footer="Project 2개"
      >
        <table />
      </Panel>,
    );
    expect(screen.getByRole("tab", { name: "Project 기준" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "System 기준" })).toHaveAttribute(
      "aria-selected",
      "false",
    );
    await userEvent.click(screen.getByRole("tab", { name: "System 기준" }));
    expect(onTab).toHaveBeenCalledWith("s");
    expect(screen.getByText("메타")).toBeInTheDocument();
    expect(screen.getByLabelText("검색")).toBeInTheDocument();
    expect(screen.getByText("Project 2개")).toBeInTheDocument();
  });
});

describe("Notice", () => {
  it("shows its message and action", () => {
    render(
      <Notice tone="error" action={<button>오류 보기</button>}>
        오류 2건
      </Notice>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("오류 2건");
    expect(screen.getByRole("button", { name: "오류 보기" })).toBeInTheDocument();
  });
});
