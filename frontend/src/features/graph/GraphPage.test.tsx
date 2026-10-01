import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Graph, SystemInfo } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { GraphPage } from "./GraphPage";

const node = (systemId: number, systemCode: string, scope: "P" | "PR") => ({
  systemId,
  systemCode,
  systemName: systemCode,
  scope,
  published: true,
  use: true,
});

const GRAPH: Graph = {
  nodes: [node(1, "JIRA", "P"), node(2, "DVFS", "PR"), node(3, "PERF", "PR")],
  edges: [
    {
      from: 1,
      to: 2,
      links: [{ inputKey: "result_path", sourceInputKey: "out_path", mode: "LINK" }],
    },
    { from: 2, to: 3, links: [] },
  ],
};

const SYSTEMS = [
  { id: 2, systemCode: "DVFS", owners: [{ userId: "u1", name: "김OO" }] },
] as unknown as SystemInfo[];

function show(path = "/admin/graph") {
  server.use(
    http.get(`${API}/admin/graph`, () => HttpResponse.json(GRAPH)),
    http.get(`${API}/admin/systems`, () => HttpResponse.json(SYSTEMS)),
  );
  renderAt(<GraphPage />, path);
}

describe("GraphPage (S9)", () => {
  it("draws every System and opens the panel of the focused one", async () => {
    show("/admin/graph?focus=2");
    const drawing = await screen.findByRole("img", { name: "System 의존 그래프" });
    expect(await within(drawing).findByText("JIRA")).toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "선택한 System" });
    expect(within(panel).getByText("DVFS")).toBeInTheDocument();
    expect(within(panel).getByText("담당 김OO")).toBeInTheDocument();
    expect(within(panel).getByText("JIRA", { selector: "div" })).toBeInTheDocument(); // 선행
    expect(within(panel).getByText("PERF", { selector: "div" })).toBeInTheDocument(); // 후행
    expect(within(panel).getByText("JIRA.out_path → result_path (LINK)")).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "System 편집 열기" })).toHaveAttribute(
      "href",
      "/admin/systems/2?tab=deps",
    );
  });

  it("asks to pick a System when none is chosen, and filters by Scope", async () => {
    show();
    expect(await screen.findByText("그래프에서 System을 고르세요")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Scope"));
    await userEvent.click(await screen.findByTitle("Project 공통"));
    expect(screen.queryByText("DVFS")).not.toBeInTheDocument();
    expect(screen.getByText("JIRA")).toBeInTheDocument();
  });
});
