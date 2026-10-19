import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { HealthQuery } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { HealthTab } from "./HealthTab";

const SQL = "SELECT 'OK' STATUS, 'fine' MESSAGE FROM DUAL";

const DATA: HealthQuery = {
  sqlText: SQL,
  use: true,
  recent: { ok: 8, warn: 0, fail: 1, lastCheckedAt: "2026-10-05T14:00:00" },
  items: [
    {
      registrationId: 31,
      label: "A칩/EVT1",
      status: "FAIL",
      message: "spec 파일 0개",
      streak: 3,
      checkedAt: "2026-10-05T14:00:00",
    },
    {
      registrationId: 32,
      label: "A칩/EVT0",
      status: "OK",
      message: "spec 3개",
      streak: 0,
      checkedAt: "2026-10-05T14:00:00",
    },
  ],
};

const EMPTY: HealthQuery = {
  sqlText: null,
  use: false,
  recent: { ok: 0, warn: 0, fail: 0, lastCheckedAt: null },
  items: [],
};

function show(data: HealthQuery = DATA, puts: unknown[] = [], scope: "P" | "PR" = "PR") {
  server.use(
    http.get(`${API}/admin/systems/1/health-query`, () => HttpResponse.json(data)),
    http.put(`${API}/admin/systems/1/health-query`, async ({ request }) => {
      const body = (await request.json()) as { sqlText: string | null; use: boolean };
      puts.push(body);
      if (body.sqlText?.includes(":user_id")) {
        return HttpResponse.json(
          {
            code: "QUERY_REJECTED",
            message: "쿼리 규약을 위반했습니다",
            fields: [{ reason: "BIND_NOT_ALLOWED", detail: "user_id" }],
          },
          { status: 422 },
        );
      }
      return HttpResponse.json({ ...data, ...body });
    }),
  );
  renderAt(<HealthTab systemId={1} scope={scope} />);
}

describe("HealthTab (S8 상태 체크)", () => {
  it("keeps the title on one line; a narrow header row wraps instead (style.md → 반응형)", async () => {
    show();
    const title = (await screen.findByText("상태 체크 쿼리")).closest(".reg-nowrap");
    expect(title?.parentElement).toHaveClass("reg-card-head");
  });

  it("shows the query, whether it is used, and the latest results worst first", async () => {
    show();
    expect(await screen.findByLabelText("SQL")).toHaveValue(SQL);
    expect(screen.getByRole("radio", { name: "사용" })).toBeChecked();
    expect(
      screen.getByText(/반환 컬럼: STATUS\('OK'\/'WARN'\/'FAIL'\), MESSAGE/),
    ).toBeInTheDocument();
    const items = screen.getAllByTestId("recent-item");
    expect(items[0]).toHaveTextContent("A칩/EVT1");
    expect(items[0]).toHaveTextContent("spec 파일 0개 · 3회 연속");
    expect(items[1]).toHaveTextContent("A칩/EVT0");
    expect(screen.getByRole("link", { name: "시스템 현황에서 보기 →" })).toHaveAttribute(
      "href",
      "/health?team=all&systemIds=1",
    );
    expect(screen.getByText("FAIL 연속 2회 시 담당자에게 메일")).toBeInTheDocument();
  });

  it("shows the binds of this System's check query", async () => {
    server.use(
      http.get(`${API}/admin/systems/1/health-query/binds`, () =>
        HttpResponse.json({
          registrationId: null,
          binds: [
            { name: "project_code", label: "Project 코드", value: null, editable: false },
            { name: "in_spec", label: "Spec 경로", value: null, editable: true },
          ],
        }),
      ),
    );
    show();
    expect(await screen.findByText(":in_spec")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "테스트 실행" })).toBeDisabled();
  });

  it("saves the edited query and the use flag", async () => {
    const puts: unknown[] = [];
    show(DATA, puts);
    const sql = await screen.findByLabelText("SQL");
    await userEvent.clear(sql);
    await userEvent.click(sql);
    await userEvent.paste("SELECT 'WARN' STATUS, 'x' MESSAGE FROM DUAL");
    await userEvent.click(screen.getByText("사용 안 함"));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(puts).toEqual([
        { sqlText: "SELECT 'WARN' STATUS, 'x' MESSAGE FROM DUAL", use: false },
      ]),
    );
  });

  it("an empty editor removes the query", async () => {
    const puts: unknown[] = [];
    show({ ...DATA, use: false }, puts);
    await userEvent.clear(await screen.findByLabelText("SQL"));
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(puts).toEqual([{ sqlText: null, use: false }]));
  });

  it("shows why saving was rejected", async () => {
    show();
    const sql = await screen.findByLabelText("SQL");
    await userEvent.clear(sql);
    await userEvent.click(sql);
    await userEvent.paste("SELECT 'OK' STATUS, :user_id MESSAGE FROM DUAL");
    await userEvent.click(screen.getByRole("button", { name: "저장" }));
    expect(await screen.findByText("허용되지 않는 바인드 변수: :user_id")).toBeInTheDocument();
  });

  it("says when nothing was checked yet", async () => {
    show(EMPTY);
    expect(await screen.findByText("아직 체크 결과가 없습니다")).toBeInTheDocument();
  });

  it("turning it on with no query writes the example, which cannot be saved as is", async () => {
    show(EMPTY);
    const sql = await screen.findByLabelText("SQL");
    await userEvent.click(screen.getByText("사용", { exact: true }));
    expect(sql).toHaveValue(
      "SELECT <STATUS_COLUMN> AS STATUS, <MESSAGE_COLUMN> AS MESSAGE\nFROM <YOUR_STATUS_TABLE>\nWHERE PROJECT = :project_code AND REVISION = :revision",
    );
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
    expect(
      screen.getByText("예제에서 바꿀 곳: <STATUS_COLUMN>, <MESSAGE_COLUMN>, <YOUR_STATUS_TABLE>"),
    ).toBeInTheDocument();
    // Untouched, turning it off again takes the example back out.
    await userEvent.click(screen.getByText("사용 안 함"));
    expect(sql).toHaveValue("");
    expect(screen.getByRole("button", { name: "저장" })).toBeEnabled();
  });

  it("the example of a P System has no :revision, and an edited one stays", async () => {
    show(EMPTY, [], "P");
    const sql = await screen.findByLabelText("SQL");
    await userEvent.click(screen.getByText("사용", { exact: true }));
    const p =
      "SELECT <STATUS_COLUMN> AS STATUS, <MESSAGE_COLUMN> AS MESSAGE\nFROM <YOUR_STATUS_TABLE>\nWHERE PROJECT = :project_code";
    expect(sql).toHaveValue(p);
    await userEvent.type(sql, " AND 1 = 1");
    await userEvent.click(screen.getByText("사용 안 함"));
    expect(sql).toHaveValue(`${p} AND 1 = 1`);
  });

  it("names only the placeholders still left in the example", async () => {
    show(EMPTY, [], "P");
    const sql = await screen.findByLabelText("SQL");
    await userEvent.click(screen.getByText("사용", { exact: true }));
    await userEvent.clear(sql);
    await userEvent.click(sql);
    await userEvent.paste("SELECT RESULT AS STATUS, <message_column> AS MESSAGE FROM RUN_LOG");
    expect(screen.getByText("예제에서 바꿀 곳: <MESSAGE_COLUMN>")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
    await userEvent.clear(sql);
    await userEvent.paste("SELECT RESULT AS STATUS, LOG_MSG AS MESSAGE FROM RUN_LOG");
    expect(screen.queryByText(/예제에서 바꿀 곳/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "저장" })).toBeEnabled();
  });

  it("turning it on keeps a query already written", async () => {
    show({ ...DATA, use: false });
    await userEvent.click(await screen.findByText("사용", { exact: true }));
    expect(screen.getByLabelText("SQL")).toHaveValue(SQL);
  });

  it("cannot pick a sample or test while 사용 안 함 is chosen", async () => {
    show({ ...DATA, use: false });
    expect(await screen.findByText("사용으로 바꾸면 테스트할 수 있습니다")).toBeInTheDocument();
    expect(screen.getByLabelText("샘플 Project")).toBeDisabled();
    expect(screen.getByRole("button", { name: "테스트 실행" })).toBeDisabled();
    await userEvent.click(screen.getByText("사용", { exact: true }));
    expect(screen.getByLabelText("샘플 Project")).toBeEnabled();
    expect(screen.queryByText("사용으로 바꾸면 테스트할 수 있습니다")).not.toBeInTheDocument();
  });
});
