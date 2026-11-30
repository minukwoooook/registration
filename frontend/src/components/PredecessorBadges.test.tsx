import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import type { FormPredecessor } from "../api/types";
import { PredecessorBadges } from "./PredecessorBadges";

function pred(p: Partial<FormPredecessor> & Pick<FormPredecessor, "systemId" | "name">) {
  return {
    description: null,
    scope: "P",
    available: true,
    unavailableReason: null,
    registrationId: null,
    status: null,
    revisions: null,
    ...p,
  };
}

function show(
  predecessors: FormPredecessor[],
  { waiting = {}, addable = true }: { waiting?: Record<number, number>; addable?: boolean } = {},
) {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <PredecessorBadges
            predecessors={predecessors}
            waiting={waiting}
            projectId={7}
            revisionId={5}
            addable={addable}
          />
        ),
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
}

describe("PredecessorBadges", () => {
  it("labels the predecessors and links a registered one to its registration", () => {
    show([
      pred({
        systemId: 1,
        name: "TraceX",
        description: "트레이스 수집",
        registrationId: 20,
        status: "IN_PROGRESS",
      }),
    ]);
    expect(screen.getByText("Predecessors:")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /TraceX/ })).toHaveAttribute(
      "href",
      "/registrations/20",
    );
    expect(screen.getByText("TraceX")).toHaveAttribute("title", "트레이스 수집");
    expect(screen.getByText("Registered")).toBeInTheDocument();
  });

  it("offers + 추가 for a missing one, in this Revision for a PR predecessor", () => {
    show([pred({ systemId: 2, name: "DVFS", scope: "PR" }), pred({ systemId: 3, name: "JIRA" })]);
    const [dvfs, jira] = screen.getAllByRole("link", { name: "+ Add" });
    expect(dvfs).toHaveAttribute("href", "/projects/7/systems/new?revision=5&system=2");
    expect(jira).toHaveAttribute("href", "/projects/7/systems/new?system=3");
  });

  it("shows 추가 전 without a link in the S4 input step", () => {
    show([pred({ systemId: 2, name: "DVFS" })], { addable: false });
    expect(screen.getByText("Not added")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("says why a predecessor cannot be registered, without a button", () => {
    show([
      pred({ systemId: 2, name: "DVFS", available: false, unavailableReason: "NOT_IN_USE" }),
      pred({ systemId: 3, name: "Y", available: false, unavailableReason: "NOT_PUBLISHED" }),
    ]);
    expect(screen.getByText("Can't add (Retired)")).toBeInTheDocument();
    expect(screen.getByText("Can't add (Not published)")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("counts a PR predecessor of a P System over the Revisions and lists them on click", async () => {
    show([
      pred({
        systemId: 4,
        name: "POM",
        scope: "PR",
        revisions: [
          { revisionId: 8, revisionName: "EVT1", registrationId: 30, status: "INCOMPLETE" },
          { revisionId: 9, revisionName: "EVT2", registrationId: null, status: null },
        ],
      }),
    ]);
    await userEvent.click(screen.getByRole("button", { name: /1\/2 added/ }));
    expect(await screen.findByRole("link", { name: /EVT1/ })).toHaveAttribute(
      "href",
      "/registrations/30",
    );
    expect(screen.getByRole("link", { name: "+ Add" })).toHaveAttribute(
      "href",
      "/projects/7/systems/new?revision=9&system=4",
    );
  });

  it("adds 값 필요 N to a predecessor this registration still waits on", () => {
    show(
      [
        pred({ systemId: 1, name: "TraceX", registrationId: 20, status: "IN_PROGRESS" }),
        pred({ systemId: 2, name: "DVFS", registrationId: 21, status: "IN_PROGRESS" }),
      ],
      { waiting: { 1: 2 } },
    );
    expect(screen.getByText("2 needed")).toHaveAttribute(
      "title",
      "2 fields waiting for this predecessor",
    );
    expect(screen.getAllByText(/needed/)).toHaveLength(1);
  });

  it("shows nothing without predecessors", () => {
    show([]);
    expect(screen.queryByText("Predecessors:")).not.toBeInTheDocument();
  });
});
