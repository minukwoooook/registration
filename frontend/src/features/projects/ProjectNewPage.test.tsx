import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes, useLocation } from "react-router";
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
  plmProjectCode: "PPC-0012",
};

// Filters like the server: code, name, PLM code or PLM Project Code contains q, first `shown` of
// them, total of all matches.
function base(erp: ErpProject[] = [ERP], shown = 20) {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/erp/projects`, ({ request }) => {
      const q = (new URL(request.url).searchParams.get("q") ?? "").toLowerCase();
      const hits = erp.filter((e) =>
        `${e.code} ${e.name ?? ""} ${e.plmCode ?? ""} ${e.plmProjectCode ?? ""}`
          .toLowerCase()
          .includes(q),
      );
      return HttpResponse.json({ items: hits.slice(0, shown), total: hits.length });
    }),
  );
}

describe("ProjectNewPage (S3 신규 모드)", () => {
  it("lists ERP projects as soon as the search box opens, before typing", async () => {
    base([CHIP, ERP]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    expect(await screen.findByTitle("PRJ1 · A-Chip · PLM-0012 · PPC-0012")).toBeInTheDocument();
    expect(screen.getByTitle("PRJ2 · B-Sensor · PLM-0020 · PPC-0020")).toBeInTheDocument();
    expect(screen.queryByText(/전체 \d+개 중/)).not.toBeInTheDocument();
  });

  it("narrows the list to what is typed", async () => {
    base([CHIP, ERP]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    await screen.findByTitle("PRJ1 · A-Chip · PLM-0012 · PPC-0012");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "sensor");
    await waitFor(() =>
      expect(screen.queryByTitle("PRJ1 · A-Chip · PLM-0012 · PPC-0012")).not.toBeInTheDocument(),
    );
    expect(screen.getByTitle("PRJ2 · B-Sensor · PLM-0020 · PPC-0020")).toBeInTheDocument();
  });

  it("says the list is only part of all ERP projects", async () => {
    base([CHIP, ERP], 1);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    expect(
      await screen.findByText(
        "전체 2개 중 1개 표시 · 코드, 이름, PLM 코드, PLM Project Code를 입력해 좁히세요",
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

  it("fills the form from the chosen ERP project and saves it as ERP", async () => {
    base();
    let body: unknown;
    server.use(
      http.post(`${API}/projects`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 5 }, { status: 201 });
      }),
    );
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "sensor");
    await userEvent.click(await screen.findByTitle("PRJ2 · B-Sensor · PLM-0020 · PPC-0020"));
    expect(screen.getByLabelText("Project Code")).toHaveValue("PRJ2");
    expect(screen.getByLabelText("Project Code")).toBeDisabled();
    expect(screen.getByLabelText("PLM Project Code")).toHaveValue("PPC-0020");
    await userEvent.clear(screen.getByLabelText("Project 이름"));
    await userEvent.type(screen.getByLabelText("Project 이름"), "B센서");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(body).toEqual({
        code: "PRJ2",
        name: "B센서",
        source: "ERP",
        productType: "SENSOR",
        plmCode: "PLM-0020",
        plmName: "B-Sensor Line",
        plmProjectCode: "PPC-0020",
      }),
    );
    expect(await screen.findByText("at /projects/5")).toBeInTheDocument();
  });

  it("points to the existing project when the ERP project is already registered", async () => {
    base([{ ...ERP, registeredProjectId: 9 }]);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "sensor");
    await userEvent.click(await screen.findByTitle("PRJ2 · B-Sensor · PLM-0020 · PPC-0020"));
    expect(screen.getByRole("link", { name: "이미 등록된 Project 열기" })).toHaveAttribute(
      "href",
      "/projects/9",
    );
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  });

  it("creates a LOCAL project when it is not in the ERP list", async () => {
    base([]);
    let body: unknown;
    server.use(
      http.post(`${API}/projects`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 6 }, { status: 201 });
      }),
    );
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByRole("button", { name: "전사 목록에 없음 · 직접 입력" }));
    await userEvent.type(screen.getByLabelText("Project Code"), "LOCAL-1");
    await userEvent.type(screen.getByLabelText("Project 이름"), "로컬 과제");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(body).toMatchObject({ code: "LOCAL-1", name: "로컬 과제", source: "LOCAL" }),
    );
  });

  it("lists an ERP project without a name and searches by PLM code", async () => {
    base([CHIP, { ...ERP, code: "PRJ9", name: null, plmCode: "PLM-0999" }]);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "plm-0999");
    expect(
      await screen.findByTitle("PRJ9 · (이름 없음) · PLM-0999 · PPC-0020"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/null/)).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByTitle("PRJ1 · A-Chip · PLM-0012 · PPC-0012")).not.toBeInTheDocument(),
    );
  });

  it("searches by PLM Project Code", async () => {
    base([CHIP, ERP]);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "ppc-0012");
    expect(await screen.findByTitle("PRJ1 · A-Chip · PLM-0012 · PPC-0012")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByTitle("PRJ2 · B-Sensor · PLM-0020 · PPC-0020")).not.toBeInTheDocument(),
    );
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
    await screen.findByTitle("A1 · Alpha-2 · PLM-A2");
    await userEvent.type(screen.getByLabelText("전사 Project 검색"), "uly");
    // The visible rows (role="option" is antd's hidden a11y list, which holds only values).
    const shown = () =>
      [...document.querySelectorAll(".ant-select-item-option")].map((o) => o.textContent);
    await waitFor(() => expect(shown()).toEqual(["C1 · Uly · PLM-C1", "D1 · Uly Two · PLM-D1"]));
  });

  it("fills the form from the chosen variant of a repeated code", async () => {
    base([
      { ...ERP, code: "C1", name: "Uly", plmCode: "PLM-C1", plmName: "Uly Line" },
      { ...ERP, code: "C1", name: "Gamma", plmCode: "PLM-C2", plmName: "Gamma Line" },
    ]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    await userEvent.click(await screen.findByTitle("C1 · Gamma · PLM-C2 · PPC-0020"));
    expect(screen.getByLabelText("Project 이름")).toHaveValue("Gamma");
    expect(screen.getByLabelText("PLM 코드")).toHaveValue("PLM-C2");
    expect(screen.getByLabelText("PLM 이름")).toHaveValue("Gamma Line");
  });

  it("leaves out the PLM code from the list when the ERP project has none", async () => {
    base([{ ...ERP, plmCode: null }]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    expect(await screen.findByTitle("PRJ2 · B-Sensor · PPC-0020")).toBeInTheDocument();
  });

  it("leaves out the PLM Project Code from the list when the ERP project has none", async () => {
    base([{ ...ERP, plmProjectCode: null }]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    expect(await screen.findByTitle("PRJ2 · B-Sensor · PLM-0020")).toBeInTheDocument();
  });

  it("saves an ERP project without a name only after a name is typed", async () => {
    base([{ ...ERP, code: "PRJ9", name: null }]);
    let body: unknown;
    server.use(
      http.post(`${API}/projects`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 7 }, { status: 201 });
      }),
    );
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("전사 Project 검색"));
    await userEvent.click(await screen.findByTitle("PRJ9 · (이름 없음) · PLM-0020 · PPC-0020"));
    expect(screen.getByLabelText("Project 이름")).toHaveValue("");
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Project 이름"), "새 이름");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(body).toMatchObject({ code: "PRJ9", name: "새 이름" }));
  });

  it("marks Project Code and Project 이름 as required, with Product Type first", async () => {
    base([]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByRole("button", { name: "전사 목록에 없음 · 직접 입력" }));
    const labels = [
      "Product Type",
      "Project Code",
      "Project 이름",
      "PLM 코드",
      "PLM 이름",
      "PLM Project Code",
    ];
    const els = labels.map((l) => screen.getByText(l, { selector: "label" }));
    expect(els.filter((el) => el.classList.contains("ant-form-item-required"))).toEqual([
      els[1],
      els[2],
    ]);
    // Labels come in this order on the page.
    els
      .slice(1)
      .forEach((el, i) =>
        expect(els[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(),
      );
  });

  it("links to the project that already uses the code", async () => {
    base([]);
    server.use(
      http.post(`${API}/projects`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "이미 다른 Project가 쓰는 코드입니다",
            fields: [{ field: "code", reason: "IN_USE", detail: "3" }],
          },
          { status: 409 },
        ),
      ),
    );
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByRole("button", { name: "전사 목록에 없음 · 직접 입력" }));
    await userEvent.type(screen.getByLabelText("Project Code"), "DUP");
    await userEvent.type(screen.getByLabelText("Project 이름"), "x");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByRole("link", { name: "그 Project 열기" })).toHaveAttribute(
      "href",
      "/projects/3",
    );
  });
});
