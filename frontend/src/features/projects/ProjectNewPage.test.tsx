import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { Link, Route, Routes, useLocation, useNavigate } from "react-router";
import { describe, expect, it } from "vitest";
import type { ErpProject, Lookups } from "../../api/types";
import { server } from "../../mocks/server";
import { hangulIn } from "../../test/hangul";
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
  praDate: "2026-11-30",
  registeredProjects: [],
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

function HubWithBack() {
  const navigate = useNavigate();
  return (
    <>
      <Where />
      <button onClick={() => navigate(-1)}>Back</button>
    </>
  );
}

const withBack = (
  <Routes>
    <Route path="/projects/new" element={<ProjectNewPage />} />
    <Route path="/projects/:pid" element={<HubWithBack />} />
  </Routes>
);

// Two Projects already on the PLM-0020 row (ADR-0048).
const USED: ErpProject = {
  ...ERP,
  registeredProjects: [
    { id: 9, code: "PRJ2", name: "B-Sensor" },
    { id: 12, code: "PRJ2-X", name: "Sensor X" },
  ],
};

const CHIP: ErpProject = {
  ...ERP,
  code: "PRJ1",
  name: "A-Chip",
  plmCode: "PLM-0012",
  plmName: "A-Chip Line",
};

// List items: PLM Project Name · PLM Project Code · Project NickName
const CHIP_ITEM = "A-Chip Line · PLM-0012 · A-Chip";
const ERP_ITEM = "B-Sensor Line · PLM-0020 · B-Sensor";

// In form order.
const LABELS = [
  "Product Type",
  "PLM Project Name",
  "PLM Project Code",
  "Project NickName",
  "Project Code",
  "PRA Date",
];

// Filters like the server: PLM name, name or PLM code contains q (not the code), first `shown`
// of them, total of all matches.
function base(erp: ErpProject[] = [ERP], shown = 20) {
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/erp/projects`, ({ request }) => {
      const q = (new URL(request.url).searchParams.get("q") ?? "").toLowerCase();
      const hits = erp.filter((e) =>
        `${e.plmName ?? ""} ${e.name ?? ""} ${e.plmCode ?? ""}`.toLowerCase().includes(q),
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
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    expect(await screen.findByTitle(CHIP_ITEM)).toBeInTheDocument();
    expect(screen.getByTitle(ERP_ITEM)).toBeInTheDocument();
    expect(screen.queryByText(/Showing \d+ of/)).not.toBeInTheDocument();
  });

  it("narrows the list to what is typed", async () => {
    base([CHIP, ERP]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await screen.findByTitle(CHIP_ITEM);
    await userEvent.type(screen.getByLabelText("Search PLM Projects"), "sensor");
    await waitFor(() => expect(screen.queryByTitle(CHIP_ITEM)).not.toBeInTheDocument());
    expect(screen.getByTitle(ERP_ITEM)).toBeInTheDocument();
  });

  it("says the list is only part of all ERP projects", async () => {
    base([CHIP, ERP], 1);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    expect(
      await screen.findByText("Showing 1 of 2 · Type a name or code to narrow"),
    ).toBeInTheDocument();
  });

  it("names what the search looks at", () => {
    base();
    renderAt(tree, "/projects/new");
    expect(
      screen.getByText("Search by PLM Project Name, PLM Project Code, Project NickName"),
    ).toBeInTheDocument();
  });

  it("offers direct entry inside the list when nothing matches", async () => {
    base([CHIP, ERP]);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("Search PLM Projects"), "zzz");
    expect(await screen.findByText("No matching PLM Project")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Enter manually" }));
    expect(screen.getByText("Manual entry (LOCAL)")).toBeInTheDocument();
    expect(screen.getByLabelText("Project Code")).toBeEnabled();
    expect(screen.getByLabelText("Project Code")).toHaveValue("zzz");
    // A closed antd popup stays in the DOM under jsdom, so check the box, not the popup.
    expect(screen.getByLabelText("Search PLM Projects")).toHaveAttribute("aria-expanded", "false");
  });

  it("locks the ERP values of the chosen project and saves the NickName and code typed", async () => {
    base();
    const sent = capturePost(5);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("Search PLM Projects"), "sensor");
    await userEvent.click(await screen.findByTitle(ERP_ITEM));
    for (const l of ["Product Type", "PLM Project Name"]) {
      expect(screen.getByLabelText(l)).toBeDisabled();
    }
    expect(screen.getByLabelText("PLM Project Code")).toBeDisabled();
    expect(screen.getByLabelText("PLM Project Name")).toHaveValue("B-Sensor Line");
    expect(screen.getByLabelText("PLM Project Code")).toHaveValue("PLM-0020");
    await userEvent.clear(screen.getByLabelText("Project NickName"));
    await userEvent.type(screen.getByLabelText("Project NickName"), "B센서");
    await userEvent.clear(screen.getByLabelText("Project Code"));
    await userEvent.type(screen.getByLabelText("Project Code"), "PRJ2-B");
    expect(
      screen.getByText("PLM values (you can change Project NickName, Project Code and PRA Date)"),
    ).toBeInTheDocument();
    // The ERP PRA Date is a default the PM may change (ADR-0028).
    expect(screen.getByLabelText("PRA Date")).toBeEnabled();
    expect(screen.getByLabelText("PRA Date")).toHaveValue("2026-11-30");
    fireEvent.change(screen.getByLabelText("PRA Date"), { target: { value: "2026-12-15" } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent.body).toEqual({
        code: "PRJ2-B",
        name: "B센서",
        source: "ERP",
        productType: "SENSOR",
        plmCode: "PLM-0020",
        plmName: "B-Sensor Line",
        praDate: "2026-12-15",
      }),
    );
    expect(await screen.findByText("at /projects/5")).toBeInTheDocument();
  });

  it("lets the PM type what the ERP project lacks, and saves only when all six are filled", async () => {
    base([{ ...ERP, name: null, plmName: null, praDate: null }]);
    const sent = capturePost(7);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await userEvent.click(await screen.findByTitle("PLM-0020"));
    expect(screen.getByLabelText("PLM Project Name")).toBeEnabled();
    expect(screen.getByLabelText("Project NickName")).toHaveValue("");
    expect(screen.getByLabelText("PRA Date")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("PLM Project Name"), "New Line");
    await userEvent.type(screen.getByLabelText("Project NickName"), "새 이름");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled(); // PRA Date is required
    fireEvent.change(screen.getByLabelText("PRA Date"), { target: { value: "2027-01-31" } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent.body).toMatchObject({
        name: "새 이름",
        plmName: "New Line",
        praDate: "2027-01-31",
      }),
    );
  });

  it("leaves the PLM values optional for a LOCAL project (P9zzj)", async () => {
    base([]);
    const sent = capturePost(8);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByRole("button", { name: "Not in PLM · Enter manually" }));
    const required = LABELS.filter((l) =>
      screen.getByText(l, { selector: "label" }).classList.contains("ant-form-item-required"),
    );
    expect(required).toEqual(["Product Type", "Project NickName", "Project Code", "PRA Date"]);
    await pickProductType("SoC");
    await userEvent.type(screen.getByLabelText("Project NickName"), "Thetis");
    await userEvent.type(screen.getByLabelText("Project Code"), "S5X9999");
    fireEvent.change(screen.getByLabelText("PRA Date"), { target: { value: "2027-03-31" } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent.body).toEqual({
        code: "S5X9999",
        name: "Thetis",
        source: "LOCAL",
        productType: "SOC",
        plmCode: null,
        plmName: null,
        praDate: "2027-03-31",
      }),
    );
  });

  it("still needs the PLM values an ERP row lacks", async () => {
    base([{ ...ERP, plmName: null }]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await userEvent.click(await screen.findByTitle("PLM-0020 · B-Sensor"));
    expect(screen.getByLabelText("PLM Project Name")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("PLM Project Name"), "Line");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("shows an example in each field and what the Project Code is for (P9zzj)", async () => {
    base([]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByRole("button", { name: "Not in PLM · Enter manually" }));
    expect(screen.getByLabelText("PLM Project Name")).toHaveAttribute(
      "placeholder",
      "e.g. PG-xxx, xxx-B01, xxx-D01",
    );
    expect(screen.getByLabelText("PLM Project Code")).toHaveAttribute(
      "placeholder",
      "e.g. RGExxxx-01CS",
    );
    expect(screen.getByLabelText("Project NickName")).toHaveAttribute("placeholder", "e.g. Thetis");
    expect(screen.getByLabelText("Project Code")).toHaveAttribute("placeholder", "e.g. S5x9999");
    await userEvent.hover(screen.getByLabelText("About Project Code"));
    expect(await screen.findByText("The code used in the Perforce depot path")).toBeInTheDocument();
  });

  it("lists the Projects already on the PLM Project and still saves a new one", async () => {
    base([USED]);
    const sent = capturePost(13);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("Search PLM Projects"), "sensor");
    await userEvent.click(await screen.findByTitle(ERP_ITEM));
    expect(screen.getByText("This PLM Project is already used by 2 Projects")).toBeInTheDocument();
    expect(screen.getByText("PLM-0020 · PRJ2 · B-Sensor")).toBeInTheDocument();
    expect(screen.getByText("PLM-0020 · PRJ2-X · Sensor X")).toBeInTheDocument();
    expect(
      screen.getByText("You can still add it with a different Project Code or NickName."),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "Open" }).map((a) => a.getAttribute("href")),
    ).toEqual(["/projects/9", "/projects/12"]);
    await userEvent.clear(screen.getByLabelText("Project NickName"));
    await userEvent.type(screen.getByLabelText("Project NickName"), "Sensor Y");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("at /projects/13")).toBeInTheDocument();
    expect(sent.body).toMatchObject({ plmCode: "PLM-0020", name: "Sensor Y", source: "ERP" });
  });

  it("says one Project when one uses the PLM Project, and nothing for a free row", async () => {
    base([{ ...ERP, registeredProjects: [USED.registeredProjects[0]] }, CHIP]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await userEvent.click(await screen.findByTitle(ERP_ITEM));
    expect(screen.getByText("This PLM Project is already used by 1 Project")).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await userEvent.click(await screen.findByTitle(CHIP_ITEM));
    expect(screen.queryByText(/already used by/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open" })).not.toBeInTheDocument();
  });

  it("keeps what was typed when the PM opens an existing Project and comes back", async () => {
    base([USED]);
    renderAt(withBack, "/projects/new");
    await userEvent.type(screen.getByLabelText("Search PLM Projects"), "sensor");
    await userEvent.click(await screen.findByTitle(ERP_ITEM));
    await userEvent.clear(screen.getByLabelText("Project NickName"));
    await userEvent.type(screen.getByLabelText("Project NickName"), "Sensor Y");
    await userEvent.clear(screen.getByLabelText("Project Code"));
    await userEvent.type(screen.getByLabelText("Project Code"), "PRJ2-Y");
    fireEvent.change(screen.getByLabelText("PRA Date"), { target: { value: "2027-01-31" } });
    // a single Select shows the picked row, not the search text, once it closes
    const searchBefore = (screen.getByLabelText("Search PLM Projects") as HTMLInputElement).value;
    await userEvent.click(screen.getAllByRole("link", { name: "Open" })[1]);
    expect(await screen.findByText("at /projects/12")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByLabelText("Project NickName")).toHaveValue("Sensor Y");
    expect(screen.getByLabelText("Search PLM Projects")).toHaveValue(searchBefore);
    expect(screen.getByTitle(ERP_ITEM)).toBeInTheDocument();
    expect(screen.getByLabelText("Project Code")).toHaveValue("PRJ2-Y");
    expect(screen.getByLabelText("PRA Date")).toHaveValue("2027-01-31");
    expect(screen.getByLabelText("PLM Project Code")).toHaveValue("PLM-0020");
    expect(screen.getByLabelText("PLM Project Code")).toBeDisabled();
    expect(screen.getByText("This PLM Project is already used by 2 Projects")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("creates a LOCAL project once all six fields are typed", async () => {
    base([]);
    const sent = capturePost(6);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByRole("button", { name: "Not in PLM · Enter manually" }));
    for (const l of LABELS.slice(1)) expect(screen.getByLabelText(l)).toBeEnabled();
    await pickProductType("SoC");
    await userEvent.type(screen.getByLabelText("PLM Project Name"), "Local Line");
    await userEvent.type(screen.getByLabelText("PLM Project Code"), "PLM-L1");
    await userEvent.type(screen.getByLabelText("Project NickName"), "로컬 과제");
    await userEvent.type(screen.getByLabelText("Project Code"), "LOCAL-1");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("PRA Date"), { target: { value: "2027-03-31" } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent.body).toEqual({
        code: "LOCAL-1",
        name: "로컬 과제",
        source: "LOCAL",
        productType: "SOC",
        plmCode: "PLM-L1",
        plmName: "Local Line",
        praDate: "2027-03-31",
      }),
    );
  });

  it("searches by PLM Project Code and leaves out empty values", async () => {
    base([CHIP, { ...ERP, name: null, plmCode: "PLM-0999" }]);
    renderAt(tree, "/projects/new");
    await userEvent.type(screen.getByLabelText("Search PLM Projects"), "plm-0999");
    expect(await screen.findByTitle("B-Sensor Line · PLM-0999")).toBeInTheDocument();
    expect(screen.queryByText(/null/)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTitle(CHIP_ITEM)).not.toBeInTheDocument());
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
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await screen.findByTitle("PLM-A2 · Alpha-2");
    await userEvent.type(screen.getByLabelText("Search PLM Projects"), "uly");
    // The visible rows (role="option" is antd's hidden a11y list, which holds only values).
    const shown = () =>
      [...document.querySelectorAll(".ant-select-item-option")].map((o) => o.textContent);
    await waitFor(() => expect(shown()).toEqual(["PLM-C1 · Uly", "PLM-D1 · Uly Two"]));
  });

  it("fills the form from the chosen variant of a repeated code", async () => {
    base([
      { ...ERP, code: "C1", name: "Uly", plmCode: "PLM-C1", plmName: "Uly Line" },
      { ...ERP, code: "C1", name: "Gamma", plmCode: "PLM-C2", plmName: "Gamma Line" },
    ]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await userEvent.click(await screen.findByTitle("Gamma Line · PLM-C2 · Gamma"));
    expect(screen.getByLabelText("Project NickName")).toHaveValue("Gamma");
    expect(screen.getByLabelText("Project Code")).toHaveValue("C1");
    expect(screen.getByLabelText("PLM Project Code")).toHaveValue("PLM-C2");
    expect(screen.getByLabelText("PLM Project Name")).toHaveValue("Gamma Line");
  });

  it("marks all six fields as required for an ERP project, in order", async () => {
    base();
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await userEvent.click(await screen.findByTitle(ERP_ITEM));
    const els = LABELS.map((l) => screen.getByText(l, { selector: "label" }));
    els.forEach((el) => expect(el).toHaveClass("ant-form-item-required"));
    // Labels come in this order on the page.
    els
      .slice(1)
      .forEach((el, i) =>
        expect(els[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(),
      );
  });

  it("links to the project that already uses the code and NickName", async () => {
    base([CHIP]);
    server.use(
      http.post(`${API}/projects`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "server message",
            fields: [{ field: "code", reason: "IN_USE", detail: "3" }],
          },
          { status: 409 },
        ),
      ),
    );
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await userEvent.click(await screen.findByTitle(CHIP_ITEM));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText("Another Project already uses this Project Code and NickName"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open that Project" })).toHaveAttribute(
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
      expect(screen.getByLabelText("PLM Project Code")).toHaveValue("PLM-0020");
      expect(screen.getByLabelText("Project NickName")).toBeEnabled();
      expect(screen.getByLabelText("PRA Date")).toHaveValue("2026-11-30");
      expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    });

    it("lists the Projects on a used row and keeps the edits after a visit to one", async () => {
      base();
      byPlm(USED);
      renderAt(withBack, "/projects/new?plmCode=PLM-0020");
      expect(
        await screen.findByText("This PLM Project is already used by 2 Projects"),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
      await userEvent.clear(screen.getByLabelText("Project NickName"));
      await userEvent.type(screen.getByLabelText("Project NickName"), "Sensor Y");
      await userEvent.click(screen.getAllByRole("link", { name: "Open" })[0]);
      expect(await screen.findByText("at /projects/9")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Back" }));
      // The link's row is not chosen again over what the PM typed.
      expect(await screen.findByLabelText("Project NickName")).toHaveValue("Sensor Y");
    });

    it("says so and leaves the page empty when the ERP has no such row", async () => {
      base();
      byPlm(null);
      renderAt(tree, "/projects/new?plmCode=NOPE");
      expect(await screen.findByText("Not found in PLM")).toBeInTheDocument();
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
                <Link to="/projects/new">Add Project</Link>
                <ProjectNewPage />
              </>
            }
          />
        </Routes>,
        "/projects/new?plmCode=PLM-0020",
      );
      expect(await screen.findByLabelText("PLM Project Name")).toHaveValue("B-Sensor Line");
      await userEvent.click(screen.getByRole("link", { name: "Add Project" }));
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
    };
    const TWIN_ITEM = "B-Sensor Line · PLM-0030 · B-Sensor";
    // Listed before the exact rows by the server (code order), but only contains the name.
    const LIKE: ErpProject = {
      ...ERP,
      code: "PRJ0",
      plmCode: "PLM-0001",
      plmName: "B-Sensor Line 2",
    };
    const LIKE_ITEM = "B-Sensor Line 2 · PLM-0001 · B-Sensor";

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
      const asked = byName(
        [7],
        [{ ...ERP, registeredProjects: [{ id: 7, code: "PRJ2", name: "B" }] }],
      );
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
      expect(screen.getByLabelText("PLM Project Code")).toHaveValue("PLM-0020");
    });

    it("opens the search with the name and the exact rows first when there are several", async () => {
      base([LIKE, ERP, TWIN]);
      byName([], [ERP, TWIN]);
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent(NAME)}`);
      expect(await screen.findByTitle(TWIN_ITEM)).toBeInTheDocument();
      expect(screen.getByLabelText("Search PLM Projects")).toHaveValue(NAME);
      await waitFor(() => expect(shownItems()).toEqual([ERP_ITEM, TWIN_ITEM, LIKE_ITEM]));
      expect(screen.queryByLabelText("PLM Project Name")).not.toBeInTheDocument();

      // A search of the PM's own is a plain search.
      await userEvent.type(screen.getByLabelText("Search PLM Projects"), " 2");
      await waitFor(() => expect(shownItems()).toEqual([LIKE_ITEM]));
      await userEvent.click(screen.getByTitle(LIKE_ITEM));
      expect(await screen.findByLabelText("PLM Project Name")).toHaveValue("B-Sensor Line 2");
    });

    it("keeps the name in the search and says so when nothing has it", async () => {
      base();
      byName([], []);
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent("Nope Line")}`);
      expect(await screen.findByText("Not found in PLM")).toBeInTheDocument();
      expect(screen.getByLabelText("Search PLM Projects")).toHaveValue("Nope Line");
    });

    it("keeps the search and direct entry disabled until the name is resolved", async () => {
      base();
      server.use(http.get(`${API}/projects/by-plm-name`, () => delay("infinite")));
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent(NAME)}`);
      expect(await screen.findByLabelText("Search PLM Projects")).toBeDisabled();
      expect(screen.getByRole("button", { name: "Not in PLM · Enter manually" })).toBeDisabled();
    });

    it("falls back to the search with the name when resolving fails", async () => {
      base();
      byName([], [], 500);
      renderAt(routes, `/projects/new?plmName=${encodeURIComponent(NAME)}`);
      await waitFor(() => expect(screen.getByLabelText("Search PLM Projects")).toHaveValue(NAME));
      expect(screen.queryByText("Not found in PLM")).not.toBeInTheDocument();
    });

    it("uses only plmCode when both are given", async () => {
      base();
      server.use(http.get(`${API}/erp/projects/by-plm-code/:plm`, () => HttpResponse.json(ERP)));
      const asked = byName([7], []);
      renderAt(routes, `/projects/new?plmCode=PLM-0020&plmName=${encodeURIComponent(NAME)}`);
      expect(await screen.findByLabelText("PLM Project Code")).toHaveValue("PLM-0020");
      expect(asked).toEqual([]);
    });

    it("ignores an empty name", async () => {
      base();
      const asked = byName([7], []);
      renderAt(routes, "/projects/new?plmName=%20%20");
      expect(await screen.findByLabelText("Search PLM Projects")).toHaveValue("");
      expect(asked).toEqual([]);
    });
  });
});

// P9zze (ADR-0040): Add Project is in English.
describe("ProjectNewPage in English (P9zze)", () => {
  it("shows no Korean in the ERP search, a chosen ERP Project and manual entry", async () => {
    base([CHIP, ERP], 1);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByLabelText("Search PLM Projects"));
    await screen.findByText(/Showing \d+ of/);
    expect(hangulIn(document.body)).toEqual([]);
    await userEvent.click(screen.getByTitle(CHIP_ITEM));
    await screen.findByText(/PLM values/);
    expect(hangulIn(document.body)).toEqual([]);
  });

  it("shows no Korean when nothing in ERP matches", async () => {
    base([]);
    renderAt(tree, "/projects/new");
    await userEvent.click(screen.getByRole("button", { name: "Not in PLM · Enter manually" }));
    await screen.findByText("Manual entry (LOCAL)");
    expect(hangulIn(document.body)).toEqual([]);
  });
});
