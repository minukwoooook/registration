import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CODE_TOOLTIP } from "./fieldHints";

describe("fieldHints", () => {
  it("gives the Project Code help icon an accessible name", () => {
    render(CODE_TOOLTIP.icon);
    expect(screen.getByRole("img", { name: "About Project Code" })).toBeInTheDocument();
  });
});
