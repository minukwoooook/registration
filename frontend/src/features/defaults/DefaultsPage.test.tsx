import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import type { DefaultRow, SystemInfo } from "../../api/types";
import { server } from "../../mocks/server";
import { LOOKUPS } from "../../test/projectFixtures";
import { API, newQueryClient } from "../../test/render";
import { DefaultsPage } from "./DefaultsPage";

const sys = (id: number, name: string, scope: "P" | "PR") =>
  ({
    id,
    systemCode: name.toUpperCase(),
    systemName: name,
    systemGroup: "Core",
    description: null,
    scope,
    use: true,
    owners: [],
    latestVersionId: id * 10,
    latestVersionNo: 1,
    draftVersionId: null,
    healthCheck: false,
    registrations: { ongoing: 0, total: 0 },
    sync: { use: false, stopped: false, unresolvedFailures: 0 },
    updatedBy: null,
    updatedAt: "2026-10-01T00:00:00",
  }) as SystemInfo;

const ROWS: DefaultRow[] = [
  {
    systemId: 1,
    systemName: "JIRA",
    scope: "P",
    ownerNames: ["김OO"],
    predecessors: [],
    requiredWithoutDefault: 0,
  },
  {
    systemId: 4,
    systemName: "TraceX",
    scope: "PR",
    ownerNames: [],
    predecessors: [{ systemId: 9, systemName: "LibMgr", inDefaults: false }],
    requiredWithoutDefault: 2,
  },
];

function show(path = "/admin/defaults") {
  const puts: unknown[] = [];
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/admin/default-ptypes`, () =>
      HttpResponse.json([
        { systemId: 1, productTypes: ["SOC"] },
        { systemId: 4, productTypes: ["SOC", "SENSOR"] },
      ]),
    ),
    http.get(`${API}/admin/systems`, () =>
      HttpResponse.json([sys(1, "JIRA", "P"), sys(4, "TraceX", "PR"), sys(5, "Perf", "PR")]),
    ),
    http.get(`${API}/admin/product-types/:code/defaults`, ({ params }) =>
      HttpResponse.json(params.code === "SOC" ? ROWS : [ROWS[1]]),
    ),
    http.put(`${API}/admin/product-types/SOC/defaults`, async ({ request }) => {
      puts.push(await request.json());
      return HttpResponse.json(ROWS);
    }),
    http.post(`${API}/admin/product-types/:code/apply-existing/preview`, () =>
      HttpResponse.json({ items: [] }),
    ),
  );
  const router = createMemoryRouter([{ path: "/admin/defaults", element: <DefaultsPage /> }], {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, puts };
}

describe("DefaultsPage (S10 기본 구성)", () => {
  it("has a tab per Product Type with its count, the first one open", async () => {
    show();
    expect(await screen.findByRole("tab", { name: "SoC · 2" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: "Sensor · 1" })).toBeInTheDocument();
  });

  it("lists the default Systems with predecessor and missing-input checks", async () => {
    show();
    const trace = (await screen.findByText("TraceX")).closest("tr")!;
    expect(within(trace).getByText("Revision별")).toHaveStyle({ whiteSpace: "nowrap" });
    expect(within(trace).getByText("LibMgr")).toBeInTheDocument();
    expect(within(trace).getByText("기본 구성에 없음")).toBeInTheDocument();
    expect(within(trace).getByLabelText("기본값 없는 필수 Input 2")).toBeInTheDocument();
    const jira = screen.getByText("JIRA").closest("tr")!;
    expect(within(jira).getByText("없음")).toBeInTheDocument();
  });

  it("opens the tab in the URL", async () => {
    show("/admin/defaults?ptype=SENSOR");
    expect(await screen.findByRole("tab", { name: "Sensor · 1" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("adds and removes a System by saving the whole list", async () => {
    const { puts } = show();
    await screen.findByText("TraceX");
    await userEvent.click(screen.getByLabelText("추가할 System"));
    await userEvent.click(await screen.findByTitle("Perf"));
    await userEvent.click(screen.getByRole("button", { name: "추가" }));
    await waitFor(() => expect(puts).toContainEqual({ systemIds: [1, 4, 5] }));
    const jira = screen.getByText("JIRA").closest("tr")!;
    await userEvent.click(within(jira).getByRole("button", { name: "제외" }));
    await waitFor(() => expect(puts).toContainEqual({ systemIds: [4] }));
  });

  it("opens the apply preview for the Product Type", async () => {
    show();
    await screen.findByText("TraceX");
    await userEvent.click(screen.getByRole("button", { name: "미리보기 후 적용…" }));
    expect(await screen.findByText("새로 등록할 건이 없습니다")).toBeInTheDocument();
  });
});
