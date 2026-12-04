import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Hub, SubcatType } from "../../api/types";
import { server } from "../../mocks/server";
import { CARD } from "../../test/projectFixtures";
import { API, renderAt } from "../../test/render";
import { addGroup, fromDefinition } from "./definitionModel";
import { PreviewPane } from "./PreviewPane";

const STATE = fromDefinition({
  sections: [
    {
      sectionKey: "common",
      name: "공통",
      subcatType: null,
      minItems: 0,
      inputs: [
        {
          inputKey: "jira_key",
          type: "TEXT",
          label: "Jira",
          required: false,
          attrs: [],
          options: [],
        },
        {
          inputKey: "pd",
          type: "DROPDOWN",
          label: "Power Domain",
          required: false,
          attrs: [
            { key: "option_source", values: ["QUERY"] },
            { key: "option_query_id", values: ["88"] },
          ],
          options: [],
        },
      ],
    },
  ],
});

const SQL = { 88: "SELECT :in_jira_key VALUE, 'x' LABEL FROM DUAL" };
const SUBCATS: SubcatType[] = [];
const HUB: Hub = {
  project: { ...CARD, id: 1 },
  revisions: [{ id: 5, name: "EVT1", milestones: [] }],
  commonSystems: [],
  revisionMatrix: [],
  recommendedOnly: [],
};

describe("PreviewPane", () => {
  it("tells that a System without Inputs is used once added, with nothing to try (P9zx)", () => {
    const empty = fromDefinition({
      sections: [{ sectionKey: "common", name: "공통", subcatType: null, minItems: 0, inputs: [] }],
    });
    renderAt(<PreviewPane state={empty} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    expect(screen.getByText("별도로 입력할 정보가 없습니다.")).toBeInTheDocument();
    expect(
      screen.getByText("사용자는 이 System을 추가한 뒤 사용할 수 있습니다."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "시험 값 초기화" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("샘플 Project")).not.toBeInTheDocument();
  });

  it("asks for a sample Project only when an Input or a listed Item zone needs a query (P9zx)", () => {
    const text = fromDefinition({
      sections: [{ ...STATE[0], inputs: [STATE[0].inputs[0]] }],
    });
    const { unmount } = renderAt(
      <PreviewPane state={text} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />,
    );
    expect(screen.getByLabelText(/Jira/)).toBeInTheDocument();
    expect(screen.queryByLabelText("샘플 Project")).not.toBeInTheDocument();
    expect(screen.queryByText("샘플을 바꾸면 시험 값이 초기화됩니다")).not.toBeInTheDocument();
    unmount();
    const listed = fromDefinition({
      sections: [
        text[0],
        {
          sectionKey: "blk",
          name: "Block별",
          subcatType: "BLOCK",
          minItems: 0,
          inputs: [
            {
              inputKey: "cfg",
              type: "TEXT",
              label: "Config",
              required: false,
              attrs: [],
              options: [],
            },
          ],
        },
      ],
    });
    renderAt(<PreviewPane state={listed} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    expect(screen.getByLabelText("샘플 Project")).toBeInTheDocument();
  });

  it("resets the tried values and added Items without a sample (P9zx)", async () => {
    const ud = fromDefinition({
      sections: [
        { ...STATE[0], inputs: [STATE[0].inputs[0]] },
        {
          sectionKey: "dash",
          name: "Dashboards",
          subcatType: "USER_DEFINED",
          minItems: 0,
          itemLabel: "Dashboard",
          inputs: [
            {
              inputKey: "jql",
              type: "TEXT",
              label: "JQL",
              required: false,
              attrs: [],
              options: [],
            },
          ],
        },
      ],
    });
    const types: SubcatType[] = [
      {
        id: 1,
        typeCode: "USER_DEFINED",
        typeName: "User Defined",
        listQueryId: null,
        needRevision: false,
        use: true,
        userDefined: true,
      },
    ];
    renderAt(<PreviewPane state={ud} querySqlById={SQL} subcatTypes={types} scope="PR" />);
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    await userEvent.type(screen.getByLabelText("Dashboard name"), "버그{Enter}");
    expect(screen.getByText("버그", { selector: "b" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "시험 값 초기화" }));
    expect(screen.getByLabelText(/Jira/)).toHaveValue("");
    expect(screen.queryByText("버그", { selector: "b" })).not.toBeInTheDocument();
    expect(screen.getByText("No Dashboard yet")).toBeInTheDocument();
  });

  it("resets the tried values but keeps the chosen sample (P9zx)", async () => {
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
    );
    renderAt(<PreviewPane state={STATE} querySqlById={SQL} subcatTypes={SUBCATS} scope="P" />);
    await userEvent.click(screen.getByLabelText("샘플 Project"));
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
    await waitFor(() => expect(screen.getByLabelText(/Power Domain/)).toBeEnabled());
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByRole("button", { name: "시험 값 초기화" }));
    expect(screen.getByLabelText(/Jira/)).toHaveValue("");
    // Still the sample's form: the query option is not waiting for a sample.
    expect(screen.getByLabelText(/Power Domain/)).toBeEnabled();
    expect(screen.queryByText("샘플 Project를 고르면 조회합니다")).not.toBeInTheDocument();
  });

  it("takes Text input without a sample, and holds back a query option with the reason (P9zv)", async () => {
    let ran = false;
    server.use(
      http.post(`${API}/admin/queries/test`, () => {
        ran = true;
        return HttpResponse.json({ columns: [], rows: [], truncated: false });
      }),
    );
    renderAt(<PreviewPane state={STATE} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    await userEvent.type(screen.getByLabelText(/Jira/), "DV-A");
    expect(screen.getByLabelText(/Jira/)).toHaveValue("DV-A");
    expect(screen.getByLabelText(/Power Domain/)).toBeDisabled();
    expect(screen.getByText("샘플 Project와 Revision을 고르면 조회합니다")).toBeInTheDocument();
    expect(screen.getByText("샘플을 바꾸면 시험 값이 초기화됩니다")).toBeInTheDocument();
    expect(ran).toBe(false);
  });

  it("has no sample Revision for a P System, and words the reason by Project only (P9zv)", () => {
    renderAt(<PreviewPane state={STATE} querySqlById={SQL} subcatTypes={SUBCATS} scope="P" />);
    expect(screen.getByLabelText("샘플 Project")).toBeInTheDocument();
    expect(screen.queryByLabelText("샘플 Revision")).not.toBeInTheDocument();
    expect(screen.getByText("샘플 Project를 고르면 조회합니다")).toBeInTheDocument();
  });

  it("checks Checkboxes without a sample: none or a plugin Action, but not a SQL Action (P9zv)", async () => {
    const box = (inputKey: string, label: string, action?: string) => ({
      inputKey,
      type: "CHECKBOX" as const,
      label,
      required: false,
      attrs: action ? [{ key: "action_type", values: [action] }] : [],
      options: [],
    });
    const state = fromDefinition({
      sections: [
        {
          sectionKey: "common",
          name: "공통",
          subcatType: null,
          minItems: 0,
          inputs: [
            box("ok", "확인함"),
            box("jira", "Jira 확인", "PLUGIN"),
            box("sql", "SQL 확인", "SQL"),
          ],
        },
      ],
    });
    renderAt(<PreviewPane state={state} querySqlById={SQL} subcatTypes={SUBCATS} scope="P" />);
    await userEvent.click(screen.getByRole("checkbox", { name: "확인함" }));
    expect(screen.getByRole("checkbox", { name: "확인함" })).toBeChecked();
    expect(screen.queryByText("Not checked in preview")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: "Jira 확인" }));
    expect(screen.getByRole("checkbox", { name: "Jira 확인" })).toBeChecked();
    expect(screen.getByText("Not checked in preview")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "SQL 확인" })).toBeDisabled();
    expect(screen.getByText("샘플 Project를 고르면 조회합니다")).toBeInTheDocument();
  });

  it("does not run or pass a plugin Action with a sample either (P9zv)", async () => {
    let ran = false;
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
      http.post(`${API}/admin/queries/test`, () => {
        ran = true;
        return HttpResponse.json({ columns: [], rows: [], truncated: false });
      }),
    );
    const state = fromDefinition({
      sections: [
        {
          sectionKey: "common",
          name: "공통",
          subcatType: null,
          minItems: 0,
          inputs: [
            {
              inputKey: "jira",
              type: "CHECKBOX",
              label: "Jira 확인",
              required: false,
              attrs: [{ key: "action_type", values: ["PLUGIN"] }],
              options: [],
            },
            // A query option, so that the sample picker is shown (P9zx).
            STATE[0].inputs[1],
          ],
        },
      ],
    });
    renderAt(<PreviewPane state={state} querySqlById={SQL} subcatTypes={SUBCATS} scope="P" />);
    await userEvent.click(screen.getByLabelText("샘플 Project"));
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
    await userEvent.click(await screen.findByRole("checkbox", { name: "Jira 확인" }));
    expect(screen.getByRole("checkbox", { name: "Jira 확인" })).toBeChecked();
    expect(screen.getByText("Not checked in preview")).toBeInTheDocument();
    expect(ran).toBe(false);
  });

  it("adds a User Defined Item without a sample Project, worded by the guidance being edited (P9zq)", async () => {
    const ud = fromDefinition({
      sections: [
        STATE[0],
        {
          sectionKey: "dash",
          name: "Dashboards",
          subcatType: "USER_DEFINED",
          minItems: 1,
          itemLabel: "Dashboard",
          itemPlaceholder: "예: ABC 버그 현황",
          inputs: [
            { inputKey: "jql", type: "TEXT", label: "JQL", required: true, attrs: [], options: [] },
          ],
        },
      ],
    });
    const types: SubcatType[] = [
      {
        id: 1,
        typeCode: "USER_DEFINED",
        typeName: "User Defined",
        listQueryId: null,
        needRevision: false,
        use: true,
        userDefined: true,
      },
    ];
    renderAt(<PreviewPane state={ud} querySqlById={SQL} subcatTypes={types} scope="PR" />);
    expect(screen.getByText("No Dashboard yet")).toBeInTheDocument();
    expect(screen.getByLabelText(/Power Domain/)).toBeInTheDocument(); // the rest as before
    const name = screen.getByLabelText("Dashboard name");
    expect(name).toHaveAttribute("placeholder", "예: ABC 버그 현황");
    await userEvent.type(name, "버그{Enter}");
    expect(screen.getByText("버그", { selector: "b" })).toBeInTheDocument();
    expect(screen.getByLabelText(/JQL/)).toHaveFocus();
  });

  it("shows a listed Item zone's Inputs once without a sample Project", () => {
    const blk = fromDefinition({
      sections: [
        STATE[0],
        {
          sectionKey: "blk",
          name: "Block별",
          subcatType: "BLOCK",
          minItems: 1,
          inputs: [
            {
              inputKey: "path",
              type: "TEXT",
              label: "Config Path",
              required: false,
              attrs: [],
              options: [],
            },
          ],
        },
      ],
    });
    renderAt(<PreviewPane state={blk} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    expect(screen.getByLabelText(/Config Path/)).toBeInTheDocument();
  });

  it("runs a query option with the sample Project and the values typed in the preview", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
      http.post(`${API}/admin/queries/test`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          columns: ["VALUE", "LABEL"],
          rows: [["DV-A", "From DV-A"]],
          truncated: false,
        });
      }),
    );
    renderAt(<PreviewPane state={STATE} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    await userEvent.type(screen.getByLabelText("샘플 Project"), "A");
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
    await userEvent.click(screen.getByLabelText("샘플 Revision"));
    await userEvent.click(await screen.findByTitle("EVT1"));

    await userEvent.type(await screen.findByLabelText(/Jira/), "DV-A");
    await userEvent.click(screen.getByLabelText(/Power Domain/));
    expect(await screen.findByTitle("From DV-A")).toBeInTheDocument();
    await waitFor(() =>
      expect(body).toEqual({
        purpose: "OPTION",
        sqlText: SQL[88],
        sampleProjectId: 1,
        sampleRevisionId: 5,
        binds: { in_jira_key: "DV-A" },
      }),
    );
    expect(screen.queryByRole("button", { name: "저장" })).not.toBeInTheDocument();
  });

  it("runs an option API with the unsaved params filled from the preview (P9zzh)", async () => {
    const state = fromDefinition({
      sections: [
        {
          sectionKey: "common",
          name: "공통",
          subcatType: null,
          minItems: 0,
          inputs: [
            {
              inputKey: "jira",
              type: "TEXT",
              label: "Jira",
              required: false,
              attrs: [],
              options: [],
            },
            {
              inputKey: "proj",
              type: "DROPDOWN",
              label: "Jira Project",
              required: false,
              attrs: [
                { key: "option_source", values: ["API"] },
                { key: "option_api_key", values: ["jira_projects"] },
                { key: "option_api_param.jira", values: ["{{in.jira}}"] },
              ],
              options: [],
            },
          ],
        },
      ],
    });
    let body: unknown;
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
      http.post(`${API}/admin/option-apis/test`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({
          options: [{ value: "ABC", label: "ABC - Alpha" }],
          truncated: false,
        });
      }),
    );
    renderAt(<PreviewPane state={state} querySqlById={{}} subcatTypes={SUBCATS} scope="P" />);
    expect(screen.getByText("샘플 Project를 고르면 조회합니다")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("샘플 Project"), "A");
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));

    expect(await screen.findByText("Enter Jira first")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Jira$/), "JIRA_A");
    await userEvent.click(screen.getByLabelText(/Jira Project/));
    expect(await screen.findByTitle("ABC - Alpha")).toBeInTheDocument();
    expect(body).toEqual({
      apiKey: "jira_projects",
      params: { jira: "JIRA_A" },
      projectId: 1,
    });
  });

  it("runs a query with EVT0 the sample Project does not have yet, by name", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
      http.get(`${API}/projects/1/hub`, () => HttpResponse.json(HUB)),
      http.post(`${API}/admin/queries/test`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ columns: ["VALUE", "LABEL"], rows: [], truncated: false });
      }),
    );
    renderAt(<PreviewPane state={STATE} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    await userEvent.type(screen.getByLabelText("샘플 Project"), "A");
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
    await userEvent.click(screen.getByLabelText("샘플 Revision"));
    await userEvent.click(await screen.findByTitle("EVT0"));

    await userEvent.click(await screen.findByLabelText(/Power Domain/));
    await waitFor(() =>
      expect(body).toEqual({
        purpose: "OPTION",
        sqlText: SQL[88],
        sampleProjectId: 1,
        sampleRevisionName: "EVT0",
        binds: {},
      }),
    );
  });
});

describe("PreviewPane query defaults", () => {
  const button = (attrs: { key: string; values: string[] }[]) =>
    fromDefinition({
      sections: [
        {
          sectionKey: "common",
          name: "공통",
          subcatType: null,
          minItems: 0,
          inputs: [
            {
              inputKey: "mods",
              type: "BUTTON",
              label: "담당 모듈",
              required: false,
              attrs: [
                { key: "option_source", values: ["QUERY"] },
                { key: "option_query_id", values: ["88"] },
                { key: "default_source", values: ["QUERY"] },
                { key: "default_query_id", values: ["89"] },
                ...attrs,
              ],
              options: [],
            },
          ],
        },
      ],
    });
  const OPTIONS = {
    columns: ["VALUE", "LABEL"],
    rows: [
      ["m1", "Mod 1"],
      ["m2", "Mod 2"],
      ["m3", "Mod 3"],
    ],
    truncated: false,
  };
  // The sample's queries: OPTION lists m1–m3, DEFAULT answers `defaults`.
  const mock = (defaults: unknown[][] | "fail", sql = "SELECT 'm2' VALUE FROM DUAL") => {
    const purposes: string[] = [];
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 1, code: "PRJ1", displayName: "A칩" }]),
      ),
      http.post(`${API}/admin/queries/test`, async ({ request }) => {
        const body = (await request.json()) as { purpose: string; sqlText: string };
        purposes.push(body.purpose);
        if (body.purpose !== "DEFAULT") return HttpResponse.json(OPTIONS);
        expect(body.sqlText).toBe(sql);
        if (defaults === "fail")
          return HttpResponse.json({ code: "QUERY_FAILED", message: "ORA-00942" }, { status: 400 });
        return HttpResponse.json({ columns: ["VALUE"], rows: defaults, truncated: false });
      }),
    );
    return { purposes, sqls: { 88: "SELECT 'm1' VALUE, 'Mod 1' LABEL FROM DUAL", 89: sql } };
  };
  const pickSample = async () => {
    await userEvent.click(screen.getByLabelText("샘플 Project"));
    await userEvent.click(await screen.findByTitle("PRJ1 · A칩"));
  };
  const checked = async () => {
    await userEvent.click(await screen.findByRole("button", { name: "Look up 담당 모듈" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Mod 1");
    return [...within(dialog).queryAllByRole("checkbox"), ...within(dialog).queryAllByRole("radio")]
      .filter((b) => (b as HTMLInputElement).checked)
      .map((b) => b.closest("label")!.textContent);
  };

  it("fills a multi Button with its query default once a sample is picked, as the PM sees it", async () => {
    // Duplicates are dropped, and so are a NULL and a value the option query does not list.
    const { sqls } = mock([["m2"], ["m3"], ["m2"], [null], ["m9"]]);
    renderAt(
      <PreviewPane
        state={button([{ key: "multi_yn", values: ["Y"] }])}
        querySqlById={sqls}
        subcatTypes={SUBCATS}
        scope="P"
      />,
    );
    await pickSample();
    expect(await checked()).toEqual(["Mod 2", "Mod 3"]);
  });

  it("fills a multi-select Dropdown with every query default row too (P9zzi)", async () => {
    const { sqls } = mock([["m2"], ["m3"]]);
    const state = button([{ key: "multi_yn", values: ["Y"] }]);
    state[0].inputs[0] = { ...state[0].inputs[0], type: "DROPDOWN" };
    renderAt(<PreviewPane state={state} querySqlById={sqls} subcatTypes={SUBCATS} scope="P" />);
    await pickSample();
    const field = screen.getByLabelText(/담당 모듈/).closest(".ant-select")!;
    await waitFor(() => expect(field).toHaveTextContent(/m2.*m3/));
  });

  it("keeps only the first query default for a single-choice Button", async () => {
    const { sqls } = mock([["m3"], ["m1"]]);
    renderAt(
      <PreviewPane state={button([])} querySqlById={sqls} subcatTypes={SUBCATS} scope="P" />,
    );
    await pickSample();
    expect(await checked()).toEqual(["Mod 3"]);
  });

  it("leaves the cell empty when the default query fails", async () => {
    const { sqls } = mock("fail");
    renderAt(
      <PreviewPane state={button([])} querySqlById={sqls} subcatTypes={SUBCATS} scope="P" />,
    );
    await pickSample();
    expect(await screen.findByRole("button", { name: "Look up 담당 모듈" })).toBeEnabled();
    expect(screen.getByText("Nothing selected")).toBeInTheDocument();
    expect(await checked()).toEqual([]);
  });

  it("does not run a default query that reads an Input still empty, as on the PM screen", async () => {
    const sql = "SELECT :in_jira_key VALUE FROM DUAL";
    const { purposes, sqls } = mock([["m2"]], sql);
    renderAt(
      <PreviewPane state={button([])} querySqlById={sqls} subcatTypes={SUBCATS} scope="P" />,
    );
    await pickSample();
    expect(await screen.findByRole("button", { name: "Look up 담당 모듈" })).toBeEnabled();
    expect(screen.getByText("Nothing selected")).toBeInTheDocument();
    expect(purposes).not.toContain("DEFAULT");
  });
});

describe("PreviewPane zones (P9zg)", () => {
  const input = (inputKey: string, label: string, inputGroup: string | null) => ({
    inputKey,
    type: "TEXT" as const,
    label,
    required: true,
    attrs: [],
    options: [],
    inputGroup,
  });
  const GROUPED = fromDefinition({
    sections: [
      {
        sectionKey: "common",
        name: "Common",
        subcatType: null,
        minItems: 0,
        inputs: [
          input("jira_key", "Jira", null),
          input("reg", "Reg", "Regression"),
          input("env", "Env", "Environment"),
        ],
      },
    ],
  });
  const zoneNames = () => screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"));

  it("draws PM zones without definition editing controls, including for a Draft", () => {
    renderAt(<PreviewPane state={GROUPED} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    expect(zoneNames()).toEqual(["Common", "Regression", "Environment"]);
    expect(screen.queryByText("한 번 입력")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /위로|아래로|삭제|Input 추가/ }),
    ).not.toBeInTheDocument();
  });

  it("draws the static preview as the PM's form sheet, zones or not (P9zm)", () => {
    const { unmount } = renderAt(
      <PreviewPane state={GROUPED} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />,
    );
    const sheet = () => document.querySelector(".reg-form-sheet") as HTMLElement;
    expect(sheet()).toContainElement(screen.getByRole("group", { name: "Regression" }));
    expect(
      screen.getByRole("group", { name: "Environment" }).querySelector(".reg-form-fields"),
    ).not.toBeNull();
    unmount();
    renderAt(<PreviewPane state={STATE} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    expect(sheet()).toContainElement(screen.getByLabelText(/Jira/));
    expect(screen.getByLabelText(/Jira/).closest(".reg-form-fields")).not.toBeNull();
  });

  it("heads a per-Item zone by name only", () => {
    const state = fromDefinition({
      sections: [
        {
          sectionKey: "common",
          name: "Common",
          subcatType: null,
          minItems: 0,
          inputs: [input("jira_key", "Jira", null)],
        },
        {
          sectionKey: "block",
          name: "Block별",
          subcatType: "BLOCK",
          minItems: 0,
          inputs: [input("cfg", "Config", null)],
        },
      ],
    });
    renderAt(<PreviewPane state={state} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    expect(zoneNames()).toEqual(["Common", "Block별"]);
    expect(screen.queryByText("Item 예시")).not.toBeInTheDocument();
  });

  it("hides empty Input Groups", () => {
    renderAt(
      <PreviewPane
        state={addGroup(GROUPED, "Empty")}
        querySqlById={SQL}
        subcatTypes={SUBCATS}
        scope="PR"
      />,
    );
    expect(zoneNames()).toEqual(["Common", "Regression", "Environment"]);
  });

  it("has no move buttons for a published version", () => {
    renderAt(<PreviewPane state={GROUPED} querySqlById={SQL} subcatTypes={SUBCATS} scope="PR" />);
    expect(zoneNames()).toEqual(["Common", "Regression", "Environment"]);
    expect(screen.queryByRole("button", { name: /위로|아래로/ })).not.toBeInTheDocument();
  });
});
