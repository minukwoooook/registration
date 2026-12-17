import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { Overview, OverviewRow, OverviewSystemRow } from "../../api/types";
import { server } from "../../mocks/server";
import { API, newQueryClient } from "../../test/render";
import { ProjectPickerDrawer } from "./ProjectPickerDrawer";

const row = (projectId: number, name: string): OverviewRow => ({
  projectId,
  code: `P${projectId}`,
  displayName: name,
  plmName: null,
  productType: "SOC",
  status: "ONGOING",
  revisionCount: 0,
  praDate: null,
  revisions: [],
  counts: { registered: 0, inProgress: 0, incomplete: 0, addNeeded: 0 },
  tasks: [],
});
const DATA: Overview = { rows: [row(1, "A칩"), row(2, "B칩")], systemRows: [] };
// Jira (P) is already added to A칩.
const JIRA: OverviewSystemRow = {
  systemId: 4,
  name: "Jira",
  scope: "P",
  ownerNames: [],
  counts: { inProgress: 1, incomplete: 0, done: 0, deactivated: 0, addNeeded: 0 },
  chips: [
    {
      projectId: 1,
      displayName: "A칩",
      revisionId: null,
      revisionName: null,
      registrationId: 20,
      status: "IN_PROGRESS",
    },
  ],
};

let seen: URLSearchParams[] = [];
function show(system: OverviewSystemRow) {
  seen = [];
  server.use(
    http.get(`${API}/overview`, ({ request }) => {
      seen.push(new URL(request.url).searchParams);
      return HttpResponse.json(DATA);
    }),
  );
  const onLeave = vi.fn();
  const router = createMemoryRouter(
    [
      {
        path: "/overview",
        element: (
          <ProjectPickerDrawer
            system={system}
            team="mine"
            status="ongoing"
            q="칩"
            productType={(c) => (c === "SOC" ? "SoC" : c)}
            onClose={vi.fn()}
            onLeave={onLeave}
          />
        ),
      },
      { path: "*", element: <p>다른 화면</p> },
    ],
    { initialEntries: ["/overview"] },
  );
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, onLeave };
}

describe("ProjectPickerDrawer (S1 System 기준 [+ Project에 추가])", () => {
  it("lists the Projects of the list's Project filters", async () => {
    show(JIRA);
    expect(await screen.findByRole("button", { name: "P2 B칩 Select" })).toBeInTheDocument();
    expect(seen[0].get("view")).toBe("project");
    expect(seen[0].get("team")).toBe("mine");
    expect(seen[0].get("status")).toBe("ongoing");
    expect(seen[0].get("q")).toBe("칩");
    expect(screen.getByText("Current Project range · Ongoing · My team")).toBeInTheDocument();
    expect(screen.getByLabelText("Search Projects to add to")).toHaveValue("칩");
  });

  it("opens S5 where the P System is already added, S4 elsewhere", async () => {
    const { router, onLeave } = show(JIRA);
    const added = await screen.findByRole("button", { name: "P1 A칩 Enter details" });
    expect(added).toHaveTextContent("P1A칩 · SoC · Registered");
    await userEvent.click(added);
    expect(router.state.location.pathname).toBe("/registrations/20");
    expect(onLeave).toHaveBeenCalled();
  });

  it("opens S4 with the System picked, a PR System even where it is added", async () => {
    const { router } = show({ ...JIRA, scope: "PR" });
    await userEvent.click(await screen.findByRole("button", { name: "P1 A칩 Select" }));
    expect(router.state.location.pathname).toBe("/projects/1/systems/new");
    expect(router.state.location.search).toBe("?system=4");
  });

  it("searches again as you type", async () => {
    show(JIRA);
    await screen.findByRole("button", { name: "P2 B칩 Select" });
    await userEvent.clear(screen.getByLabelText("Search Projects to add to"));
    await userEvent.type(screen.getByLabelText("Search Projects to add to"), "B");
    await waitFor(() => expect(seen[seen.length - 1].get("q")).toBe("B"));
  });
});
