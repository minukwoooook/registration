import { UnorderedListOutlined } from "@ant-design/icons";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderAt } from "../test/render";
import { ParentLink } from "./ParentLink";

describe("ParentLink", () => {
  it("names where it goes, with an icon and no back arrow", () => {
    renderAt(
      <ParentLink to="/admin/systems" text="System 목록으로" icon={<UnorderedListOutlined />} />,
    );
    const link = screen.getByRole("link", { name: "System 목록으로 이동" });
    expect(link).toHaveAttribute("href", "/admin/systems");
    expect(link).toHaveAttribute("title", "System 목록으로 이동");
    expect(link).toHaveTextContent("System 목록으로");
    expect(link).not.toHaveTextContent("←");
  });
});
