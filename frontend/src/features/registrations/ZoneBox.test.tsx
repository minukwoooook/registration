import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ZoneBox } from "./ZoneBox";

describe("ZoneBox", () => {
  it("keeps a leading drag handle outside the selection button and exposes the head ref", async () => {
    const headRef = vi.fn();
    const onSelect = vi.fn();
    render(
      <ZoneBox
        name="Env"
        onSelect={onSelect}
        leading={<button>옮기기</button>}
        headRef={headRef}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "옮기기" }));
    expect(onSelect).not.toHaveBeenCalled();
    expect(headRef).toHaveBeenCalledWith(expect.any(HTMLDivElement));
    expect(within(screen.getByRole("button", { name: "Env" })).queryByRole("button")).toBeNull();
  });
  it("makes an editable head keyboard-selectable without nesting the action buttons", async () => {
    const onSelect = vi.fn();
    render(<ZoneBox name="Env" selected onSelect={onSelect} extra={<button>삭제</button>} />);
    const head = screen.getByRole("button", { name: "Env", pressed: true });
    head.focus();
    await userEvent.keyboard(" ");
    expect(onSelect).toHaveBeenCalledOnce();
    expect(within(head).queryByRole("button")).not.toBeInTheDocument();
  });
  it("is a group named after the zone, with its description, head extra and contents", () => {
    render(
      <ZoneBox name="Regression" description="한 번 입력" extra={<span>필수 2개 남음</span>}>
        <p>칸</p>
      </ZoneBox>,
    );
    const zone = within(screen.getByRole("group", { name: "Regression" }));
    expect(zone.getByText("Regression")).toBeInTheDocument();
    expect(zone.getByText("한 번 입력")).toBeInTheDocument();
    expect(zone.getByText("필수 2개 남음")).toBeInTheDocument();
    expect(zone.getByText("칸")).toBeInTheDocument();
  });

  it("is a divided zone of the form sheet, not a bordered box", () => {
    render(<ZoneBox name="Env" />);
    const zone = screen.getByRole("group", { name: "Env" });
    expect(zone).toHaveClass("reg-zone");
    expect(zone.style.border).toBe("");
  });

  it("selects the zone when its head is clicked, but not from the head extra", async () => {
    const onSelect = vi.fn();
    const extra = vi.fn();
    render(
      <ZoneBox
        name="Env"
        description="한 번 입력"
        onSelect={onSelect}
        extra={<button onClick={extra}>위로</button>}
      />,
    );
    await userEvent.click(screen.getByText("Env"));
    expect(onSelect).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "위로" }));
    expect(extra).toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
