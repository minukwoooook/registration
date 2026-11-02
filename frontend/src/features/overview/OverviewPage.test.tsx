import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import type { Overview } from "../../api/types";
import { overviewUrl } from "../../app/overviewReturn";
import { server } from "../../mocks/server";
import { LOOKUPS } from "../../test/projectFixtures";
import { API, newQueryClient } from "../../test/render";
import { OverviewPage } from "./OverviewPage";

const DATA: Overview = {
  alerts: [],
  rows: [
    {
      projectId: 1,
      code: "PRJ1",
      displayName: "A칩",
      plmName: null,
      productType: "SOC",
      revisionCount: 2,
      praDate: "2026-07-22",
      counts: { registered: 2, inProgress: 1, incomplete: 1, addNeeded: 0 },
    },
  ],
  systemRows: [
    {
      systemId: 3,
      name: "DVFS",
      scope: "PR",
      ownerNames: [],
      counts: {
        inProgress: 1,
        incomplete: 0,
        done: 0,
        deactivated: 0,
        addNeeded: 0,
      },
      chips: [],
    },
  ],
};

let seen: URLSearchParams[] = [];

function show(path = "/overview") {
  seen = [];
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
      return HttpResponse.json(DATA);
    }),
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
  it("defaults to every team's ongoing Projects in the Project view", async () => {
    show();
    expect(await screen.findByText("A칩")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Project System 현황" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Project를 눌러 System을 추가하고 정보를 입력하세요. 입력 필요 건수는 아래 표에서 확인할 수 있습니다.",
      ),
    ).toBeInTheDocument();
    expect(last().get("view")).toBe("project");
    expect(last().get("team")).toBe("all");
    expect(last().get("status")).toBe("ongoing");
    expect(screen.getByText("Project 알림")).toBeInTheDocument();
  });

  it("keeps the filters in the URL and refetches", async () => {
    const router = show();
    await screen.findByText("A칩");
    await userEvent.click(screen.getByText("내 팀"));
    await waitFor(() => expect(last().get("team")).toBe("mine"));
    expect(router.state.location.search).toContain("team=mine");
    expect(screen.getByRole("radio", { name: "내 팀" })).toBeChecked();
    expect(screen.getByText("· 내 팀")).toBeInTheDocument(); // the alert bar's scope

    await userEvent.click(screen.getByText("전체"));
    await waitFor(() => expect(last().get("status")).toBe("all"));
    expect(router.state.location.search).toContain("status=all");

    await userEvent.type(screen.getByLabelText("Project · 별칭 검색"), "칩");
    await waitFor(() => expect(last().get("q")).toBe("칩"));
    expect(overviewUrl()).toContain("q=%EC%B9%A9");
  });

  it("adds the System column and the 값 비교 line with a System filter", async () => {
    show("/overview?system=3");
    await screen.findByText("A칩");
    expect(last().get("system")).toBe("3");
    // the rows are those where it is added or 추가 필요 (spec.md → Project System 현황 페이지)
    expect(screen.getByText("DVFS가 추가되었거나 추가 필요인 Project 1건")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "DVFS 값 비교 →" })).toHaveAttribute(
      "href",
      "/systems/3",
    );
  });

  it("lets the System filter go by picking System 전체, as the group filter does (P9ze)", async () => {
    const router = show("/overview?system=3");
    await screen.findByText("A칩");
    const filter = screen.getByRole("region", { name: "Project 목록" });
    expect(filter.querySelector(".ant-select-clear")).toBeNull();
    await userEvent.click(screen.getByLabelText("System 필터"));
    await userEvent.click(await screen.findByTitle("System 전체"));
    await waitFor(() => expect(router.state.location.search).not.toContain("system="));
    expect(last().get("system")).toBeNull();
  });

  it("wraps the System axis as one piece, label included (P9ze)", async () => {
    show();
    await screen.findByText("A칩");
    const axis = screen.getByText("System 범위").closest(".reg-filter-axis");
    expect(axis).not.toBeNull();
    expect(axis!.querySelector(".reg-filter-divider")).not.toBeNull(); // wraps with it
    expect(axis).toContainElement(screen.getByLabelText("System Group 필터"));
    expect(axis).toContainElement(screen.getByLabelText("System 필터"));
  });

  it("filters by System Group and names it in the alert bar's scope", async () => {
    const router = show("/overview?system=3");
    await screen.findByText("A칩");
    expect(screen.getByText("System 범위")).toBeInTheDocument();
    expect(screen.getByText("· DVFS")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("System Group 필터"));
    await userEvent.click(await screen.findByTitle("Tools"));
    await waitFor(() => expect(last().get("systemGroup")).toBe("Tools"));
    expect(router.state.location.search).toContain("group=Tools");
    // DVFS is not in Tools: the System filter is let go
    expect(router.state.location.search).not.toContain("system=");
    expect(last().get("system")).toBeNull();
    expect(screen.getByText("· Tools 그룹")).toBeInTheDocument();
    expect(screen.queryByText(/그룹 System 기준/)).not.toBeInTheDocument(); // ADR-0030

    await userEvent.click(screen.getByLabelText("System 필터"));
    expect(await screen.findByTitle("JIRA")).toBeInTheDocument();
    expect(screen.queryByTitle("DVFS")).not.toBeInTheDocument();
    expect(screen.queryByTitle("OLD")).not.toBeInTheDocument();
  });

  it("keeps a System of the picked group and filters unclassified Systems", async () => {
    const router = show("/overview?system=5");
    await screen.findByText("A칩");
    await userEvent.click(screen.getByLabelText("System Group 필터"));
    await userEvent.click(await screen.findByTitle("미분류"));
    await waitFor(() => expect(last().get("systemGroup")).toBe("__NONE__"));
    expect(last().get("system")).toBe("5");
    expect(router.state.location.search).toContain("system=5");
    expect(screen.getByText("· 미분류 · OLD")).toBeInTheDocument();
  });

  it("puts the summary and the alerts above the data panel of tabs, filters and table (P9ze)", async () => {
    show();
    await screen.findByText("A칩");
    const tab = screen.getByRole("tab", { name: "Project 기준" });
    const search = screen.getByLabelText("Project · 별칭 검색");
    const stats = screen.getByRole("region", { name: "현황 요약" });
    const alerts = screen.getByText("Project 알림");
    const table = screen.getByRole("table");
    const toggle = screen.getByRole("radio", { name: "진행 중 Project" });
    const group = screen.getByLabelText("System Group 필터");
    for (const [a, b] of [
      [stats, alerts],
      [alerts, tab],
      // the search, the toggles and the group / System filters sit under the tabs, above the table
      [tab, search],
      [tab, toggle],
      [tab, group],
      [search, table],
      [toggle, table],
      [group, table],
    ])
      expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const panel = screen.getByRole("region", { name: "Project 목록" });
    for (const el of [tab, search, toggle, group, table]) expect(panel).toContainElement(el);
    for (const el of [stats, alerts]) expect(panel).not.toContainElement(el);
    expect(screen.getByRole("radio", { name: "진행 중 Project" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "전체 팀" })).toBeChecked();
  });

  it("switches to the System view", async () => {
    const router = show();
    await screen.findByText("A칩");
    await userEvent.click(screen.getByRole("tab", { name: "System 기준" }));
    expect(await screen.findByText("DVFS")).toBeInTheDocument();
    expect(router.state.location.search).toContain("view=system");
    expect(last().get("view")).toBe("system");
  });

  it("sums the shown rows in the summary panel, per view", async () => {
    const router = show();
    await screen.findByText("A칩");
    const stats = screen.getByRole("region", { name: "현황 요약" });
    expect(stats).toHaveTextContent("Project1");
    expect(stats).toHaveTextContent("등록 완료1");
    expect(stats).toHaveTextContent("입력 필요1");
    expect(stats).toHaveTextContent("추가 필요0");
    expect(stats).not.toHaveTextContent("곧 추가 필요");
    // a PM action above zero stands out in orange
    expect(within(stats).getByText("입력 필요")).toHaveStyle({ color: "#a85524" });
    expect(within(stats).getByText("추가 필요")).not.toHaveStyle({ color: "#a85524" });
    expect(stats).not.toHaveTextContent("지원 기간 중인 등록");
    await userEvent.click(screen.getByRole("tab", { name: "System 기준" }));
    await waitFor(() => expect(router.state.location.search).toContain("view=system"));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "현황 요약" })).toHaveTextContent("System1"),
    );
    expect(screen.getByText("System 1개")).toBeInTheDocument();
  });

  it("shows how many rows are shown under the table", async () => {
    show();
    await screen.findByText("A칩");
    expect(screen.getByText("Project 1개")).toBeInTheDocument();
  });

  it("has no [초기화] in the filter row (screens.md → S1)", async () => {
    show();
    await screen.findByText("A칩");
    expect(screen.queryByRole("button", { name: /초기화/ })).not.toBeInTheDocument();
  });

  it("opens the hub from a row and remembers the list address", async () => {
    const router = show("/overview?team=mine&sort=incomplete&order=desc");
    await userEvent.click(await screen.findByText("A칩"));
    expect(router.state.location.pathname).toBe("/projects/1");
    expect(overviewUrl()).toBe("/overview?team=mine&sort=incomplete&order=desc&scroll=0");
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
    await userEvent.click(screen.getByRole("tab", { name: "System 기준" }));
    await waitFor(() => expect(router.state.location.search).toContain("view=system"));
    const root = document.querySelector("[data-scroll-root]")!;
    root.dispatchEvent(new Event("scroll"));
    await waitFor(() => expect(router.state.location.search).toContain("scroll=0"));
    expect(router.state.location.search).toContain("view=system");
  });

  it("links [+ Project] to the new Project screen", async () => {
    show();
    await screen.findByText("A칩");
    expect(screen.getByRole("link", { name: "+ Project" })).toHaveAttribute(
      "href",
      "/projects/new",
    );
  });
});
