import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { OwnerInput } from "./OwnerInput";

function Harness({ onChange }: { onChange: (ids: string[]) => void }) {
  const [ids, setIds] = useState<string[]>(["adm01"]);
  return (
    <OwnerInput
      id="owners"
      value={ids}
      known={[{ userId: "adm01", name: "박서연" }]}
      onChange={(next) => {
        setIds(next);
        onChange(next);
      }}
    />
  );
}

describe("OwnerInput (담당자 Knox ID)", () => {
  it("adds a typed Knox ID as it is, without searching", async () => {
    const onChange = vi.fn();
    render(
      <>
        <label htmlFor="owners">담당자(Knox ID)</label>
        <Harness onChange={onChange} />
      </>,
    );
    await userEvent.type(screen.getByLabelText("담당자(Knox ID)"), "ghost99{enter}");
    expect(onChange).toHaveBeenLastCalledWith(["adm01", "ghost99"]);
  });

  it("does not add an ID already there", async () => {
    const onChange = vi.fn();
    render(
      <>
        <label htmlFor="owners">담당자(Knox ID)</label>
        <Harness onChange={onChange} />
      </>,
    );
    await userEvent.type(screen.getByLabelText("담당자(Knox ID)"), "kim01,adm01,kim01,");
    expect(onChange).toHaveBeenLastCalledWith(["adm01", "kim01"]);
  });

  it("splits on commas and spaces and trims", async () => {
    const onChange = vi.fn();
    render(
      <>
        <label htmlFor="owners">담당자(Knox ID)</label>
        <Harness onChange={onChange} />
      </>,
    );
    await userEvent.type(screen.getByLabelText("담당자(Knox ID)"), "kim01, lee02 ");
    expect(onChange).toHaveBeenLastCalledWith(["adm01", "kim01", "lee02"]);
  });

  it("shows the HR name of a known ID next to it", () => {
    render(<Harness onChange={vi.fn()} />);
    expect(screen.getByText("박서연 (adm01)")).toBeInTheDocument();
  });
});
