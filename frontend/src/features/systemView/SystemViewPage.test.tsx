import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setEmbedEntry } from "../../app/session";
import { server } from "../../mocks/server";
import { hangulIn } from "../../test/hangul";
import { API, newQueryClient, renderAt } from "../../test/render";
import { SystemViewPage } from "./SystemViewPage";

const SYSTEM = {
  systemId: 3,
  systemCode: "DVFS",
  systemName: "DVFS",
  scope: "PR",
  description: "전압/주파수 스펙 관리",
  owners: ["김OO", "윤OO"],
  latestVersionNo: 3,
};

const row = (id: number, name: string, rev: string, extra = {}) => ({
  registrationId: id,
  projectId: id,
  projectDisplayName: name,
  revisionName: rev,
  status: "IN_PROGRESS",
  missingCount: 0,
  versionNo: 3,
  supportStart: null,
  supportEnd: "2026-07-22",
  supportEndDefault: true,
  values: { jira: [`J-${id}`], path: [`/p/${id}`], block: ["CPU", "GPU"] },
  ...extra,
});

const LIST = {
  system: SYSTEM,
  counts: { IN_PROGRESS: 9, INCOMPLETE: 2, DONE: 1, DEACTIVATED: 0 },
  columns: [
    { key: "jira", label: "Jira Project Key", kind: "INPUT" },
    { key: "path", label: "결과 경로", kind: "INPUT" },
    { key: "note", label: "알림 채널", kind: "INPUT" },
    { key: "block", label: "Block", kind: "SECTION" },
  ],
  rows: [
    row(31, "A칩", "EVT1", { status: "INCOMPLETE", missingCount: 1, versionNo: 2 }),
    row(40, "B센서", "EVT0", { supportEnd: null, supportEndDefault: false }),
    row(52, "C-LSI", "EVT1", {
      supportStart: "2026-04-01",
      supportEnd: "2026-08-30",
      supportEndDefault: false,
    }),
  ],
};

const cell = (values: string[], diff = false, extra = {}) => ({
  values,
  source: values.length ? "USER" : null,
  absent: null,
  versionNo: null,
  diff,
  ...extra,
});

const COMPARE = {
  system: SYSTEM,
  base: 31,
  columns: [
    { registrationId: 31, label: "A칩/EVT1", versionNo: 2, status: "INCOMPLETE", missingCount: 1 },
    {
      registrationId: 52,
      label: "C-LSI/EVT1",
      versionNo: 3,
      status: "IN_PROGRESS",
      missingCount: 0,
    },
  ],
  rows: [
    {
      sectionKey: "common",
      sectionName: "Common",
      item: null,
      inputKey: "jira",
      label: "Jira Project Key",
      required: true,
      cells: { "31": cell(["DVFS-A"]), "52": cell(["DVFS-C"], true) },
    },
    {
      sectionKey: "common",
      sectionName: "Common",
      item: null,
      inputKey: "note",
      label: "알림 채널",
      required: false,
      cells: {
        "31": cell(["#dvfs"], false, { source: "DEFAULT" }),
        "52": cell(["#dvfs"], false, { source: "DEFAULT" }),
      },
    },
    {
      sectionKey: "common",
      sectionName: "Common",
      item: null,
      inputKey: "pd",
      label: "Power Domain",
      required: false,
      cells: {
        "31": cell([], false, { absent: "NOT_IN_VERSION", versionNo: 2 }),
        "52": cell(["PD_MAIN"], true),
      },
    },
    {
      sectionKey: "block",
      sectionName: "Block",
      item: "NPU",
      inputKey: "spec",
      label: "Spec 경로",
      required: true,
      cells: { "31": cell([], false, { absent: "NO_ITEM" }), "52": cell(["/npu"], true) },
    },
  ],
};

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

const tree = (
  <>
    <Routes>
      <Route path="/systems/:sid" element={<SystemViewPage />} />
      <Route path="/registrations/:regId" element={<p>입력 화면</p>} />
    </Routes>
    <Routes>
      <Route path="*" element={<Where />} />
    </Routes>
  </>
);

const where = () => screen.getByTestId("where").textContent;

let listQueries: URLSearchParams[] = [];
let compareQueries: URLSearchParams[] = [];

beforeEach(() => {
  localStorage.clear();
  listQueries = [];
  compareQueries = [];
  server.use(
    http.get(`${API}/systems/3/registrations`, ({ request }) => {
      listQueries.push(new URL(request.url).searchParams);
      return HttpResponse.json(LIST);
    }),
    http.get(`${API}/systems/3/compare`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      compareQueries.push(q);
      return HttpResponse.json({ ...COMPARE, base: Number(q.get("base") ?? 31) });
    }),
  );
});

describe("SystemViewPage (S12) header and Project 목록", () => {
  it("shows the System, its current version and counts per status", async () => {
    renderAt(tree, "/systems/3");
    expect(await screen.findByRole("heading", { name: "DVFS" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Project Systems" })).toBeInTheDocument();
    expect(
      screen.getByText("전압/주파수 스펙 관리 · Owners: 김OO, 윤OO · Current v3"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("count-IN_PROGRESS")).toHaveTextContent("9");
    expect(screen.getByTestId("count-INCOMPLETE")).toHaveTextContent("2");
    expect(screen.getByTestId("count-DONE")).toHaveTextContent("1");
    // all of the System's Registrations (canvas F6), not just the filtered rows
    expect(screen.getByRole("tab", { name: "Projects · 12", selected: true })).toBeInTheDocument();
    expect(listQueries[0].get("team")).toBe("all");
  });

  it("lists Registrations with the picked Input columns, remembered in the browser", async () => {
    renderAt(tree, "/systems/3");
    const a = (await screen.findByText("A칩 / EVT1")).closest("tr")!;
    expect(within(a).getByText("Needs input 1")).toBeInTheDocument();
    expect(within(a).getByText("v2")).toBeInTheDocument();
    expect(within(a).getByText("~ 26-07-22 (PRA)")).toBeInTheDocument();
    const b = screen.getByText("B센서 / EVT0").closest("tr")!;
    expect(within(b).getByText("~ PRA not set")).toBeInTheDocument();
    const c = screen.getByText("C-LSI / EVT1").closest("tr")!;
    expect(within(c).getByText("26-04-01 ~ 26-08-30")).toBeInTheDocument();
    expect(screen.getByText(/Per-Item Input Groups show as Item lists/)).toBeInTheDocument();
    expect(
      screen.getByText(/^Rows: every Project and Revision with this System/),
    ).toBeInTheDocument();
    // the first three columns by default
    expect(screen.getByRole("columnheader", { name: "Jira Project Key" })).toBeInTheDocument();
    expect(within(a).getByText("J-31")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Block" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Block" }));
    expect(await screen.findByRole("columnheader", { name: "Block" })).toBeInTheDocument();
    expect(within(a).getByText("CPU, GPU")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Jira Project Key ✓" }));
    expect(
      screen.queryByRole("columnheader", { name: "Jira Project Key" }),
    ).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("reg:s12-columns:3")!)).toEqual([
      "path",
      "note",
      "block",
    ]);
  });

  it("filters by status and team through the request", async () => {
    renderAt(tree, "/systems/3");
    await screen.findByText("A칩 / EVT1");
    await userEvent.click(screen.getByRole("radio", { name: "My team" }).closest("label")!);
    await waitFor(() => expect(listQueries.at(-1)?.get("team")).toBe("mine"));
    expect(where()).toContain("team=mine");
    await userEvent.click(screen.getByRole("combobox", { name: "Status" }));
    await userEvent.click(await screen.findByTitle("Needs input"));
    await waitFor(() => expect(listQueries.at(-1)?.get("status")).toBe("INCOMPLETE"));
    expect(where()).toContain("status=INCOMPLETE");
  });

  it("compares the checked Registrations", async () => {
    renderAt(tree, "/systems/3");
    const a = (await screen.findByText("A칩 / EVT1")).closest("tr")!;
    const c = screen.getByText("C-LSI / EVT1").closest("tr")!;
    expect(screen.getByRole("button", { name: "Compare 0 selected" })).toBeDisabled();
    await userEvent.click(within(a).getByRole("checkbox"));
    await userEvent.click(within(c).getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Compare 2 selected" }));
    await waitFor(() => expect(where()).toBe("/systems/3?tab=compare&regs=31%2C52"));
  });

  it("opens a Registration from its row", async () => {
    renderAt(tree, "/systems/3");
    await userEvent.click(await screen.findByRole("link", { name: "B센서 / EVT0" }));
    expect(await screen.findByText("입력 화면")).toBeInTheDocument();
  });
});

describe("SystemViewPage (S12) 값 비교", () => {
  it("lines up the values and marks the cells that differ from the base", async () => {
    renderAt(tree, "/systems/3?tab=compare&regs=31,52");
    expect(
      await screen.findByRole("tab", { name: "Compare values", selected: true }),
    ).toBeInTheDocument();
    const jira = (await screen.findByText("Jira Project Key")).closest("tr")!;
    const [, base, other] = within(jira).getAllByRole("cell");
    expect(base).toHaveAttribute("data-base", "true");
    expect(other).toHaveAttribute("data-diff", "true");
    expect(other).toHaveTextContent("DVFS-C");
    const pd = screen.getByText("Power Domain").closest("tr")!;
    expect(within(pd).getByText("Not in v2")).toBeInTheDocument();
    expect(screen.getByText("NPU")).toBeInTheDocument();
    expect(screen.getByText("No Items")).toBeInTheDocument();
    const note = screen.getByText("알림 채널").closest("tr")!;
    expect(within(note).getAllByText("Default")).toHaveLength(2);
    expect(screen.getByText("3 different values · 1 Items on one side only")).toBeInTheDocument();
    expect(screen.getByText(/Click a value to open that Project's form$/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Base · A칩/EVT1 · v2" })).toBeInTheDocument();
  });

  it("shows only the differences when asked", async () => {
    renderAt(tree, "/systems/3?tab=compare&regs=31,52");
    await screen.findByText("알림 채널");
    await userEvent.click(screen.getByRole("checkbox", { name: "Differences only" }));
    expect(screen.queryByText("알림 채널")).not.toBeInTheDocument();
    expect(screen.getByText("Jira Project Key")).toBeInTheDocument();
  });

  it("changes the base and drops a Registration through the URL", async () => {
    renderAt(tree, "/systems/3?tab=compare&regs=31,52");
    await userEvent.click(await screen.findByRole("button", { name: "C-LSI/EVT1 · v3" }));
    await waitFor(() => expect(compareQueries.at(-1)?.get("base")).toBe("52"));
    expect(where()).toContain("base=52");
    await userEvent.click(screen.getByRole("button", { name: "Remove A칩/EVT1" }));
    await waitFor(() => expect(where()).toContain("regs=52"));
  });

  it("asks for a Project to compare when none is picked", async () => {
    renderAt(tree, "/systems/3?tab=compare");
    expect(await screen.findByText("Choose Projects to compare")).toBeInTheDocument();
  });

  it("asks for another Registration when only one is picked, and adds it", async () => {
    server.use(
      http.get(`${API}/systems/3/compare`, () =>
        HttpResponse.json({ ...COMPARE, columns: [COMPARE.columns[0]], rows: [] }),
      ),
    );
    renderAt(tree, "/systems/3?tab=compare&regs=31");
    expect(await screen.findByText("Add Projects to compare")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: "+ Add to compare" }));
    await userEvent.click(await screen.findByTitle("B센서 / EVT0"));
    await waitFor(() => expect(where()).toContain("regs=31%2C40"));
    expect(listQueries.some((q) => q.get("team") === "all")).toBe(true);
  });

  it("opens the Registration of a value", async () => {
    renderAt(tree, "/systems/3?tab=compare&regs=31,52");
    await userEvent.click(await screen.findByRole("link", { name: "DVFS-C" }));
    expect(await screen.findByText("입력 화면")).toBeInTheDocument();
  });
});

describe("SystemViewPage (S12) in a System page popup (S5-E)", () => {
  afterEach(() => setEmbedEntry(null));

  it("goes back with the browser history instead of to Project System 현황", async () => {
    setEmbedEntry("/embed/registration?projectCode=PRJ7&systemCode=DVFS");
    render(
      <QueryClientProvider client={newQueryClient()}>
        <MemoryRouter
          initialEntries={["/registrations/31", "/systems/3?tab=compare&regs=31"]}
          initialIndex={1}
        >
          {tree}
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { name: "DVFS" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Go to Project Systems" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("← Back"));
    expect(await screen.findByText("입력 화면")).toBeInTheDocument();
  });
});

// P9zze (ADR-0040): S12 is in English. Data keeps its own language: Project display names, the
// System description, owners and the ADMIN's Input labels.
describe("SystemViewPage in English (P9zze)", () => {
  const DATA = [
    "전압/주파수 스펙 관리",
    "김OO",
    "윤OO",
    "A칩",
    "B센서",
    "Spec 경로",
    "결과 경로",
    "알림 채널",
  ];

  it("shows no Korean on the Project list, its status filter and the compare tab", async () => {
    renderAt(tree, "/systems/3");
    await screen.findByRole("heading", { name: "DVFS" });
    await screen.findByText(/^Rows: every Project and Revision/);
    expect(hangulIn(document.body, DATA)).toEqual([]);
    await userEvent.click(screen.getByRole("combobox", { name: "Status" }));
    await screen.findAllByRole("option");
    expect(hangulIn(document.body, DATA)).toEqual([]);
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("tab", { name: "Compare values" }));
    await screen.findByText("Choose Projects to compare");
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });

  it("shows no Korean when comparing", async () => {
    renderAt(tree, "/systems/3?tab=compare&regs=31,52");
    await screen.findByText(/different values/);
    expect(hangulIn(document.body, DATA)).toEqual([]);
  });
});
