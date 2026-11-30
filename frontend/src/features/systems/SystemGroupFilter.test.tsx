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
    expect(screen.getByText("All groups")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("System Group filter"));
    expect(shownOptions()).toEqual(["All groups", "Infra", "Tools", "Ungrouped"]);
    await userEvent.click(screen.getByTitle("Ungrouped"));
    expect(onChange).toHaveBeenCalledWith("__NONE__");
  });
});
