import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { PredecessorBadges } from "./PredecessorBadges";

function show(
  predecessors: Parameters<typeof PredecessorBadges>[0]["predecessors"],
  waiting: Record<number, number> = {},
) {
  const router = createMemoryRouter(
    [{ path: "/", element: <PredecessorBadges predecessors={predecessors} waiting={waiting} /> }],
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
    expect(screen.getByText("입력 완료")).toBeInTheDocument();
    expect(screen.getByText("DVFS")).toBeInTheDocument();
    expect(screen.getByText("추가 전")).toBeInTheDocument();
  });

  it("adds 값 필요 N to a predecessor this registration still waits on", () => {
    show(
      [
        { systemId: 1, name: "TraceX", registrationId: 20, status: "IN_PROGRESS" },
        { systemId: 2, name: "DVFS", registrationId: 21, status: "IN_PROGRESS" },
      ],
      { 1: 2 },
    );
    expect(screen.getByText("값 필요 2")).toHaveAttribute("title", "이 등록이 기다리는 값 2칸");
    expect(screen.getAllByText(/값 필요/)).toHaveLength(1);
  });

  it("shows nothing without predecessors", () => {
    show([]);
    expect(screen.queryByText("선행")).not.toBeInTheDocument();
  });
});
