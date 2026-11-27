import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { HubAction } from "./HubAction";
import { actionKind } from "./hubRows";

describe("HubAction", () => {
  it("is a link named by its label that shows its verb", () => {
    render(
      <MemoryRouter>
        <HubAction kind="edit" to="/registrations/3" label="Jira Project 공통 수정" focusKey="k" />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", { name: "Jira Project 공통 수정" });
    expect(link).toHaveAttribute("href", "/registrations/3");
    expect(link).toHaveTextContent("수정");
  });

  it("adds when unregistered, views a DEACTIVATED one and edits the others", () => {
    expect(actionKind(null)).toBe("add");
    expect(actionKind(4, "DEACTIVATED")).toBe("view");
    expect(actionKind(4, "INCOMPLETE")).toBe("edit");
    expect(actionKind(4, "DONE")).toBe("edit");
  });
});
