import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderAt } from "../../test/render";
import { SystemGroupFilter } from "./SystemGroupFilter";

const shownOptions = () =>
  Array.from(document.querySelectorAll(".ant-select-item-option")).map((e) => e.textContent);

describe("SystemGroupFilter", () => {
  it("offers all, every group, then unclassified", async () => {
    const onChange = vi.fn();
    renderAt(<SystemGroupFilter groups={["Infra", "Tools"]} value="" onChange={onChange} />);
    expect(screen.getByText("전체 그룹")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("System Group 필터"));
    expect(shownOptions()).toEqual(["전체 그룹", "Infra", "Tools", "미분류"]);
    await userEvent.click(screen.getByTitle("미분류"));
    expect(onChange).toHaveBeenCalledWith("__NONE__");
  });
});
