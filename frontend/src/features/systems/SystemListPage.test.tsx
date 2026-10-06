import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import type { SystemInfo } from "../../api/types";
import { server } from "../../mocks/server";
import { LOOKUPS } from "../../test/projectFixtures";
import { API, renderAt } from "../../test/render";
import { SystemListPage } from "./SystemListPage";

const sys = (over: Partial<SystemInfo>): SystemInfo => ({
  id: 1,
  systemCode: "BUSCFG",
  systemName: "Bus Config",
  description: null,
  scope: "PR",
  use: true,
  owners: [{ userId: "adm01", name: "박서연" }],
  latestVersionId: 10,
  latestVersionNo: 2,
  draftVersionId: null,
  healthCheck: true,
  registrations: { ongoing: 11, total: 12 },
  updatedBy: "adm01",
  updatedAt: "2026-09-29T10:00:00",
  ...over,
});

function Where() {
  const l = useLocation();
  return <p>at {l.pathname + l.search}</p>;
}

const tree = (
  <Routes>
    <Route path="/admin/systems" element={<SystemListPage />} />
    <Route path="/admin/systems/:sid" element={<Where />} />
  </Routes>
);

describe("SystemListPage (S7)", () => {
  beforeEach(() => {
    server.use(
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/admin/default-ptypes`, () => HttpResponse.json([])),
    );
  });

  it("lists systems with scope, owners and version state", async () => {
    server.use(
      http.get(`${API}/admin/systems`, () =>
        HttpResponse.json([
          sys({}),
          sys({
            id: 2,
            systemCode: "JIRA",
            systemName: "Jira",
            scope: "P",
            latestVersionId: null,
            latestVersionNo: null,
            draftVersionId: 7,
            use: false,
            owners: [],
            healthCheck: false,
          }),
        ]),
      ),
    );
    renderAt(tree, "/admin/systems");
    const bus = (await screen.findByText("Bus Config")).closest("tr")!;
    expect(within(bus).getByLabelText("상태 체크 사용")).toBeInTheDocument();
    expect(within(bus).getByText("BUSCFG")).toBeInTheDocument();
    expect(within(bus).getByText("PR")).toBeInTheDocument();
    expect(within(bus).getByText("박서연")).toBeInTheDocument();
    expect(within(bus).getByText("v2")).toBeInTheDocument();
    expect(within(bus).getByLabelText("등록 수 진행 11 / 전체 12")).toHaveTextContent("11/12");
    const jira = screen.getByText("Jira").closest("tr")!;
    expect(within(jira).getByText("미발행")).toBeInTheDocument();
    expect(within(jira).getByText("Draft")).toBeInTheDocument();
    expect(within(jira).getByText("사용 중지")).toBeInTheDocument();
    expect(within(jira).queryByLabelText("상태 체크 사용")).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("System 이름 검색"), "jir");
    expect(screen.queryByText("Bus Config")).not.toBeInTheDocument();
    expect(screen.getByText("Jira")).toBeInTheDocument();
  });

  it("shows the Product Types each System is a Default System of", async () => {
    server.use(
      http.get(`${API}/admin/systems`, () => HttpResponse.json([sys({})])),
      http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
      http.get(`${API}/admin/default-ptypes`, () =>
        HttpResponse.json([{ systemId: 1, productTypes: ["SENSOR", "SOC"] }]),
      ),
    );
    renderAt(tree, "/admin/systems");
    const bus = (await screen.findByText("Bus Config")).closest("tr")!;
    expect(await within(bus).findByText("Sensor, SoC")).toBeInTheDocument();
  });

  it("opens a system from its name", async () => {
    server.use(http.get(`${API}/admin/systems`, () => HttpResponse.json([sys({})])));
    renderAt(tree, "/admin/systems");
    await userEvent.click(await screen.findByText("Bus Config"));
    expect(await screen.findByText("at /admin/systems/1")).toBeInTheDocument();
  });

  it("adds a system and goes to its input definition", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/admin/systems`, () => HttpResponse.json([])),
      http.post(`${API}/admin/systems`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(sys({ id: 42 }), { status: 201 });
      }),
    );
    renderAt(tree, "/admin/systems");
    await userEvent.click(await screen.findByRole("button", { name: "+ System" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("이름"), "DVFS");
    expect(within(dialog).getByLabelText("System Code")).toHaveValue("DVFS");
    await userEvent.click(within(dialog).getByLabelText("Project · Revision (PR)"));
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(body).toEqual({ systemCode: "DVFS", systemName: "DVFS", scope: "PR" }),
    );
    expect(await screen.findByText("at /admin/systems/42?tab=inputs")).toBeInTheDocument();
  });

  it("fills the code from the name until the code is typed, and says what the code is for", async () => {
    server.use(
      http.get(`${API}/admin/systems`, () =>
        HttpResponse.json([sys({ systemCode: "BUS_CONFIG" })]),
      ),
    );
    renderAt(tree, "/admin/systems");
    await userEvent.click(await screen.findByRole("button", { name: "+ System" }));
    const dialog = await screen.findByRole("dialog");
    const labels = within(dialog)
      .getAllByText(/^(이름|System Code|Scope)$/)
      .map((e) => e.textContent);
    expect(labels).toEqual(["이름", "System Code", "Scope"]);
    const name = within(dialog).getByLabelText("이름");
    const code = within(dialog).getByLabelText("System Code");
    await userEvent.type(name, "Bus Config");
    expect(code).toHaveValue("BUS_CONFIG_2");
    expect(within(dialog).getByText(/SYSTEM_CODE = 'BUS_CONFIG_2'/)).toBeInTheDocument();
    await userEvent.clear(code);
    await userEvent.type(code, "BUSCFG");
    await userEvent.type(name, " X");
    expect(code).toHaveValue("BUSCFG");
  });
});
