import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CodeLabel, ScopeCards } from "./SystemFields";

describe("SystemFields", () => {
  it("picks a Scope from its card", async () => {
    const onChange = vi.fn();
    render(<ScopeCards value={null} onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: /Revision마다 각각/ }));
    expect(onChange).toHaveBeenCalledWith("PR");
  });

  it("shows what the code is for in a tooltip", async () => {
    render(<CodeLabel code="BUS" />);
    await userEvent.hover(screen.getByLabelText("System Code 안내"));
    expect(await screen.findByText(/SYSTEM_CODE = 'BUS'/)).toBeInTheDocument();
  });
});
