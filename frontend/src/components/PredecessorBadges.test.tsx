import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { PredecessorBadges } from "./PredecessorBadges";

function show(predecessors: Parameters<typeof PredecessorBadges>[0]["predecessors"]) {
  const router = createMemoryRouter(
    [{ path: "/", element: <PredecessorBadges predecessors={predecessors} /> }],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
}

describe("PredecessorBadges", () => {
  it("shows each predecessor with its status, linked to its registration", () => {
    show([
      { systemId: 1, name: "TraceX", registrationId: 20, status: "IN_PROGRESS" },
      { systemId: 2, name: "DVFS", registrationId: null, status: null },
    ]);
    expect(screen.getByText("선행")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /TraceX/ })).toHaveAttribute(
      "href",
      "/registrations/20",
    );
    expect(screen.getByText("지원 중")).toBeInTheDocument();
    expect(screen.getByText("DVFS")).toBeInTheDocument();
    expect(screen.getByText("미등록")).toBeInTheDocument();
  });

  it("shows nothing without predecessors", () => {
    show([]);
    expect(screen.queryByText("선행")).not.toBeInTheDocument();
  });
});
