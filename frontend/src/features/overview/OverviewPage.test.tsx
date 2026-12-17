import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import type { Overview, OverviewRow, OverviewSystemRow } from "../../api/types";
import { overviewUrl } from "../../app/overviewReturn";
import { server } from "../../mocks/server";
import { CARD, LOOKUPS } from "../../test/projectFixtures";
import { hangulIn } from "../../test/hangul";
import { API, newQueryClient } from "../../test/render";
import { OverviewPage } from "./OverviewPage";

const ROW: OverviewRow = {
  projectId: 1,
  code: "PRJ1",
  displayName: "A칩",
  plmName: null,
  productType: "SOC",
  status: "ONGOING",
  revisionCount: 2,
  praDate: "2026-07-22",
  revisions: [],
  counts: { registered: 2, inProgress: 1, incomplete: 1, addNeeded: 0 },
  tasks: [
    {
      kind: "INCOMPLETE",
      systemId: 3,
      systemName: "DVFS",
      revisionId: null,
      revisionName: null,
      registrationId: 31,
      missingCount: 1,
      daysLeft: null,
      recommend: [],
    },
  ],
};
// B칩 has nothing left to do.
const IDLE: OverviewRow = {
  ...ROW,
  projectId: 2,
  code: "PRJ2",
  displayName: "B칩",
  counts: { registered: 1, inProgress: 1, incomplete: 0, addNeeded: 0 },
  tasks: [],
};
const SYSTEM_ROW = (systemId: number, name: string, chips: OverviewSystemRow["chips"]) => ({
  systemId,
  name,
  scope: "PR" as const,
  ownerNames: [],
  counts: { inProgress: 1, incomplete: chips.length, done: 0, deactivated: 0, addNeeded: 0 },
  chips,
});
const DATA: Overview = {
  rows: [ROW, IDLE],
  systemRows: [
    SYSTEM_ROW(3, "DVFS", [
      {
        projectId: 1,
        displayName: "A칩",
        revisionId: 4,
        revisionName: "EVT0",
        registrationId: 31,
        status: "INCOMPLETE",
        missingCount: 1,
      },
    ]),
    SYSTEM_ROW(4, "JIRA", []),
  ],
};
let data: Overview = DATA;

let seen: URLSearchParams[] = [];

function show(path = "/overview", body: Overview = DATA) {
  seen = [];
  data = body;
  server.use(
    http.get(`${API}/lookups`, () =>
      HttpResponse.json({
        ...LOOKUPS,
        systems: [
          { systemId: 3, name: "DVFS", scope: "PR", group: "Power" },
          { systemId: 4, name: "JIRA", scope: "P", group: "Tools" },
          { systemId: 5, name: "OLD", scope: "P", group: null },
        ],
        systemGroups: ["Power", "Tools"],
      }),
    ),
    http.get(`${API}/overview`, ({ request }) => {
      seen.push(new URL(request.url).searchParams);
      return HttpResponse.json(data);
    }),
    http.get(`${API}/projects/1/hub`, () =>
      HttpResponse.json({
        project: CARD,
        revisions: [],
        commonSystems: [
          {
            systemId: 3,
            name: "DVFS",
            group: "Power",
            registrationId: 31,
            status: "INCOMPLETE",
            missingCount: 1,
          },
        ],
        revisionMatrix: [],
        recommendedOnly: [],
      }),
    ),
  );
  const router = createMemoryRouter(
    [
      {
        path: "/overview",
        element: (
          <div data-scroll-root style={{ overflow: "auto", height: 300 }}>
            <OverviewPage />
          </div>
        ),
      },
      { path: "/projects/:pid", element: <p>허브</p> },
      { path: "/registrations/:rid", element: <p>입력 화면</p> },
      { path: "/projects/new", element: <p>신규 Project</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const last = () => seen[seen.length - 1];

afterEach(() => sessionStorage.clear());

describe("OverviewPage (S1 Project System 현황)", () => {
  it("defaults to every team's ongoing Projects in the Project view, with no alert bar", async () => {
    show();
    expect(await screen.findByText("A칩")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Project Systems" })).toBeInTheDocument();
    expect(
      screen.getByText("Find a Project, then add the Systems it needs or enter their details."),
    ).toBeInTheDocument();
    expect(last().get("view")).toBe("project");
    expect(last().get("team")).toBe("all");
    expect(last().get("status")).toBe("ongoing");
    expect(screen.queryByText("Project 알림")).not.toBeInTheDocument(); // ADR-0038
    expect(screen.getByRole("radio", { name: "Ongoing Projects" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "All teams" })).toBeChecked();
  });

  it("keeps the filters in the URL and refetches", async () => {
    const router = show();
    await screen.findByText("A칩");
    await userEvent.click(screen.getByText("My team"));
    await waitFor(() => expect(last().get("team")).toBe("mine"));
    expect(router.state.location.search).toContain("team=mine");
    expect(screen.getByRole("radio", { name: "My team" })).toBeChecked();

    await userEvent.click(screen.getByText("All"));
    await waitFor(() => expect(last().get("status")).toBe("all"));
    expect(router.state.location.search).toContain("status=all");

    await userEvent.type(screen.getByLabelText("Search Projects"), "칩");
    await waitFor(() => expect(last().get("q")).toBe("칩"));
    expect(overviewUrl()).toContain("q=%EC%B9%A9");
  });

  it("puts tabs, search, filters, the list heading and the table in one panel", async () => {
    show();
    await screen.findByText("A칩");
    const panel = screen.getByRole("region", { name: "Projects" });
    const order = [
      screen.getByRole("tab", { name: "By Project" }),
      screen.getByLabelText("Search Projects"),
      screen.getByRole("radio", { name: "Ongoing Projects" }),
      screen.getByRole("heading", { level: 2, name: "Projects" }),
      screen.getByRole("table"),
    ];
    for (const el of order) expect(panel).toContainElement(el);
    for (let i = 1; i < order.length; i++)
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    expect(screen.getByText("Can't find a Project? Add it at the top right.")).toBeInTheDocument();
  });

  it("opens the System range under [상세 필터] and keeps it open in the URL", async () => {
    const router = show();
    await screen.findByText("A칩");
    expect(screen.queryByLabelText("System filter")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "More filters" }));
    expect(router.state.location.search).toContain("adv=1");
    expect(screen.getByRole("button", { name: "More filters" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await userEvent.click(screen.getByLabelText("System filter"));
    await userEvent.click(await screen.findByTitle("DVFS"));
    await waitFor(() => expect(last().get("system")).toBe("3"));
    expect(screen.getByRole("button", { name: "More filters (on)" })).toBeInTheDocument();
    expect(screen.getByText("2 ongoing Projects · DVFS")).toBeInTheDocument();
  });

  it("lets the System filter go by picking System 전체, as the group filter does (P9ze)", async () => {
    const router = show("/overview?system=3&adv=1");
    await screen.findByText("A칩");
    const panel = screen.getByRole("region", { name: "Projects" });
    expect(panel.querySelector(".ant-select-clear")).toBeNull();
    await userEvent.click(screen.getByLabelText("System filter"));
    await userEvent.click(await screen.findByTitle("All Systems"));
    await waitFor(() => expect(router.state.location.search).not.toContain("system="));
    expect(last().get("system")).toBeNull();
  });

  it("narrows the System choices to the group and lets a System outside it go", async () => {
    const router = show("/overview?system=3&adv=1");
    await screen.findByText("A칩");
    await userEvent.click(screen.getByLabelText("System Group filter"));
    await userEvent.click(await screen.findByTitle("Tools"));
    await waitFor(() => expect(last().get("systemGroup")).toBe("Tools"));
    expect(router.state.location.search).toContain("group=Tools");
    // DVFS is not in Tools: the System filter is let go
    expect(router.state.location.search).not.toContain("system=");
    expect(last().get("system")).toBeNull();

    await userEvent.click(screen.getByLabelText("System filter"));
    expect(await screen.findByTitle("JIRA")).toBeInTheDocument();
    expect(screen.queryByTitle("DVFS")).not.toBeInTheDocument();
    expect(screen.queryByTitle("OLD")).not.toBeInTheDocument();
  });

  it("keeps a System of the picked group and filters unclassified Systems", async () => {
    const router = show("/overview?system=5&adv=1");
    await screen.findByText("A칩");
    await userEvent.click(screen.getByLabelText("System Group filter"));
    await userEvent.click(await screen.findByTitle("Ungrouped"));
    await waitFor(() => expect(last().get("systemGroup")).toBe("__NONE__"));
    expect(last().get("system")).toBe("5");
    expect(router.state.location.search).toContain("system=5");
  });

  it("folds the summary by default and sums the shown rows, per view", async () => {
    const router = show();
    await screen.findByText("A칩");
    expect(screen.queryByRole("region", { name: "Summary" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Summary" }));
    expect(router.state.location.search).toContain("summary=1");
    const stats = screen.getByRole("region", { name: "Summary" });
    expect(stats).toHaveTextContent("Project2");
    expect(stats).toHaveTextContent("Registered2");
    expect(stats).toHaveTextContent("Needs input1");
    expect(stats).toHaveTextContent("Needs adding0");
    // a PM action above zero stands out in orange
    expect(within(stats).getByText("Needs input")).toHaveStyle({ color: "#a85524" });
    expect(within(stats).getByText("Needs adding")).not.toHaveStyle({ color: "#a85524" });
    await userEvent.click(screen.getByRole("tab", { name: "By System" }));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Summary" })).toHaveTextContent("System2"),
    );
  });

  it("drops the rows with nothing to do with 할 일 있는 Project만, the summary too", async () => {
    const router = show("/overview?summary=1");
    await screen.findByText("B칩");
    await userEvent.click(screen.getByRole("checkbox", { name: "Only Projects with to-dos" }));
    expect(router.state.location.search).toContain("todo=1");
    expect(screen.queryByText("B칩")).not.toBeInTheDocument();
    expect(screen.getByText("A칩")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Summary" })).toHaveTextContent("Project1");
    expect(screen.getByText("1 ongoing Project")).toBeInTheDocument();
  });

  it("switches to the System view: its own search and group, the Project filters still apply", async () => {
    const router = show();
    await screen.findByText("A칩");
    await userEvent.click(screen.getByRole("tab", { name: "By System" }));
    expect(await screen.findByRole("link", { name: "JIRA" })).toBeInTheDocument();
    expect(router.state.location.search).toContain("view=system");
    expect(last().get("view")).toBe("system");
    expect(
      screen.getByText(
        "Find a System, enter its details per Project and Revision, or add it to a Project.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Search Projects")).toHaveAttribute(
      "placeholder",
      "Narrow by Project name or code (optional)",
    );
    expect(screen.queryByRole("button", { name: "More filters" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("System Group filter")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Search Systems"), "jir");
    expect(router.state.location.search).toContain("sq=jir");
    expect(screen.queryByRole("link", { name: "DVFS" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "JIRA" })).toBeInTheDocument();
    expect(last().get("q")).toBeNull(); // the System search is not sent

    await userEvent.clear(screen.getByLabelText("Search Systems"));
    await userEvent.click(screen.getByRole("checkbox", { name: "Only Systems with to-dos" }));
    expect(screen.queryByRole("link", { name: "JIRA" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "DVFS" })).toBeInTheDocument();
    expect(screen.getByText("1 System · Ongoing Projects")).toBeInTheDocument();
  });

  it("has no [초기화] in the filter row (screens.md → S1)", async () => {
    show();
    await screen.findByText("A칩");
    expect(screen.queryByRole("button", { name: /초기화|Reset/i })).not.toBeInTheDocument();
  });

  it("opens the hub from the Project Code and remembers the list address", async () => {
    const router = show("/overview?team=mine&adv=1");
    await userEvent.click(await screen.findByRole("link", { name: "PRJ1" }));
    expect(router.state.location.pathname).toBe("/projects/1");
    expect(overviewUrl()).toBe("/overview?team=mine&adv=1&scroll=0");
  });

  it("opens S5 from a 남은 일 card", async () => {
    const router = show();
    await userEvent.click(
      await screen.findByRole("link", { name: "Enter details for DVFS Per Project" }),
    );
    expect(router.state.location.pathname).toBe("/registrations/31");
  });

  it("opens the System preview of a row", async () => {
    show();
    await userEvent.click(await screen.findByRole("button", { name: "View A칩 Systems" }));
    const drawer = await screen.findByRole("dialog", { name: "Quick look at PRJ1 Systems" });
    expect(
      await within(drawer).findByRole("link", { name: "Enter details for DVFS Per Project" }),
    ).toHaveAttribute("href", "/registrations/31");
  });

  it("opens the Project choice from a System row", async () => {
    show("/overview?view=system");
    await userEvent.click(await screen.findByRole("button", { name: "Add JIRA to a Project" }));
    expect(
      await screen.findByRole("dialog", { name: "JIRA · Choose a Project" }),
    ).toBeInTheDocument();
  });

  it("offers to clear the filters or add a Project when nothing matches", async () => {
    const router = show("/overview?team=mine&q=zz", { rows: [], systemRows: [] });
    expect(await screen.findByText("No Projects match.")).toBeInTheDocument();
    const empty = screen.getByText("No Projects match.").closest("div")!;
    expect(within(empty).getByRole("link", { name: "Add Project" })).toHaveAttribute(
      "href",
      "/projects/new",
    );
    await userEvent.click(screen.getByRole("button", { name: "Show all Projects" }));
    await waitFor(() => expect(last().get("status")).toBe("all"));
    expect(router.state.location.search).not.toContain("team=");
    expect(router.state.location.search).not.toContain("q=");
  });

  it("restores the scroll position from the URL", async () => {
    show("/overview?scroll=120");
    await screen.findByText("A칩");
    const root = document.querySelector("[data-scroll-root]")!;
    await waitFor(() => expect(root.scrollTop).toBe(120));
  });

  it("keeps a filter changed after load when the list then scrolls", async () => {
    const router = show();
    await screen.findByText("A칩");
    await userEvent.click(screen.getByRole("tab", { name: "By System" }));
    await waitFor(() => expect(router.state.location.search).toContain("view=system"));
    const root = document.querySelector("[data-scroll-root]")!;
    root.dispatchEvent(new Event("scroll"));
    await waitFor(() => expect(router.state.location.search).toContain("scroll=0"));
    expect(router.state.location.search).toContain("view=system");
  });

  it("links [+ Project 추가] to the new Project screen", async () => {
    show();
    await screen.findByText("A칩");
    expect(screen.getAllByRole("link", { name: "Add Project" })[0]).toHaveAttribute(
      "href",
      "/projects/new",
    );
  });
});

// P9zze (ADR-0040): S1 is in English. Only data keeps its own language (here the Projects' names).
describe("OverviewPage in English (P9zze)", () => {
  const DATA_NAMES = ["A칩", "B칩"];

  it("shows no Korean in the Project view, its filters, summary and System preview", async () => {
    show("/overview?adv=1&summary=1");
    await screen.findByText("A칩");
    expect(hangulIn(document.body, DATA_NAMES)).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "View A칩 Systems" }));
    const drawer = await screen.findByRole("dialog", { name: "Quick look at PRJ1 Systems" });
    await within(drawer).findByRole("link", { name: "Enter details for DVFS Per Project" });
    expect(hangulIn(document.body, DATA_NAMES)).toEqual([]);
  });

  it("shows no Korean in the System view and its Project choice", async () => {
    show("/overview?view=system&summary=1");
    await userEvent.click(await screen.findByRole("button", { name: "Add JIRA to a Project" }));
    const drawer = await screen.findByRole("dialog", { name: "JIRA · Choose a Project" });
    await within(drawer).findAllByRole("button", { name: /Select|Enter details/ });
    expect(hangulIn(document.body, DATA_NAMES)).toEqual([]);
  });

  it("shows no Korean when nothing matches", async () => {
    show("/overview?q=zz", { rows: [], systemRows: [] });
    await screen.findByText("No Projects match.");
    expect(hangulIn(document.body)).toEqual([]);
    await userEvent.click(screen.getByRole("tab", { name: "By System" }));
    await screen.findByRole("button", { name: "Show all Systems" });
    expect(hangulIn(document.body)).toEqual([]);
  });
});
