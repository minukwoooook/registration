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
  systemGroup: "Infra",
  description: null,
  scope: "PR",
  use: true,
  owners: [{ userId: "adm01", name: "박서연" }],
  latestVersionId: 10,
  latestVersionNo: 2,
  draftVersionId: null,
  healthCheck: true,
  registrations: { ongoing: 11, total: 12 },
  sync: { use: false, stopped: false, unresolvedFailures: 0 },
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

  it("keeps cells on one line and scrolls inside the panel when narrow (style.md → 반응형)", async () => {
    server.use(http.get(`${API}/admin/systems`, () => HttpResponse.json([sys({})])));
    renderAt(tree, "/admin/systems");
    await screen.findByText("Bus Config");
    expect(screen.getByRole("table")).toHaveStyle({ width: "max-content" });
    // many columns: narrower side padding, every cell at the body size (style.md → 표)
    expect(screen.getByRole("table").closest(".ant-table-wrapper")).toHaveClass(
      "reg-table-compact",
    );
    for (const text of ["2026-09-29 10:00:00", "adm01"]) {
      expect(screen.getByText(text)).not.toHaveClass("ant-typography");
    }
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
    expect(within(bus).getByText("발행 v2")).toBeInTheDocument();
    expect(within(bus).getByLabelText("등록 수 진행 11 / 전체 12")).toHaveTextContent("11/12");
    expect(screen.getByRole("columnheader", { name: "수정일시" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "수정자" })).toBeInTheDocument();
    expect(within(bus).getByRole("cell", { name: "2026-09-29 10:00:00" })).toBeInTheDocument();
    expect(within(bus).getByRole("cell", { name: "adm01" })).toBeInTheDocument();
    const jira = screen.getByText("Jira").closest("tr")!;
    // No published version: one tag says both (screens.md → S7)
    expect(within(jira).getByText("미발행 · Draft")).toBeInTheDocument();
    expect(within(jira).queryByText("Draft")).not.toBeInTheDocument();
    expect(within(bus).queryByText(/Draft/)).not.toBeInTheDocument();
    expect(within(jira).getByText("사용 중지")).toBeInTheDocument();
    expect(within(jira).queryByLabelText("상태 체크 사용")).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("System 이름 검색"), "jir");
    expect(screen.queryByText("Bus Config")).not.toBeInTheDocument();
    expect(screen.getByText("Jira")).toBeInTheDocument();
  });

  it("shows Sync failures: '-' when unused, a red count linking to the failures, a stop tag (P9zo)", async () => {
    server.use(
      http.get(`${API}/admin/systems`, () =>
        HttpResponse.json([
          sys({}),
          sys({
            id: 2,
            systemCode: "JIRA",
            systemName: "Jira",
            sync: { use: true, stopped: false, unresolvedFailures: 0 },
          }),
          sys({
            id: 3,
            systemCode: "POM",
            systemName: "Pom",
            sync: { use: true, stopped: false, unresolvedFailures: 4 },
          }),
          sys({
            id: 4,
            systemCode: "PLM",
            systemName: "Plm",
            sync: { use: true, stopped: true, unresolvedFailures: 2 },
          }),
        ]),
      ),
    );
    renderAt(tree, "/admin/systems");
    await screen.findByText("Bus Config");
    const header = screen.getByRole("columnheader", { name: "Sync 실패" });
    const col = [...header.parentElement!.children].indexOf(header);
    const cell = (name: string) => screen.getByText(name).closest("tr")!.children[col];
    expect(cell("Bus Config")).toHaveTextContent(/^-$/);
    expect(cell("Jira")).toHaveTextContent(/^0$/);
    expect(within(cell("Jira") as HTMLElement).queryByRole("link")).not.toBeInTheDocument();
    const fails = within(cell("Pom") as HTMLElement).getByRole("link", { name: "Sync 실패 4건" });
    expect(fails).toHaveTextContent("4");
    expect(within(cell("Plm") as HTMLElement).getByRole("link", { name: /멈춤/ })).toHaveAttribute(
      "href",
      "/admin/systems/4?tab=sync",
    );
    await userEvent.click(fails);
    expect(await screen.findByText("at /admin/systems/3?tab=sync&result=fail")).toBeInTheDocument();
  });

  it("shows the System Group first and filters by it", async () => {
    server.use(
      http.get(`${API}/lookups`, () =>
        HttpResponse.json({ ...LOOKUPS, systemGroups: ["Infra", "Tools"] }),
      ),
      http.get(`${API}/admin/systems`, () =>
        HttpResponse.json([
          sys({}),
          sys({ id: 2, systemCode: "JIRA", systemName: "Jira", systemGroup: "Tools" }),
          sys({ id: 3, systemCode: "OLD", systemName: "Old", systemGroup: null }),
        ]),
      ),
    );
    renderAt(tree, "/admin/systems");
    const header = (await screen.findAllByRole("columnheader")).map((h) => h.textContent);
    expect(header[0]).toBe("System Group");
    const old = (await screen.findByText("Old")).closest("tr")!;
    expect(within(old).getByText("미분류")).toBeInTheDocument();

    const pick = async (label: string) => {
      await userEvent.click(screen.getByLabelText("System Group filter"));
      await userEvent.click(await screen.findByTitle(label));
    };
    await pick("Tools");
    expect(screen.getByText("Jira")).toBeInTheDocument();
    expect(screen.queryByText("Bus Config")).not.toBeInTheDocument();
    await pick("Ungrouped");
    expect(screen.getByText("Old")).toBeInTheDocument();
    expect(screen.queryByText("Jira")).not.toBeInTheDocument();
    await pick("All groups");
    expect(screen.getByText("Bus Config")).toBeInTheDocument();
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

  it("opens an unpublished system at its input definition to resume it (P9zx)", async () => {
    server.use(
      http.get(`${API}/admin/systems`, () =>
        HttpResponse.json([
          sys({ id: 3, systemName: "New One", latestVersionId: null, latestVersionNo: null }),
        ]),
      ),
    );
    renderAt(tree, "/admin/systems");
    await userEvent.click(await screen.findByText("New One"));
    expect(await screen.findByText("at /admin/systems/3?tab=inputs")).toBeInTheDocument();
  });

  it("says what to do when there is no System yet", async () => {
    server.use(http.get(`${API}/admin/systems`, () => HttpResponse.json([])));
    renderAt(tree, "/admin/systems");
    expect(
      await screen.findByText(
        "담당 System을 추가해 보세요. 기본 정보를 저장하면 입력 정의 탭으로 이어집니다.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("부서에서 관리하는 System을 정의하고 운영 설정을 관리합니다."),
    ).toBeInTheDocument();
  });

  it("explains a code it cannot make and why saving is off (P9zx)", async () => {
    server.use(http.get(`${API}/admin/systems`, () => HttpResponse.json([])));
    renderAt(tree, "/admin/systems");
    await userEvent.click(await screen.findByRole("button", { name: "+ 새 System" }));
    const dialog = await screen.findByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "저장하고 입력 정의로 →" });
    expect(save).toBeDisabled();
    expect(
      within(dialog).getByText(
        "System Group, System 이름, System Code, Scope를 입력하면 저장할 수 있습니다.",
      ),
    ).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText("System 이름"), "회귀 관리");
    expect(within(dialog).getByLabelText("System Code")).toHaveValue("");
    expect(
      within(dialog).getByText(
        "이름에 영문이 없어 Code를 자동으로 만들 수 없습니다. 직접 입력하세요.",
      ),
    ).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("System Group"), "Infra");
    await userEvent.click(within(dialog).getByRole("radio", { name: /Project마다 한 번/ }));
    expect(
      within(dialog).getByText("System Code를 입력하면 저장할 수 있습니다."),
    ).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText("System Code"), "REG_MGR");
    expect(save).toBeEnabled();
    expect(within(dialog).queryByText(/입력하면 저장할 수 있습니다/)).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/자동으로 만들 수 없습니다/)).not.toBeInTheDocument();
  });

  it("follows the name again once the edited System Code is cleared", async () => {
    server.use(http.get(`${API}/admin/systems`, () => HttpResponse.json([])));
    renderAt(tree, "/admin/systems");
    await userEvent.click(await screen.findByRole("button", { name: "+ 새 System" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("System Code"), "ABC");
    await userEvent.clear(within(dialog).getByLabelText("System Code"));
    await userEvent.type(within(dialog).getByLabelText("System 이름"), "DVFS");
    expect(within(dialog).getByLabelText("System Code")).toHaveValue("DVFS");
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
    await userEvent.click(await screen.findByRole("button", { name: "+ 새 System" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("System 이름"), "DVFS");
    expect(within(dialog).getByLabelText("System Code")).toHaveValue("DVFS");
    await userEvent.click(within(dialog).getByRole("radio", { name: /Revision마다 각각/ }));
    const save = within(dialog).getByRole("button", { name: "저장하고 입력 정의로 →" });
    expect(save).toBeDisabled(); // the group is required
    await userEvent.type(within(dialog).getByLabelText("System Group"), " Power ");
    await userEvent.type(within(dialog).getByLabelText("설명 · 선택"), "전력 설정");
    await userEvent.type(within(dialog).getByLabelText("담당자 · Knox ID"), "kim01 ghost{enter}");
    await userEvent.click(save);
    await waitFor(() =>
      expect(body).toEqual({
        systemGroup: "Power",
        systemCode: "DVFS",
        systemName: "DVFS",
        scope: "PR",
        description: "전력 설정",
        ownerIds: ["kim01", "ghost"],
      }),
    );
    expect(await screen.findByText("at /admin/systems/42?tab=inputs")).toBeInTheDocument();
  });

  it("offers the groups in use for a new System", async () => {
    server.use(
      http.get(`${API}/admin/systems`, () => HttpResponse.json([])),
      http.get(`${API}/lookups`, () =>
        HttpResponse.json({ ...LOOKUPS, systemGroups: ["Infra", "Tools"] }),
      ),
    );
    renderAt(tree, "/admin/systems");
    await userEvent.click(await screen.findByRole("button", { name: "+ 새 System" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("System Group"), "infra");
    expect(await screen.findByTitle("Infra")).toBeInTheDocument();
    expect(
      within(dialog).getByText("대소문자만 다른 기존 그룹 'Infra'이 있습니다"),
    ).toBeInTheDocument();
  });

  it("fills the code from the name until the code is typed, and says what the code is for", async () => {
    server.use(
      http.get(`${API}/admin/systems`, () =>
        HttpResponse.json([sys({ systemCode: "BUS_CONFIG" })]),
      ),
    );
    renderAt(tree, "/admin/systems");
    await userEvent.click(await screen.findByRole("button", { name: "+ 새 System" }));
    const dialog = await screen.findByRole("dialog");
    const labels = [...dialog.querySelectorAll(".ant-form-item-label > label")];
    expect(labels.map((e) => e.textContent)).toEqual([
      "System Group",
      "System 이름",
      "System Code",
      "사용 단위 · Scope",
      "설명 · 선택",
      "담당자 · Knox ID",
    ]);
    // System Code is marked required too: it fills itself from the name, but cannot be empty.
    expect(
      labels
        .filter((e) => e.classList.contains("ant-form-item-required"))
        .map((e) => e.textContent),
    ).toEqual(["System Group", "System 이름", "System Code", "사용 단위 · Scope"]);
    const name = within(dialog).getByLabelText("System 이름");
    const code = within(dialog).getByLabelText("System Code");
    await userEvent.type(name, "Bus Config");
    expect(code).toHaveValue("BUS_CONFIG_2");
    await userEvent.hover(within(dialog).getByLabelText("System Code 안내"));
    expect(await screen.findByText(/SYSTEM_CODE = 'BUS_CONFIG_2'/)).toBeInTheDocument();
    await userEvent.clear(code);
    await userEvent.type(code, "BUSCFG");
    await userEvent.type(name, " X");
    expect(code).toHaveValue("BUSCFG");
  });
});
