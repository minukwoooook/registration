import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { API, newQueryClient } from "../../test/render";
import { SystemEditPage } from "./SystemEditPage";

const SYS = {
  id: 1,
  systemCode: "BUSCFG",
  systemName: "Bus Config",
  description: null,
  scope: "PR",
  use: true,
  owners: [],
  latestVersionId: null,
  latestVersionNo: null,
  draftVersionId: 3,
  healthCheck: false,
  registrations: { ongoing: 2, total: 3 },
  sync: { use: false, stopped: false, unresolvedFailures: 0 },
  updatedBy: "adm01",
  updatedAt: "2026-09-29T00:00:00",
};

function setup(path: string) {
  server.use(
    http.get(`${API}/admin/systems/1`, () => HttpResponse.json(SYS)),
    http.get(`${API}/admin/systems/1/versions`, () => HttpResponse.json([])),
  );
  const router = createMemoryRouter(
    [
      { path: "/admin/systems/:sid", element: <SystemEditPage /> },
      { path: "/admin/systems", element: <p>목록 화면</p> },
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

describe("SystemEditPage (S8)", () => {
  it("a narrow header wraps as a whole instead of squeezing the System name (style.md → 반응형)", async () => {
    setup("/admin/systems/1");
    const title = await screen.findByRole("heading", { name: "Bus Config" });
    expect(title.parentElement).toHaveClass("reg-card-head");
  });

  it("shows the system header and the tabs, starting on basic info", async () => {
    setup("/admin/systems/1");
    expect(await screen.findByText("Bus Config")).toBeInTheDocument();
    expect(screen.getByText("BUSCFG")).toBeInTheDocument();
    expect(screen.getByText("PR")).toBeInTheDocument();
    expect(screen.getByText("담당 없음 · 등록 3 · 미발행")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "기본 정보", selected: true })).toBeInTheDocument();
    for (const name of [
      "입력 정의",
      "선후행 · 연결",
      "기본 적용 · 알람",
      "상태 체크",
      "Sync",
      "버전 · 일괄 적용",
      "PIVOT SQL",
    ]) {
      expect(screen.getByRole("tab", { name })).toBeInTheDocument();
    }
  });

  it("keeps the tab in the URL", async () => {
    const router = setup("/admin/systems/1?tab=versions");
    expect(
      await screen.findByRole("tab", { name: "버전 · 일괄 적용", selected: true }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "기본 정보" }));
    expect(router.state.location.search).toBe("?tab=basic");
  });

  it("puts the Sync tab right after the Health Check tab (P9zo)", async () => {
    server.use(
      http.get(`${API}/admin/systems/1/sync-query`, () =>
        HttpResponse.json({
          use: false,
          statements: [],
          problems: [],
          stop: null,
          updatedBy: null,
          updatedAt: null,
        }),
      ),
      http.get(`${API}/admin/systems/1/draft`, () => HttpResponse.json({ sections: [] })),
      http.get(`${API}/admin/systems/1/sync-query/binds`, () =>
        HttpResponse.json({ registrationId: null, binds: [], items: {} }),
      ),
      http.get(`${API}/projects`, () => HttpResponse.json([])),
      http.get(`${API}/admin/systems/1/sync-states`, () =>
        HttpResponse.json({ counts: { all: 0, fail: 0 }, entries: [], nextCursor: null }),
      ),
      http.get(`${API}/admin/systems/1/sync-query/history`, () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
    );
    setup("/admin/systems/1?tab=sync");
    expect(await screen.findByText("Sync Query")).toBeInTheDocument();
    const names = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(names.indexOf("Sync")).toBe(names.indexOf("상태 체크") + 1);
  });

  it("shows the PIVOT SQL tab", async () => {
    setup("/admin/systems/1?tab=pivot");
    expect(await screen.findByText("발행된 버전이 없습니다")).toBeInTheDocument();
  });

  it("goes back to the list", async () => {
    setup("/admin/systems/1");
    await userEvent.click(await screen.findByText("← System 목록"));
    expect(await screen.findByText("목록 화면")).toBeInTheDocument();
  });
});
