import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderAt } from "../test/render";
import { ProjectHubLink } from "./ProjectHubLink";

describe("ProjectHubLink", () => {
  it("names the Project's hub as where it goes, with no back arrow", () => {
    renderAt(<ProjectHubLink projectId={3} name="A칩" />);
    const link = screen.getByRole("link", { name: "A칩 Project 현황으로 이동" });
    expect(link).toHaveAttribute("href", "/projects/3");
    expect(link).toHaveTextContent("A칩 Project 현황으로");
    expect(link).not.toHaveTextContent("←");
  });
});
