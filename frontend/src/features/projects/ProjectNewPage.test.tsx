import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { Link, Route, Routes, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import type { ErpProject, Lookups } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { ProjectNewPage } from "./ProjectNewPage";

const LOOKUPS: Partial<Lookups> = {
  productTypes: [
    { code: "SOC", name: "SoC" },
    { code: "SENSOR", name: "Sensor" },
  ],
  codes: {},
  subcatTypes: [],
  inputTypeAttrDefs: [],
  projectAttrDefs: [],
  teams: [],
};

const ERP: ErpProject = {
  code: "PRJ2",
  name: "B-Sensor",
  plmCode: "PLM-0020",
  plmName: "B-Sensor Line",
  productType: "SENSOR",
  plmProjectCode: "PPC-0020",
  praDate: "2026-11-30",
  registeredProjectId: null,
};

function Where() {
  return <p>at {useLocation().pathname}</p>;
}

const tree = (
  <Routes>
    <Route path="/projects/new" element={<ProjectNewPage />} />
    <Route path="/projects/:pid" element={<Where />} />
  </Routes>
);

const CHIP: ErpProject = {
  ...ERP,
  code: "PRJ1",
  name: "A-Chip",
  plmCode: "PLM-0012",
  plmName: "A-Chip Line",
  plmProjectCode: "PPC-0012",
};

// List items: PLM Project Name · PLM Project Code · Project NickName · PLM Functional Project Code
const CHIP_ITEM = "A-Chip Line · PPC-0012 · A-Chip · PLM-0012";
const ERP_ITEM = "B-Sensor Line · PPC-0020 · B-Sensor · PLM-0020";

// In form order.
const LABELS = [
  "Product Type",
  "PLM Project Name",
  "PLM Project Code",
  "Project NickName",
  "Project Code",
  "PLM Functional Project Code",
  "PRA Date",
];

// Filters like the server: PLM name, PLM Project Code, name or PLM code contains q (not the
// code), first `shown` of them, total of all matches.
function base(erp: ErpProject[] = [ERP], shown = 20) {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/erp/projects`, ({ request }) => {
      const q = (new URL(request.url).searchParams.get("q") ?? "").toLowerCase();
      const hits = erp.filter((e) =>
        `${e.plmName ?? ""} ${e.plmProjectCode ?? ""} ${e.name ?? ""} ${e.plmCode ?? ""}`
          .toLowerCase()
          .includes(q),
      );
      return HttpResponse.json({ items: hits.slice(0, shown), total: hits.length });
    }),
  );
}

function capturePost(id: number) {
  const sent: { body?: unknown } = {};
  server.use(
    http.post(`${API}/projects`, async ({ request }) => {
      sent.body = await request.json();
      return HttpResponse.json({ id }, { status: 201 });
    }),
  );
  return sent;
}

async function pickProductType(name: string) {
  await userEvent.click(screen.getByLabelText("Product Type"));
  await userEvent.click(await screen.findByTitle(name));
}

describe("ProjectNewPage (S3 신규 모드)", () => {
  it("lists ERP projects as soon as the search box opens, before typing", async () => {
    base([CHIP, ERP]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    expect(await screen.findByTitle(CHIP_ITEM)).toBeInTheDocument();
    expect(screen.getByTitle(ERP_ITEM)).toBeInTheDocument();
    expect(screen.queryByText(/전체 \d+개 중/)).not.toBeInTheDocument();
  });

  it("narrows the list to what is typed", async () => {
    base([CHIP, ERP]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    await screen.findByTitle(CHIP_ITEM);
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "sensor");
    await waitFor(() => expect(screen.queryByTitle(CHIP_ITEM)).not.toBeInTheDocument());
    expect(screen.getByTitle(ERP_ITEM)).toBeInTheDocument();
  });

  it("says the list is only part of all ERP projects", async () => {
    base([CHIP, ERP], 1);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    expect(
      await screen.findByText(
        "전체 2개 중 1개 표시 · PLM Project Name, PLM Project Code, Project NickName, PLM Functional Project Code를 입력해 좁히세요",
      ),
    ).toBeInTheDocument();
  });

  it("offers direct entry inside the list when nothing matches", async () => {
    base([CHIP, ERP]);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "zzz");
    expect(await screen.findByText("맞는 전사 Project가 없습니다")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "직접 입력" }));
    expect(screen.getByText("직접 입력 (LOCAL)")).toBeInTheDocument();
    expect(screen.getByLabelText("Project Code")).toBeEnabled();
    expect(screen.getByLabelText("Project Code")).toHaveValue("zzz");
    // A closed antd popup stays in the DOM under jsdom, so check the box, not the popup.
    expect(screen.getByLabelText("전사 Project 검색")).toHaveAttribute("aria-expanded", "false");
  });

  it("locks the ERP values of the chosen project and saves the NickName and code typed", async () => {
    base();
    const sent = capturePost(5);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "sensor");
    await userEvent.click(await screen.findByTitle(ERP_ITEM));
    for (const l of ["Product Type", "PLM Project Name", "PLM Project Code"]) {
      expect(screen.getByLabelText(l)).toBeDisabled();
    }
    expect(screen.getByLabelText("PLM Functional Project Code")).toBeDisabled();
    expect(screen.getByLabelText("PLM Project Name")).toHaveValue("B-Sensor Line");
    expect(screen.getByLabelText("PLM Functional Project Code")).toHaveValue("PLM-0020");
    await userEvent.clear(screen.getByLabelText("Project NickName"));
    await userEvent.type(screen.getByLabelText("Project NickName"), "B센서");
    await userEvent.clear(screen.getByLabelText("Project Code"));
    await userEvent.type(screen.getByLabelText("Project Code"), "PRJ2-B");
    expect(
      screen.getByText("전사 값 (Project NickName, Project Code, PRA Date는 고칠 수 있음)"),
    ).toBeInTheDocument();
    // The ERP PRA Date is a default the PM may change (ADR-0028).
    expect(screen.getByLabelText("PRA Date")).toBeEnabled();
    expect(screen.getByLabelText("PRA Date")).toHaveValue("2026-11-30");
    fireEvent.change(screen.getByLabelText("PRA Date"), { target: { value: "2026-12-15" } });
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(sent.body).toEqual({
        code: "PRJ2-B",
        name: "B센서",
        source: "ERP",
        productType: "SENSOR",
        plmCode: "PLM-0020",
        plmName: "B-Sensor Line",
        plmProjectCode: "PPC-0020",
        praDate: "2026-12-15",
      }),
    );
    expect(await screen.findByText("at /projects/5")).toBeInTheDocument();
  });

  it("lets the PM type what the ERP project lacks, and saves only when all seven are filled", async () => {
    base([{ ...ERP, name: null, plmProjectCode: null, praDate: null }]);
    const sent = capturePost(7);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    await userEvent.click(await screen.findByTitle("B-Sensor Line · PLM-0020"));
    expect(screen.getByLabelText("PLM Project Code")).toBeEnabled();
    expect(screen.getByLabelText("Project NickName")).toHaveValue("");
    expect(screen.getByLabelText("PRA Date")).toHaveValue("");
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("PLM Project Code"), "PPC-NEW");
    await userEvent.type(screen.getByLabelText("Project NickName"), "새 이름");
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled(); // PRA Date is required
    fireEvent.change(screen.getByLabelText("PRA Date"), { target: { value: "2027-01-31" } });
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(sent.body).toMatchObject({
        name: "새 이름",
        plmProjectCode: "PPC-NEW",
        praDate: "2027-01-31",
      }),
    );
  });

  it("points to the existing project when the ERP project is already registered", async () => {
    base([{ ...ERP, registeredProjectId: 9 }]);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "sensor");
    await userEvent.click(await screen.findByTitle(ERP_ITEM));
    expect(screen.getByRole("link", { name: "이미 등록된 Project 열기" })).toHaveAttribute(
      "href",
      "/projects/9",
    );
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  });

  it("creates a LOCAL project once all seven fields are typed", async () => {
    base([]);
    const sent = capturePost(6);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByRole("button", { name: "전사 목록에 없음 · 직접 입력" }));
    for (const l of LABELS.slice(1)) expect(screen.getByLabelText(l)).toBeEnabled();
    await pickProductType("SoC");
    await userEvent.type(screen.getByLabelText("PLM Project Name"), "Local Line");
    await userEvent.type(screen.getByLabelText("PLM Project Code"), "PPC-L1");
    await userEvent.type(screen.getByLabelText("Project NickName"), "로컬 과제");
    await userEvent.type(screen.getByLabelText("Project Code"), "LOCAL-1");
    await userEvent.type(screen.getByLabelText("PLM Functional Project Code"), "PLM-L1");
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("PRA Date"), { target: { value: "2027-03-31" } });
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(sent.body).toEqual({
        code: "LOCAL-1",
        name: "로컬 과제",
        source: "LOCAL",
        productType: "SOC",
        plmCode: "PLM-L1",
        plmName: "Local Line",
        plmProjectCode: "PPC-L1",
        praDate: "2027-03-31",
      }),
    );
  });

  it("searches by PLM Functional Project Code and leaves out empty values", async () => {
    base([CHIP, { ...ERP, name: null, plmCode: "PLM-0999" }]);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "plm-0999");
    expect(await screen.findByTitle("B-Sensor Line · PPC-0020 · PLM-0999")).toBeInTheDocument();
    expect(screen.queryByText(/null/)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTitle(CHIP_ITEM)).not.toBeInTheDocument());
  });

  it("searches by PLM Project Code", async () => {
    base([CHIP, ERP]);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "ppc-0012");
    expect(await screen.findByTitle(CHIP_ITEM)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTitle(ERP_ITEM)).not.toBeInTheDocument());
  });

  // Bug from the company DB: PROJECT_CODE repeats for variants (PLM_CODE is unique). Keying the
  // options by code left stale rows on screen: searching "uly" showed other projects, not the
  // two the API returned.
  it("shows exactly the searched rows when ERP codes repeat", async () => {
    const row = (code: string, name: string, plmCode: string): ErpProject => ({
      ...ERP,
      code,
      name,
      plmCode,
      plmName: null,
      plmProjectCode: null,
    });
    base([
      row("A1", "Alpha", "PLM-A1"),
      row("A1", "Alpha-2", "PLM-A2"),
      row("B1", "Beta", "PLM-B1"),
      row("C1", "Uly", "PLM-C1"),
      row("C1", "Gamma", "PLM-C2"),
      row("D1", "Uly Two", "PLM-D1"),
    ]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    await screen.findByTitle("Alpha-2 · PLM-A2");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "uly");
    // The visible rows (role="option" is antd's hidden a11y list, which holds only values).
    const shown = () =>
      [...document.querySelectorAll(".ant-select-item-option")].map((o) => o.textContent);
    await waitFor(() => expect(shown()).toEqual(["Uly · PLM-C1", "Uly Two · PLM-D1"]));
  });

  it("fills the form from the chosen variant of a repeated code", async () => {
    base([
      { ...ERP, code: "C1", name: "Uly", plmCode: "PLM-C1", plmName: "Uly Line" },
      { ...ERP, code: "C1", name: "Gamma", plmCode: "PLM-C2", plmName: "Gamma Line" },
    ]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    await userEvent.click(await screen.findByTitle("Gamma Line · PPC-0020 · Gamma · PLM-C2"));
    expect(screen.getByLabelText("Project NickName")).toHaveValue("Gamma");
    expect(screen.getByLabelText("Project Code")).toHaveValue("C1");
    expect(screen.getByLabelText("PLM Functional Project Code")).toHaveValue("PLM-C2");
    expect(screen.getByLabelText("PLM Project Name")).toHaveValue("Gamma Line");
  });

  it("marks all seven fields as required, in order", async () => {
    base([]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByRole("button", { name: "전사 목록에 없음 · 직접 입력" }));
    const els = LABELS.map((l) => screen.getByText(l, { selector: "label" }));
    els.forEach((el) => expect(el).toHaveClass("ant-form-item-required"));
    // Labels come in this order on the page.
    els
      .slice(1)
      .forEach((el, i) =>
        expect(els[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(),
      );
  });

  it.each([
    ["code", "이미 다른 Project가 쓰는 Project Code입니다"],
    ["plmCode", "이미 등록된 PLM Functional Project Code입니다"],
  ])("links to the project that already uses the %s", async (field, message) => {
    base([CHIP]);
    server.use(
      http.post(`${API}/projects`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "server message",
            fields: [{ field, reason: "IN_USE", detail: "3" }],
          },
          { status: 409 },
        ),
      ),
    );
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    await userEvent.click(await screen.findByTitle(CHIP_ITEM));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "그 Project 열기" })).toHaveAttribute(
      "href",
      "/projects/3",
    );
  });

  describe("?plmCode= (bookmark from another system)", () => {
    const byPlm = (row: ErpProject | null) =>
      server.use(
        http.get(`${API}/erp/projects/by-plm-code/:plm`, () =>
          row
            ? HttpResponse.json(row)
            : HttpResponse.json({ code: "NOT_FOUND", message: "없음" }, { status: 404 }),
        ),
      );

    it("starts with that ERP project chosen and its values locked", async () => {
      base();
      byPlm(ERP);
      renderAt(tree, "/projects/new?plmCode=PLM-0020");
      expect(await screen.findByLabelText("PLM Project Name")).toHaveValue("B-Sensor Line");
      expect(screen.getByLabelText("PLM Project Name")).toBeDisabled();
      expect(screen.getByLabelText("PLM Functional Project Code")).toHaveValue("PLM-0020");
      expect(screen.getByLabelText("Project NickName")).toBeEnabled();
      expect(screen.getByLabelText("PRA Date")).toHaveValue("2026-11-30");
      expect(screen.getByRole("button", { name: "저장" })).toBeEnabled();
    });

    it("shows the already-registered notice for a registered row", async () => {
      base();
      byPlm({ ...ERP, registeredProjectId: 9 });
      renderAt(tree, "/projects/new?plmCode=PLM-0020");
      expect(
        await screen.findByText("이 전사 Project는 이미 등록되어 있습니다"),
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "이미 등록된 Project 열기" })).toHaveAttribute(
        "href",
        "/projects/9",
      );
    });

    it("says so and leaves the page empty when the ERP has no such row", async () => {
      base();
      byPlm(null);
      renderAt(tree, "/projects/new?plmCode=NOPE");
      expect(await screen.findByText("전사에서 찾을 수 없습니다")).toBeInTheDocument();
      expect(screen.queryByLabelText("PLM Project Name")).not.toBeInTheDocument();
    });

    it("starts over when the menu opens the page without the link", async () => {
      base();
      byPlm(ERP);
      renderAt(
        <Routes>
          <Route
            path="/projects/new"
            element={
              <>
                <Link to="/projects/new">Project 추가</Link>
                <ProjectNewPage />
              </>
            }
          />
        </Routes>,
        "/projects/new?plmCode=PLM-0020",
      );
      expect(await screen.findByLabelText("PLM Project Name")).toHaveValue("B-Sensor Line");
      await userEvent.click(screen.getByRole("link", { name: "Project 추가" }));
      await waitFor(() =>
        expect(screen.queryByLabelText("PLM Project Name")).not.toBeInTheDocument(),
      );
      expect(screen.queryByText(ERP_ITEM)).not.toBeInTheDocument();
    });
  });

  describe("?plmName= (link by PLM Project Name, P9zh)", () => {
    const NAME = "B-Sensor Line";
    const TWIN: ErpProject = {
      ...ERP,
      code: "PRJ3",
      plmCode: "PLM-0030",
      plmProjectCode: "PPC-0030",
    };
    const TWIN_ITEM = "B-Sensor Line · PPC-0030 · B-Sensor · PLM-0030";
    // Listed before the exact rows by the server (code order), but only contains the name.
    const LIKE: ErpProject = {
      ...ERP,
      code: "PRJ0",
      plmCode: "PLM-0001",
      plmName: "B-Sensor Line 2",
      plmProjectCode: "PPC-0001",
    };
    const LIKE_ITEM = "B-Sensor Line 2 · PPC-0001 · B-Sensor · PLM-0001";

    function Full() {
      const { pathname, search } = useLocation();
      return (
        <p>
          at {pathname}
          {search}
        </p>
      );
    }
    const routes = (
      <Routes>
        <Route path="/projects/new" element={<ProjectNewPage />} />
        <Route path="/projects/:pid" element={<Full />} />
        <Route path="/overview" element={<Full />} />
      </Routes>
    );

    // Answers /projects/by-plm-name and records the names asked for.
    function byName(projectIds: number[], erpRows: ErpProject[], status = 200) {
      const asked: string[] = [];
      server.use(
        http.get(`${API}/projects/by-plm-name`, ({ request }) => {
          asked.push(new URL(request.url).searchParams.get("name") ?? "");
          return status === 200
            ? HttpResponse.json({ projectIds, erpRows })
            : HttpResponse.json({ code: "INTERNAL", message: "오류" }, { status });
        }),
      );
      return asked;
    }

    const shownItems = () =>
      [...document.querySelectorAll(".ant-select-item-option")].map((o) => o.getAttribute("title"));

    it("opens the hub of the one Project with that name", async () => {
      base();
      const asked = byName([7], [{ ...ERP, registeredProjectId: 7 }]);
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent(NAME)}`);
      expect(await screen.findByText("at /projects/7")).toBeInTheDocument();
      expect(asked).toEqual([NAME]);
    });

    it("lists the Projects on the overview when several have that name", async () => {
      base();
      byName([7, 8], [ERP, TWIN]);
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent(NAME)}`);
      expect(
        await screen.findByText("at /overview?q=B-Sensor+Line&status=all"),
      ).toBeInTheDocument();
    });

    it("starts with the one unregistered ERP row chosen", async () => {
      base();
      byName([], [ERP]);
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent(NAME)}`);
      expect(await screen.findByLabelText("PLM Project Name")).toHaveValue(NAME);
      expect(screen.getByLabelText("PLM Project Name")).toBeDisabled();
      expect(screen.getByLabelText("PLM Functional Project Code")).toHaveValue("PLM-0020");
    });

    it("opens the search with the name and the exact rows first when there are several", async () => {
      base([LIKE, ERP, TWIN]);
      byName([], [ERP, TWIN]);
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent(NAME)}`);
      expect(await screen.findByTitle(TWIN_ITEM)).toBeInTheDocument();
      expect(screen.getByLabelText("전사 Project 검색")).toHaveValue(NAME);
      await waitFor(() => expect(shownItems()).toEqual([ERP_ITEM, TWIN_ITEM, LIKE_ITEM]));
      expect(screen.queryByLabelText("PLM Project Name")).not.toBeInTheDocument();

      // A search of the PM's own is a plain search.
      await userEvent.type(screen.getByLabelText("전사 Project 검색"), " 2");
      await waitFor(() => expect(shownItems()).toEqual([LIKE_ITEM]));
      await userEvent.click(screen.getByTitle(LIKE_ITEM));
      expect(await screen.findByLabelText("PLM Project Name")).toHaveValue("B-Sensor Line 2");
    });

    it("keeps the name in the search and says so when nothing has it", async () => {
      base();
      byName([], []);
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent("Nope Line")}`);
      expect(await screen.findByText("전사에서 찾을 수 없습니다")).toBeInTheDocument();
      expect(screen.getByLabelText("전사 Project 검색")).toHaveValue("Nope Line");
    });

    it("keeps the search and direct entry disabled until the name is resolved", async () => {
      base();
      server.use(http.get(`${API}/projects/by-plm-name`, () => delay("infinite")));
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent(NAME)}`);
      expect(await screen.findByLabelText("전사 Project 검색")).toBeDisabled();
      expect(screen.getByRole("button", { name: "전사 목록에 없음 · 직접 입력" })).toBeDisabled();
    });

    it("falls back to the search with the name when resolving fails", async () => {
      base();
      byName([], [], 500);
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent(NAME)}`);
      await waitFor(() => expect(screen.getByLabelText("전사 Project 검색")).toHaveValue(NAME));
      expect(screen.queryByText("전사에서 찾을 수 없습니다")).not.toBeInTheDocument();
    });

    it("uses only plmCode when both are given", async () => {
      base();
      server.use(http.get(`${API}/erp/projects/by-plm-code/:plm`, () => HttpResponse.json(ERP)));
      const asked = byName([7], []);
      renderAt(routes, `/projects/new?plmCode=PLM-0020&plmName=${encodeURIComponent(NAME)}`);
      expect(await screen.findByLabelText("PLM Functional Project Code")).toHaveValue("PLM-0020");
      expect(asked).toEqual([]);
    });

    it("ignores an empty name", async () => {
      base();
      const asked = byName([7], []);
      renderAt(routes, "/projects/new?plmName=%20%20");
      expect(await screen.findByLabelText("전사 Project 검색")).toHaveValue("");
      expect(asked).toEqual([]);
    });
  });
});
