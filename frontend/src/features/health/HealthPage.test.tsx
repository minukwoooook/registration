import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import type { Heatmap, Job } from "../../api/types";
import { server } from "../../mocks/server";
import { LOOKUPS } from "../../test/projectFixtures";
import { API, newQueryClient } from "../../test/render";
import { HealthPage } from "./HealthPage";

const DATA: Heatmap = {
  summary: { ERROR: 1, WARNING: 0, INCOMPLETE: 2, OK: 5, DONE: 0, DEACTIVATED: 1 },
  columns: [{ systemId: 3, name: "DVFS", scope: "PR" }],
  rows: [
    {
      projectId: 10,
      displayName: "A칩",
      productType: "SOC",
      cells: {
        "3": {
          state: "ERROR",
          detail: [
            {
              registrationId: 31,
              revisionName: "EVT1",
              state: "ERROR",
              message: "spec 경로 없음",
              streak: 2,
              checkedAt: "2026-10-05T14:00:00",
              noCheck: false,
            },
          ],
        },
      },
    },
  ],
  checkedAt: "2026-10-05T14:00:00",
  projectOptions: [
    { projectId: 10, displayName: "A칩" },
    { projectId: 11, displayName: "B센서" },
  ],
};

const job = (over: Partial<Job>): Job => ({
  jobId: 7,
  type: "HEALTH_ALL",
  status: "RUNNING",
  total: 2,
  done: 1,
  startedAt: "2026-10-05T14:10:00",
  finishedAt: null,
  error: null,
  ...over,
});

let seen: URLSearchParams[] = [];

function show(path = "/health", jobs: Job[] = []) {
  seen = [];
  const calls: string[] = [];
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
    http.get(`${API}/health/heatmap`, ({ request }) => {
      seen.push(new URL(request.url).searchParams);
      return HttpResponse.json(DATA);
    }),
    http.post(`${API}/health/run-all`, () => {
      calls.push("run-all");
      return HttpResponse.json({ jobId: 7 }, { status: 202 });
    }),
    http.get(`${API}/jobs/7`, () => HttpResponse.json(jobs.length > 1 ? jobs.shift() : jobs[0])),
    http.post(`${API}/health/31/run`, () => {
      calls.push("run 31");
      return HttpResponse.json({
        status: "OK",
        message: "문제 없음",
        streak: 0,
        checkedAt: "2026-10-05T14:20:00",
      });
    }),
    http.get(`${API}/health/31/history`, () =>
      HttpResponse.json({
        entries: [
          { status: "FAIL", message: "spec 경로 없음", checkedAt: "2026-10-05T14:00:00" },
          { status: "FAIL", message: "spec 경로 없음", checkedAt: "2026-10-05T13:00:00" },
        ],
        nextCursor: null,
      }),
    ),
  );
  const router = createMemoryRouter(
    [
      { path: "/health", element: <HealthPage /> },
      { path: "/registrations/:id", element: <p>입력 화면</p> },
      { path: "/projects/:pid", element: <p>허브</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, calls };
}

const last = () => seen[seen.length - 1];

describe("HealthPage (S6 시스템 현황)", () => {
  it("defaults to every team's ongoing Projects by Project, with counts and a legend", async () => {
    show();
    expect(await screen.findByLabelText("DVFS: 오류")).toBeInTheDocument();
    expect(Object.fromEntries(last())).toEqual({
      view: "project",
      team: "all",
      status: "ongoing",
    });
    const cards = screen.getByRole("region", { name: "상태별 건수" });
    expect(within(cards).getAllByRole("button")).toHaveLength(6);
    expect(within(cards).getByRole("button", { name: /입력 필요\s*2/ })).toBeInTheDocument();
    expect(within(cards).getByText("필수 입력이 빈 건")).toBeInTheDocument();
    expect(
      screen.getByText("추가된 System 기준 · 요약 칸을 누르면 그 상태만 필터"),
    ).toBeInTheDocument();
    expect(screen.getByText(/정상에는 체크 쿼리 없는 등록 완료 포함/)).toBeInTheDocument();
    expect(within(cards).getByRole("button", { name: /지원 종료\s*0/ })).toBeInTheDocument();
    const legend = screen.getByRole("list", { name: "범례" });
    expect(
      within(legend)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["오류", "경고", "입력 필요", "정상", "지원 종료", "비활성", "추가 전"]);
    expect(within(legend).getByText("입력 필요").closest("li")).toHaveStyle({ color: "#a85524" });
    expect(
      screen.getByText(/칸 우선순위: 오류 > 경고 > 입력 필요 > 정상 > 지원 종료 > 비활성/),
    ).toBeInTheDocument();
    expect(screen.getByText("체크 10-05 14:00 · 매시간")).toBeInTheDocument();
    expect(screen.getByText("Project 1개 · System 1개")).toBeInTheDocument();
  });

  it("warns about errors and warnings and filters to the errors", async () => {
    show();
    await screen.findByLabelText("DVFS: 오류");
    expect(screen.getByRole("status")).toHaveTextContent("오류 1건과 경고 0건이 있습니다.");
    await userEvent.click(screen.getByRole("button", { name: "오류 보기 →" }));
    await waitFor(() => expect(last().get("state")).toBe("ERROR"));
  });

  it("has no [초기화] in the filter row (screens.md → S6)", async () => {
    show();
    await screen.findByLabelText("DVFS: 오류");
    expect(screen.queryByRole("button", { name: /초기화/ })).not.toBeInTheDocument();
  });

  it("filters by a state card and by the toggles, kept in the URL", async () => {
    const { router } = show();
    await screen.findByLabelText("DVFS: 오류");
    await userEvent.click(screen.getByRole("button", { name: /오류\s*1/ }));
    await waitFor(() => expect(last().get("state")).toBe("ERROR"));
    expect(screen.getByRole("button", { name: /오류\s*1/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await userEvent.click(screen.getByRole("tab", { name: "Revision 단위" }));
    expect(screen.getByRole("radio", { name: "전체 팀" })).toBeChecked();
    await userEvent.click(screen.getByText("내 팀"));
    await waitFor(() => expect(last().get("view")).toBe("revision"));
    expect(last().get("team")).toBe("mine");
    expect(screen.getByRole("radio", { name: "내 팀" })).toBeChecked();
    expect(router.state.location.search).toContain("team=mine");
    expect(router.state.location.search).toContain("state=ERROR");
    expect(screen.getByRole("radio", { name: "진행 중 Project" })).toBeChecked();
    await userEvent.click(screen.getByText("전체"));
    await waitFor(() => expect(last().get("status")).toBe("all"));
    expect(router.state.location.search).toContain("status=all");
  });

  it("lays out the filter row as S1 does: Project axis, then the System axis as one piece (P9zf)", async () => {
    show();
    await screen.findByLabelText("DVFS: 오류");
    const order = [
      screen.getByLabelText("Project 필터"),
      screen.getByRole("radio", { name: "진행 중 Project" }),
      screen.getByRole("radio", { name: "전체 팀" }),
      screen.getByText("System 범위"),
      screen.getByLabelText("System Group 필터"),
      screen.getByLabelText("System 필터"),
    ];
    for (let i = 1; i < order.length; i++)
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    const axis = screen.getByText("System 범위").closest(".reg-filter-axis");
    expect(axis).not.toBeNull();
    expect(axis!.querySelector(".reg-filter-divider")).not.toBeNull(); // wraps with it
    expect(axis).toContainElement(screen.getByLabelText("System Group 필터"));
    expect(axis).toContainElement(screen.getByLabelText("System 필터"));
  });

  it("passes the Project and System filters", async () => {
    show("/health?projectIds=10,11&systemIds=3");
    await screen.findByLabelText("DVFS: 오류");
    expect(last().get("projectIds")).toBe("10,11");
    expect(last().get("systemIds")).toBe("3");
  });

  it("filters by System Group and lets go of Systems outside it", async () => {
    const { router } = show("/health?systemIds=3,4");
    await screen.findByLabelText("DVFS: 오류");
    await userEvent.click(screen.getByLabelText("System Group 필터"));
    await userEvent.click(await screen.findByTitle("Tools"));
    await waitFor(() => expect(last().get("systemGroup")).toBe("Tools"));
    expect(last().get("systemIds")).toBe("4"); // DVFS is in Power
    expect(router.state.location.search).toContain("group=Tools");

    await userEvent.click(screen.getByLabelText("System 필터"));
    await waitFor(() => expect(screen.getAllByTitle("JIRA").length).toBeGreaterThan(0));
    expect(screen.queryByTitle("DVFS")).not.toBeInTheDocument();
    expect(screen.queryByTitle("OLD")).not.toBeInTheDocument();
  });

  it("[지금 체크] shows the progress, then reloads the heatmap", async () => {
    const { calls } = show("/health", [job({ done: 1 }), job({ status: "DONE", done: 2 })]);
    await screen.findByLabelText("DVFS: 오류");
    const before = seen.length;
    await userEvent.click(screen.getByRole("button", { name: "지금 체크" }));
    expect(await screen.findByText("체크 중 1/2")).toBeInTheDocument();
    await waitFor(() => expect(seen.length).toBeGreaterThan(before), { timeout: 4000 });
    expect(calls).toEqual(["run-all"]);
    await waitFor(() => expect(screen.queryByText(/체크 중/)).not.toBeInTheDocument());
  });

  it("a failed full check says why", async () => {
    show("/health", [job({ status: "FAILED", error: "중단됨" })]);
    await screen.findByLabelText("DVFS: 오류");
    await userEvent.click(screen.getByRole("button", { name: "지금 체크" }));
    expect(await screen.findByText("전체 체크 실패: 중단됨")).toBeInTheDocument();
  });

  it("a cell opens its Registrations with history, the input screen and a re-check", async () => {
    const { calls, router } = show();
    await userEvent.click(await screen.findByLabelText("DVFS: 오류"));
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText("SYSTEM HEALTH")).toBeInTheDocument();
    expect(within(drawer).getByText("DVFS")).toBeInTheDocument();
    expect(within(drawer).getByText("A칩")).toBeInTheDocument();
    expect(within(drawer).getByText(/2회 연속 · spec 경로 없음/)).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole("button", { name: "체크 이력" }));
    expect(await within(drawer).findByText("10-05 13:00")).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole("button", { name: "다시 체크" }));
    await waitFor(() => expect(calls).toEqual(["run 31"]));
    expect(await within(drawer).findByText(/다시 체크: OK/)).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole("link", { name: "입력 화면" }));
    expect(router.state.location.pathname).toBe("/registrations/31");
  });
});
