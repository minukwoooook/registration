import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { ADMIN_ME, API, meHandler, renderAt } from "../test/render";
import { QueryEditor } from "./QueryEditor";

function Harness({ initial = "" }: { initial?: string }) {
  const [sql, setSql] = useState(initial);
  return <QueryEditor purpose="SUBCAT_LIST" value={sql} onChange={setSql} />;
}

describe("QueryEditor", () => {
  it("shows the result columns the purpose requires", () => {
    renderAt(<Harness />);
    expect(screen.getByText(/반환 컬럼: VALUE, LABEL\(선택\)/)).toBeInTheDocument();
  });

  it("sends what was typed to the test run and shows the rows", async () => {
    let sent: unknown;
    server.use(
      http.post(`${API}/admin/queries/test`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({
          columns: ["VALUE", "LABEL"],
          rows: [
            ["CPU", "CPU cluster"],
            ["NPU", null],
          ],
          truncated: false,
        });
      }),
    );
    renderAt(<Harness />);
    await userEvent.click(screen.getByLabelText("SQL"));
    await userEvent.paste("SELECT 1 VALUE FROM DUAL");
    await userEvent.click(screen.getByRole("button", { name: "테스트 실행" }));
    expect(await screen.findByText("CPU cluster")).toBeInTheDocument();
    expect(screen.getByText("NPU")).toBeInTheDocument();
    expect(screen.getByText("2행")).toBeInTheDocument();
    expect(sent).toEqual({ purpose: "SUBCAT_LIST", sqlText: "SELECT 1 VALUE FROM DUAL" });
  });

  it("binds a sample Project and Revision when chosen", async () => {
    let sent: unknown;
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([
          {
            id: 7,
            code: "PRJ7",
            name: "Seven",
            displayName: "칠번",
            productType: null,
            status: "ONGOING",
          },
        ]),
      ),
      http.get(`${API}/projects/7/hub`, () =>
        HttpResponse.json({
          project: {},
          revisions: [{ id: 71, name: "EVT1", milestones: [] }],
        }),
      ),
      http.post(`${API}/admin/queries/test`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ columns: ["VALUE"], rows: [], truncated: false });
      }),
    );
    renderAt(<Harness initial="SELECT :project_code VALUE FROM DUAL" />);
    await userEvent.type(screen.getByLabelText("샘플 Project"), "prj");
    await userEvent.click(await screen.findByTitle("PRJ7 · 칠번"));
    await userEvent.click(screen.getByLabelText("샘플 Revision"));
    await userEvent.click(await screen.findByTitle("EVT1"));
    await userEvent.click(screen.getByRole("button", { name: "테스트 실행" }));
    await waitFor(() =>
      expect(sent).toEqual({
        purpose: "SUBCAT_LIST",
        sqlText: "SELECT :project_code VALUE FROM DUAL",
        sampleProjectId: 7,
        sampleRevisionId: 71,
      }),
    );
  });

  it("says when the result was cut at 1000 rows", async () => {
    server.use(
      http.post(`${API}/admin/queries/test`, () =>
        HttpResponse.json({ columns: ["VALUE"], rows: [["a"]], truncated: true }),
      ),
    );
    renderAt(<Harness initial="SELECT 1 VALUE FROM DUAL" />);
    await userEvent.click(screen.getByRole("button", { name: "테스트 실행" }));
    expect(await screen.findByText(/1000행까지만/)).toBeInTheDocument();
  });

  it("shows why the query was rejected", async () => {
    server.use(
      http.post(`${API}/admin/queries/test`, () =>
        HttpResponse.json(
          {
            code: "QUERY_REJECTED",
            message: "쿼리 규약을 위반했습니다",
            fields: [
              { reason: "NOT_SELECT", detail: null },
              { reason: "BIND_NOT_ALLOWED", detail: "foo" },
            ],
          },
          { status: 422 },
        ),
      ),
    );
    renderAt(<Harness initial="DELETE FROM T WHERE A = :foo" />);
    await userEvent.click(screen.getByRole("button", { name: "테스트 실행" }));
    expect(await screen.findByText("SELECT 또는 WITH 문만 쓸 수 있습니다")).toBeInTheDocument();
    expect(screen.getByText("허용되지 않는 바인드 변수: :foo")).toBeInTheDocument();
  });

  it("can be read-only and still be tested", () => {
    renderAt(
      <QueryEditor
        purpose="OPTION"
        value="SELECT 1 VALUE, 1 LABEL FROM DUAL"
        onChange={() => {}}
        readOnly
      />,
    );
    expect(screen.getByLabelText("SQL")).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "테스트 실행" })).toBeEnabled();
  });

  it("indents with Tab and keeps the focus, while Shift+Tab leaves the box", async () => {
    renderAt(<Harness initial="SELECT 1" />);
    const sql = screen.getByLabelText("SQL");
    await userEvent.click(sql);
    await userEvent.keyboard("{Tab}");
    expect(sql).toHaveValue("SELECT 1  ");
    expect(sql).toHaveFocus();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(sql).toHaveValue("SELECT 1  ");
    expect(sql).not.toHaveFocus();
  });

  it("does not indent a read-only query", async () => {
    renderAt(<QueryEditor purpose="OPTION" value="SELECT 1" onChange={() => {}} readOnly />);
    await userEvent.click(screen.getByLabelText("SQL"));
    await userEvent.keyboard("{Tab}");
    expect(screen.getByLabelText("SQL")).toHaveValue("SELECT 1");
    expect(screen.getByLabelText("SQL")).not.toHaveFocus();
  });

  it("cannot test an empty query", () => {
    renderAt(<Harness />);
    expect(screen.getByRole("button", { name: "테스트 실행" })).toBeDisabled();
  });
});

describe("QueryEditor for an Input query (S8 입력 정의)", () => {
  type InputBinds = NonNullable<Parameters<typeof QueryEditor>[0]["inputBinds"]>;
  const ITEM_PR: InputBinds = {
    scope: "PR",
    itemSection: true,
    inputs: [{ inputKey: "spec", label: "Spec 경로" }],
  };
  const COMMON_P: InputBinds = { scope: "P", itemSection: false, inputs: [] };

  function mockSample() {
    server.use(
      meHandler(ADMIN_ME),
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 7, code: "PRJ7", displayName: "칠번" }]),
      ),
      http.get(`${API}/projects/7/hub`, () =>
        HttpResponse.json({ project: {}, revisions: [{ id: 71, name: "EVT1", milestones: [] }] }),
      ),
    );
  }

  function Editor({ initial, binds }: { initial: string; binds: InputBinds }) {
    const [sql, setSql] = useState(initial);
    return <QueryEditor purpose="OPTION" value={sql} onChange={setSql} inputBinds={binds} />;
  }

  it("lists only the binds this Input's query may use", async () => {
    mockSample();
    renderAt(<Editor initial="SELECT 1 VALUE, 1 LABEL FROM DUAL" binds={ITEM_PR} />);
    expect(screen.getByText("쿼리에 사용 가능한 바인드 변수")).toBeInTheDocument();
    for (const b of [":project_code", ":revision", ":user_id", ":item_name", ":in_spec"]) {
      expect(screen.getByText(b)).toBeInTheDocument();
    }
    expect(screen.getByText("Spec 경로")).toBeInTheDocument();
    expect(screen.queryByText(/바인드 변수: :project_code/)).not.toBeInTheDocument();
    cleanup();
    renderAt(<Editor initial="SELECT 1 VALUE, 1 LABEL FROM DUAL" binds={COMMON_P} />);
    expect(screen.getByText(":user_id")).toBeInTheDocument();
    expect(screen.queryByText(":revision")).not.toBeInTheDocument();
    expect(screen.queryByText(":item_name")).not.toBeInTheDocument();
    expect(screen.getByText(/^샘플을 고르면 값이 채워집니다\. :in_\* 값은/)).toBeInTheDocument();
  });

  it("needs a sample only for the sample binds the query uses", async () => {
    mockSample();
    renderAt(<Editor initial="SELECT 1 VALUE, 1 LABEL FROM DUAL" binds={ITEM_PR} />);
    const run = screen.getByRole("button", { name: "테스트 실행" });
    expect(run).toBeEnabled();
    await userEvent.click(screen.getByLabelText("SQL"));
    await userEvent.paste(" WHERE :project_code IS NOT NULL");
    expect(run).toBeDisabled();
    expect(screen.getByText("샘플 Project를 고르세요")).toBeInTheDocument();
    await userEvent.paste(" AND :revision IS NOT NULL");
    expect(screen.getByText("샘플 Project와 Revision을 고르세요")).toBeInTheDocument();
  });

  it("clears the last result when the SQL or a test value changes (P9zk)", async () => {
    mockSample();
    server.use(
      http.post(`${API}/admin/queries/test`, () =>
        HttpResponse.json({ columns: ["VALUE", "LABEL"], rows: [["a", "에이"]], truncated: false }),
      ),
    );
    renderAt(<Editor initial="SELECT :item_name VALUE, 1 LABEL FROM DUAL" binds={ITEM_PR} />);
    const run = screen.getByRole("button", { name: "테스트 실행" });
    await userEvent.click(run);
    expect(await screen.findByText("에이")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(":item_name 값"), "B1");
    expect(screen.queryByText("에이")).not.toBeInTheDocument();
    await userEvent.click(run);
    expect(await screen.findByText("에이")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("SQL"), " ");
    expect(screen.queryByText("에이")).not.toBeInTheDocument();
  });

  it("does not show an answer that comes back after the SQL changed (P9zk)", async () => {
    mockSample();
    let answer: () => void = () => {};
    server.use(
      http.post(`${API}/admin/queries/test`, async () => {
        await new Promise<void>((r) => (answer = r));
        return HttpResponse.json({ columns: ["VALUE"], rows: [["old"]], truncated: false });
      }),
    );
    renderAt(<Editor initial="SELECT 1 VALUE, 1 LABEL FROM DUAL" binds={COMMON_P} />);
    await userEvent.click(screen.getByRole("button", { name: "테스트 실행" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /테스트 실행/ })).toHaveClass("ant-btn-loading"),
    );
    await userEvent.type(screen.getByLabelText("SQL"), " ");
    answer();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("old")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /테스트 실행/ })).not.toHaveClass("ant-btn-loading");
  });

  it("will not test a bind this Input may not use", () => {
    mockSample();
    renderAt(
      <Editor
        initial="SELECT 1 VALUE, 1 LABEL FROM DUAL WHERE :revision = :in_other"
        binds={COMMON_P}
      />,
    );
    expect(screen.getByRole("button", { name: "테스트 실행" })).toBeDisabled();
    expect(
      screen.getByText("이 Input에서 쓸 수 없는 바인드: :revision, :in_other"),
    ).toBeInTheDocument();
  });

  it("fills the sample, takes test values, previews the SQL and sends them", async () => {
    let sent: unknown;
    mockSample();
    server.use(
      http.post(`${API}/admin/queries/test`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ columns: ["VALUE", "LABEL"], rows: [], truncated: false });
      }),
    );
    const sql =
      "SELECT 1 VALUE, 1 LABEL FROM T WHERE p = :project_code AND r = :revision" +
      " AND i = :item_name AND s = :in_spec AND u = :user_id";
    renderAt(<Editor initial={sql} binds={ITEM_PR} />);
    await userEvent.type(screen.getByLabelText("샘플 Project"), "prj");
    await userEvent.click(await screen.findByTitle("PRJ7 · 칠번"));
    await userEvent.click(screen.getByLabelText("샘플 Revision"));
    await userEvent.click(await screen.findByTitle("EVT1"));
    expect(screen.getByLabelText(":in_spec 값")).toHaveValue("");
    await userEvent.type(screen.getByLabelText(":item_name 값"), "CPU");
    await userEvent.type(screen.getByLabelText(":in_spec 값"), "a'b");
    expect(await screen.findByTestId("sql-preview")).toHaveTextContent(
      "p = 'PRJ7' AND r = 'EVT1' AND i = 'CPU' AND s = 'a''b' AND u = 'adm01'",
    );
    await userEvent.click(screen.getByRole("button", { name: "테스트 실행" }));
    await waitFor(() =>
      expect(sent).toEqual({
        purpose: "OPTION",
        sqlText: sql,
        sampleProjectId: 7,
        sampleRevisionId: 71,
        binds: { item_name: "CPU", in_spec: "a'b" },
      }),
    );
  });

  it("points out the example placeholders still left", () => {
    mockSample();
    renderAt(
      <Editor
        initial="SELECT <CODE_COLUMN> AS VALUE, X AS LABEL FROM <YOUR_TABLE>"
        binds={COMMON_P}
      />,
    );
    expect(
      screen.getByText("예제에서 바꿀 곳: <CODE_COLUMN>, <YOUR_TABLE> ([버전 발행] 전에 바꾸세요)"),
    ).toBeInTheDocument();
  });
});

describe("QueryEditor for a Health Check (S8 상태 체크)", () => {
  const HEALTH_SQL =
    "SELECT 'OK' STATUS, 'x' MESSAGE FROM T WHERE p = :project_code AND s = :in_spec";
  type Bind = { name: string; label: string; value: string | null; editable: boolean };
  const pr = (code: string | null, rev: string | null, spec: string | null): Bind[] => [
    { name: "project_code", label: "Project 코드", value: code, editable: false },
    { name: "revision", label: "Revision", value: rev, editable: false },
    { name: "in_spec", label: "Spec 경로", value: spec, editable: true },
  ];

  function mockSample(binds: (url: URL) => { registrationId: number | null; binds: Bind[] }) {
    server.use(
      http.get(`${API}/admin/systems/1/health-query/binds`, ({ request }) =>
        HttpResponse.json(binds(new URL(request.url))),
      ),
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 7, code: "PRJ7", displayName: "칠번" }]),
      ),
      http.get(`${API}/projects/7/hub`, () =>
        HttpResponse.json({ project: {}, revisions: [{ id: 71, name: "EVT1", milestones: [] }] }),
      ),
    );
  }

  async function pickProject() {
    await userEvent.type(screen.getByLabelText("샘플 Project"), "prj");
    await userEvent.click(await screen.findByTitle("PRJ7 · 칠번"));
  }

  it("lists the binds it may use and cannot be tested before a sample is chosen", async () => {
    mockSample(() => ({ registrationId: null, binds: pr(null, null, null) }));
    renderAt(
      <QueryEditor purpose="HEALTH" value={HEALTH_SQL} onChange={() => {}} healthSystemId={1} />,
    );
    expect(await screen.findByText(":in_spec")).toBeInTheDocument();
    expect(screen.getByText("Spec 경로")).toBeInTheDocument();
    expect(screen.getByText(":project_code")).toBeInTheDocument();
    expect(screen.getByText(":revision")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "테스트 실행" })).toBeDisabled();
    expect(screen.getByText("샘플 Project와 Revision을 고르세요")).toBeInTheDocument();
    expect(screen.queryByText(/실행될 쿼리/)).not.toBeInTheDocument();
    expect(screen.getByText("쿼리에 사용 가능한 바인드 변수")).toBeInTheDocument();
  });

  it("marks the binds the query does not use, and follows edits to the query", async () => {
    mockSample(() => ({ registrationId: null, binds: pr(null, null, null) }));
    function Editor() {
      const [sql, setSql] = useState(
        "SELECT 'OK' STATUS, 'x' MESSAGE FROM T WHERE p = :project_code",
      );
      return <QueryEditor purpose="HEALTH" value={sql} onChange={setSql} healthSystemId={1} />;
    }
    renderAt(<Editor />);
    expect(await screen.findByText(":in_spec")).toBeInTheDocument();
    expect(screen.queryByLabelText(":in_spec 값")).not.toBeInTheDocument();
    expect(screen.getAllByText("쿼리에서 안 씀")).toHaveLength(2); // :revision, :in_spec
    await userEvent.click(screen.getByLabelText("SQL"));
    await userEvent.paste(" AND s = :IN_SPEC");
    expect(screen.getByLabelText(":in_spec 값")).toBeInTheDocument();
    expect(screen.getAllByText("쿼리에서 안 씀")).toHaveLength(1);
  });

  it("fills the sample, takes test values for :in_*, previews the SQL and sends them", async () => {
    let sent: unknown;
    mockSample((url) =>
      url.searchParams.get("revisionId")
        ? { registrationId: null, binds: pr("PRJ7", "EVT1", null) }
        : {
            registrationId: null,
            binds: pr(url.searchParams.get("projectId") && "PRJ7", null, null),
          },
    );
    server.use(
      http.post(`${API}/admin/queries/test`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({
          columns: ["STATUS", "MESSAGE"],
          rows: [["FAIL", "spec 없음"]],
          truncated: false,
          health: { status: "FAIL", message: "spec 없음" },
        });
      }),
    );
    renderAt(
      <QueryEditor purpose="HEALTH" value={HEALTH_SQL} onChange={() => {}} healthSystemId={1} />,
    );
    await pickProject();
    expect(screen.getByRole("button", { name: "테스트 실행" })).toBeDisabled();
    await userEvent.click(screen.getByLabelText("샘플 Revision"));
    await userEvent.click(await screen.findByTitle("EVT1"));
    expect(await screen.findByText(/이 Project에 등록 없음/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(":in_spec 값"), "a'b");
    expect(screen.getByTestId("sql-preview")).toHaveTextContent("WHERE p = 'PRJ7' AND s = 'a''b'");
    await userEvent.click(screen.getByRole("button", { name: "테스트 실행" }));
    expect(await screen.findByText("판정")).toBeInTheDocument();
    expect(screen.getByTestId("verdict")).toHaveTextContent("FAIL");
    expect(sent).toEqual({
      purpose: "HEALTH",
      sqlText: HEALTH_SQL,
      systemId: 1,
      sampleProjectId: 7,
      sampleRevisionId: 71,
      binds: { in_spec: "a'b" },
    });
  });

  it("starts from this System's saved values; a P System needs no Revision", async () => {
    let sent: unknown;
    const binds = (code: string | null, spec: string | null): Bind[] => [
      { name: "project_code", label: "Project 코드", value: code, editable: false },
      { name: "in_spec", label: "Spec 경로", value: spec, editable: true },
    ];
    mockSample((url) =>
      url.searchParams.get("projectId")
        ? { registrationId: 5, binds: binds("PRJ7", "saved") }
        : { registrationId: null, binds: binds(null, null) },
    );
    server.use(
      http.post(`${API}/admin/queries/test`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ columns: [], rows: [], truncated: false });
      }),
    );
    renderAt(
      <QueryEditor purpose="HEALTH" value={HEALTH_SQL} onChange={() => {}} healthSystemId={1} />,
    );
    expect(await screen.findByText("샘플 Project를 고르세요")).toBeInTheDocument();
    expect(screen.queryByLabelText("샘플 Revision")).not.toBeInTheDocument();
    await pickProject();
    expect(await screen.findByLabelText(":in_spec 값")).toHaveValue("saved");
    expect(screen.queryByText(/이 Project에 등록 없음/)).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(":in_spec 값"));
    expect(screen.getByTestId("sql-preview")).toHaveTextContent("AND s = NULL");
    await userEvent.click(screen.getByRole("button", { name: "테스트 실행" }));
    await waitFor(() =>
      expect(sent).toEqual({
        purpose: "HEALTH",
        sqlText: HEALTH_SQL,
        systemId: 1,
        sampleProjectId: 7,
        binds: { in_spec: null },
      }),
    );
  });
});
