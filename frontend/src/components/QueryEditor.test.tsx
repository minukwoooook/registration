import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { API, renderAt } from "../test/render";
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
          revisions: [{ id: 71, name: "EVT1", mto: null, milestones: [] }],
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

  it("cannot test an empty query", () => {
    renderAt(<Harness />);
    expect(screen.getByRole("button", { name: "테스트 실행" })).toBeDisabled();
  });

  it("tests a Health Check on a sample Registration and shows the verdict", async () => {
    let sent: unknown;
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
      <QueryEditor
        purpose="HEALTH"
        value="SELECT 'FAIL' STATUS, 'spec 없음' MESSAGE FROM DUAL"
        onChange={() => {}}
        samples={[
          { registrationId: 31, label: "A칩/EVT0" },
          { registrationId: 32, label: "A칩/EVT1" },
        ]}
      />,
    );
    expect(screen.queryByLabelText("샘플 Project")).not.toBeInTheDocument();
    expect(
      screen.getByText(/바인드 변수: :project_code, :revision, :in_<key>/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText("샘플 등록"));
    await userEvent.click(await screen.findByTitle("A칩/EVT1"));
    await userEvent.click(screen.getByRole("button", { name: "테스트 실행" }));
    expect(await screen.findByText("판정")).toBeInTheDocument();
    expect(screen.getByTestId("verdict")).toHaveTextContent("FAIL");
    expect(sent).toEqual({
      purpose: "HEALTH",
      sqlText: "SELECT 'FAIL' STATUS, 'spec 없음' MESSAGE FROM DUAL",
      sampleRegId: 32,
    });
  });
});
