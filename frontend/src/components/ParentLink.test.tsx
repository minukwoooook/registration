import { TableOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderAt } from "../test/render";
import { ParentLink } from "./ParentLink";

describe("ParentLink", () => {
  it("names where it goes, with an icon and no back arrow", () => {
    renderAt(<ParentLink to="/overview" text="Project Systems" icon={<TableOutlined />} />);
    const link = screen.getByRole("link", { name: "Go to Project Systems" });
    expect(link).toHaveAttribute("href", "/overview");
    expect(link).toHaveAttribute("title", "Go to Project Systems");
    expect(link).toHaveTextContent("Project Systems");
    expect(link).not.toHaveTextContent("←");
  });

  it("takes the accessible name the Korean ADMIN screen gives", () => {
    renderAt(
      <ParentLink
        to="/admin/systems"
        text="System 목록으로"
        label="System 목록으로 이동"
        icon={<UnorderedListOutlined />}
      />,
    );
    const link = screen.getByRole("link", { name: "System 목록으로 이동" });
    expect(link).toHaveAttribute("title", "System 목록으로 이동");
  });
});
