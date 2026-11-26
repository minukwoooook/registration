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
    expect(
      screen.getByRole("heading", { level: 1, name: "Project System 현황" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Project를 찾고, 필요한 System을 추가하거나 정보를 입력하세요."),
    ).toBeInTheDocument();
    expect(last().get("view")).toBe("project");
    expect(last().get("team")).toBe("all");
    expect(last().get("status")).toBe("ongoing");
    expect(screen.queryByText("Project 알림")).not.toBeInTheDocument(); // ADR-0038
    expect(screen.getByRole("radio", { name: "진행 중 Project" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "전체 팀" })).toBeChecked();
  });

  it("keeps the filters in the URL and refetches", async () => {
    const router = show();
    await screen.findByText("A칩");
    await userEvent.click(screen.getByText("내 팀"));
    await waitFor(() => expect(last().get("team")).toBe("mine"));
    expect(router.state.location.search).toContain("team=mine");
    expect(screen.getByRole("radio", { name: "내 팀" })).toBeChecked();

    await userEvent.click(screen.getByText("전체"));
    await waitFor(() => expect(last().get("status")).toBe("all"));
    expect(router.state.location.search).toContain("status=all");

    await userEvent.type(screen.getByLabelText("Project 검색"), "칩");
    await waitFor(() => expect(last().get("q")).toBe("칩"));
    expect(overviewUrl()).toContain("q=%EC%B9%A9");
  });

  it("puts tabs, search, filters, the list heading and the table in one panel", async () => {
    show();
    await screen.findByText("A칩");
    const panel = screen.getByRole("region", { name: "Project 목록" });
    const order = [
      screen.getByRole("tab", { name: "Project 기준" }),
      screen.getByLabelText("Project 검색"),
      screen.getByRole("radio", { name: "진행 중 Project" }),
      screen.getByRole("heading", { level: 2, name: "Project 목록" }),
      screen.getByRole("table"),
    ];
    for (const el of order) expect(panel).toContainElement(el);
    for (let i = 1; i < order.length; i++)
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    expect(screen.getByText("찾는 Project가 없다면 오른쪽 위에서 추가하세요.")).toBeInTheDocument();
  });

  it("opens the System range under [상세 필터] and keeps it open in the URL", async () => {
    const router = show();
    await screen.findByText("A칩");
    expect(screen.queryByLabelText("System 필터")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "상세 필터" }));
    expect(router.state.location.search).toContain("adv=1");
    expect(screen.getByRole("button", { name: "상세 필터" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await userEvent.click(screen.getByLabelText("System 필터"));
    await userEvent.click(await screen.findByTitle("DVFS"));
    await waitFor(() => expect(last().get("system")).toBe("3"));
    expect(screen.getByRole("button", { name: "상세 필터 적용 중" })).toBeInTheDocument();
    expect(screen.getByText("진행 중 Project 2개 · DVFS")).toBeInTheDocument();
  });

  it("lets the System filter go by picking System 전체, as the group filter does (P9ze)", async () => {
    const router = show("/overview?system=3&adv=1");
    await screen.findByText("A칩");
    const panel = screen.getByRole("region", { name: "Project 목록" });
    expect(panel.querySelector(".ant-select-clear")).toBeNull();
    await userEvent.click(screen.getByLabelText("System 필터"));
    await userEvent.click(await screen.findByTitle("System 전체"));
    await waitFor(() => expect(router.state.location.search).not.toContain("system="));
    expect(last().get("system")).toBeNull();
  });

  it("narrows the System choices to the group and lets a System outside it go", async () => {
    const router = show("/overview?system=3&adv=1");
    await screen.findByText("A칩");
    await userEvent.click(screen.getByLabelText("System Group 필터"));
    await userEvent.click(await screen.findByTitle("Tools"));
    await waitFor(() => expect(last().get("systemGroup")).toBe("Tools"));
    expect(router.state.location.search).toContain("group=Tools");
    // DVFS is not in Tools: the System filter is let go
    expect(router.state.location.search).not.toContain("system=");
    expect(last().get("system")).toBeNull();

    await userEvent.click(screen.getByLabelText("System 필터"));
    expect(await screen.findByTitle("JIRA")).toBeInTheDocument();
    expect(screen.queryByTitle("DVFS")).not.toBeInTheDocument();
    expect(screen.queryByTitle("OLD")).not.toBeInTheDocument();
  });

  it("keeps a System of the picked group and filters unclassified Systems", async () => {
    const router = show("/overview?system=5&adv=1");
    await screen.findByText("A칩");
    await userEvent.click(screen.getByLabelText("System Group 필터"));
    await userEvent.click(await screen.findByTitle("미분류"));
    await waitFor(() => expect(last().get("systemGroup")).toBe("__NONE__"));
    expect(last().get("system")).toBe("5");
    expect(router.state.location.search).toContain("system=5");
  });

  it("folds the summary by default and sums the shown rows, per view", async () => {
    const router = show();
    await screen.findByText("A칩");
    expect(screen.queryByRole("region", { name: "현황 요약" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "현황 요약" }));
    expect(router.state.location.search).toContain("summary=1");
    const stats = screen.getByRole("region", { name: "현황 요약" });
    expect(stats).toHaveTextContent("Project2");
    expect(stats).toHaveTextContent("등록 완료2");
    expect(stats).toHaveTextContent("입력 필요1");
    expect(stats).toHaveTextContent("추가 필요0");
    // a PM action above zero stands out in orange
    expect(within(stats).getByText("입력 필요")).toHaveStyle({ color: "#a85524" });
    expect(within(stats).getByText("추가 필요")).not.toHaveStyle({ color: "#a85524" });
    await userEvent.click(screen.getByRole("tab", { name: "System 기준" }));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "현황 요약" })).toHaveTextContent("System2"),
    );
  });

  it("drops the rows with nothing to do with 할 일 있는 Project만, the summary too", async () => {
    const router = show("/overview?summary=1");
    await screen.findByText("B칩");
    await userEvent.click(screen.getByRole("checkbox", { name: "할 일 있는 Project만" }));
    expect(router.state.location.search).toContain("todo=1");
    expect(screen.queryByText("B칩")).not.toBeInTheDocument();
    expect(screen.getByText("A칩")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "현황 요약" })).toHaveTextContent("Project1");
    expect(screen.getByText("진행 중 Project 1개")).toBeInTheDocument();
  });

  it("switches to the System view: its own search and group, the Project filters still apply", async () => {
    const router = show();
    await screen.findByText("A칩");
    await userEvent.click(screen.getByRole("tab", { name: "System 기준" }));
    expect(await screen.findByRole("link", { name: "JIRA" })).toBeInTheDocument();
    expect(router.state.location.search).toContain("view=system");
    expect(last().get("view")).toBe("system");
    expect(
      screen.getByText(
        "System을 찾고, Project·Revision별로 정보를 입력하거나 필요한 Project에 추가하세요.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Project 검색")).toHaveAttribute(
      "placeholder",
      "Project 이름·Code로 범위 좁히기 (선택)",
    );
    expect(screen.queryByRole("button", { name: "상세 필터" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("System Group 필터")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("System 검색"), "jir");
    expect(router.state.location.search).toContain("sq=jir");
    expect(screen.queryByRole("link", { name: "DVFS" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "JIRA" })).toBeInTheDocument();
    expect(last().get("q")).toBeNull(); // the System search is not sent

    await userEvent.clear(screen.getByLabelText("System 검색"));
    await userEvent.click(screen.getByRole("checkbox", { name: "할 일 있는 System만" }));
    expect(screen.queryByRole("link", { name: "JIRA" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "DVFS" })).toBeInTheDocument();
    expect(screen.getByText("System 1개 · 진행 중 Project 범위")).toBeInTheDocument();
  });

  it("has no [초기화] in the filter row (screens.md → S1)", async () => {
    show();
    await screen.findByText("A칩");
    expect(screen.queryByRole("button", { name: /초기화/ })).not.toBeInTheDocument();
  });

  it("opens the hub from the Project name and remembers the list address", async () => {
    const router = show("/overview?team=mine&adv=1");
    await userEvent.click(await screen.findByRole("link", { name: "A칩" }));
    expect(router.state.location.pathname).toBe("/projects/1");
    expect(overviewUrl()).toBe("/overview?team=mine&adv=1&scroll=0");
  });

  it("opens S5 from a 남은 일 card", async () => {
    const router = show();
    await userEvent.click(await screen.findByRole("link", { name: "DVFS Project 공통 정보 입력" }));
    expect(router.state.location.pathname).toBe("/registrations/31");
  });

  it("opens the System preview of a row", async () => {
    show();
    await userEvent.click(await screen.findByRole("button", { name: "A칩 System 보기" }));
    const drawer = await screen.findByRole("dialog", { name: "A칩 System 빠른 확인" });
    expect(
      await within(drawer).findByRole("link", { name: "DVFS Project 공통 정보 입력으로" }),
    ).toHaveAttribute("href", "/registrations/31");
  });

  it("opens the Project choice from a System row", async () => {
    show("/overview?view=system");
    await userEvent.click(await screen.findByRole("button", { name: "JIRA Project에 추가" }));
    expect(await screen.findByRole("dialog", { name: "JIRA · Project 선택" })).toBeInTheDocument();
  });

  it("offers to clear the filters or add a Project when nothing matches", async () => {
    const router = show("/overview?team=mine&q=zz", { rows: [], systemRows: [] });
    expect(await screen.findByText("조건에 맞는 Project가 없습니다.")).toBeInTheDocument();
    const empty = screen.getByText("조건에 맞는 Project가 없습니다.").closest("div")!;
    expect(within(empty).getByRole("link", { name: "Project 추가" })).toHaveAttribute(
      "href",
      "/projects/new",
    );
    await userEvent.click(screen.getByRole("button", { name: "전체 Project 보기" }));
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
    await userEvent.click(screen.getByRole("tab", { name: "System 기준" }));
    await waitFor(() => expect(router.state.location.search).toContain("view=system"));
    const root = document.querySelector("[data-scroll-root]")!;
    root.dispatchEvent(new Event("scroll"));
    await waitFor(() => expect(router.state.location.search).toContain("scroll=0"));
    expect(router.state.location.search).toContain("view=system");
  });

  it("links [+ Project 추가] to the new Project screen", async () => {
    show();
    await screen.findByText("A칩");
    expect(screen.getAllByRole("link", { name: "Project 추가" })[0]).toHaveAttribute(
      "href",
      "/projects/new",
    );
  });
});
