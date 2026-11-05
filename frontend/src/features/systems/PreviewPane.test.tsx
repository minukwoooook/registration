import { screen, waitFor } from "@testing-library/react";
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
  it("tells, like the PM screen, that a System without Inputs is complete once registered", () => {
    const empty = fromDefinition({
      sections: [{ sectionKey: "common", name: "공통", subcatType: null, minItems: 0, inputs: [] }],
    });
    renderAt(<PreviewPane state={empty} querySqlById={SQL} subcatTypes={SUBCATS} />);
    expect(
      screen.getByText("입력 항목이 없는 System입니다. 추가만으로 등록 완료됩니다."),
    ).toBeInTheDocument();
  });

  it("runs no query until a sample Project is chosen", () => {
    renderAt(<PreviewPane state={STATE} querySqlById={SQL} subcatTypes={SUBCATS} />);
    expect(
      screen.getByText("샘플 Project를 고르면 쿼리 옵션과 Block 목록을 실행해 봅니다"),
    ).toBeInTheDocument();
    expect(screen.getByText(/미리보기에서는 실행하지 않음/)).toBeInTheDocument();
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
    renderAt(<PreviewPane state={ud} querySqlById={SQL} subcatTypes={types} />);
    expect(screen.getByText("추가한 Dashboard 없음")).toBeInTheDocument();
    expect(screen.getByLabelText(/Power Domain/)).toBeInTheDocument(); // the rest as before
    const name = screen.getByLabelText("Dashboard 이름");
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
    renderAt(<PreviewPane state={blk} querySqlById={SQL} subcatTypes={SUBCATS} />);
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
    renderAt(<PreviewPane state={STATE} querySqlById={SQL} subcatTypes={SUBCATS} />);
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
    renderAt(<PreviewPane state={GROUPED} querySqlById={SQL} subcatTypes={SUBCATS} />);
    expect(zoneNames()).toEqual(["Common", "Regression", "Environment"]);
    expect(screen.queryByText("한 번 입력")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /위로|아래로|삭제|Input 추가/ }),
    ).not.toBeInTheDocument();
  });

  it("draws the static preview as the PM's form sheet, zones or not (P9zm)", () => {
    const { unmount } = renderAt(
      <PreviewPane state={GROUPED} querySqlById={SQL} subcatTypes={SUBCATS} />,
    );
    const sheet = () => document.querySelector(".reg-form-sheet") as HTMLElement;
    expect(sheet()).toContainElement(screen.getByRole("group", { name: "Regression" }));
    expect(
      screen.getByRole("group", { name: "Environment" }).querySelector(".reg-form-fields"),
    ).not.toBeNull();
    unmount();
    renderAt(<PreviewPane state={STATE} querySqlById={SQL} subcatTypes={SUBCATS} />);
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
    renderAt(<PreviewPane state={state} querySqlById={SQL} subcatTypes={SUBCATS} />);
    expect(zoneNames()).toEqual(["Common", "Block별"]);
    expect(screen.queryByText("Item 예시")).not.toBeInTheDocument();
  });

  it("hides empty Input Groups", () => {
    renderAt(
      <PreviewPane state={addGroup(GROUPED, "Empty")} querySqlById={SQL} subcatTypes={SUBCATS} />,
    );
    expect(zoneNames()).toEqual(["Common", "Regression", "Environment"]);
  });

  it("has no move buttons for a published version", () => {
    renderAt(<PreviewPane state={GROUPED} querySqlById={SQL} subcatTypes={SUBCATS} />);
    expect(zoneNames()).toEqual(["Common", "Regression", "Environment"]);
    expect(screen.queryByRole("button", { name: /위로|아래로/ })).not.toBeInTheDocument();
  });
});
