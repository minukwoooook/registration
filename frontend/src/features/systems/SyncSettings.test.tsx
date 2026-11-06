import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncQuery } from "../../api/types";
import { server } from "../../mocks/server";
import { API, newQueryClient } from "../../test/render";
import { SyncSettings } from "./SyncSettings";
import type { ItemSection } from "./syncModel";

const DEL = "DELETE FROM SYNC_ITEM WHERE PROJECT = :project_code";
const INS = "INSERT INTO SYNC_ITEM (PROJECT, ITEM) VALUES (:project_code, :item_name)";

const DATA: SyncQuery = {
  use: true,
  statements: [
    { seq: 1, sqlText: DEL, sectionKey: null, sectionName: null },
    { seq: 2, sqlText: INS, sectionKey: "blk", sectionName: "Block" },
  ],
  problems: [],
  stop: null,
  updatedBy: "adm01",
  updatedAt: "2026-11-05T10:30:00",
};
const EMPTY: SyncQuery = { ...DATA, use: false, statements: [], updatedAt: null, updatedBy: null };
const SECTIONS: ItemSection[] = [{ sectionKey: "blk", name: "Block", inputKeys: ["owner"] }];

type Put = { use: boolean; statements: { sqlText: string; sectionKey: string | null }[] };

function show(data: SyncQuery = DATA, puts: Put[] = [], sections = SECTIONS) {
  const onSaved = vi.fn();
  server.use(
    http.put(`${API}/admin/systems/1/sync-query`, async ({ request }) => {
      const body = (await request.json()) as Put;
      puts.push(body);
      if (body.statements.some((s) => s.sqlText.startsWith("SELECT")))
        return HttpResponse.json(
          {
            code: "QUERY_REJECTED",
            message: "쿼리 규약을 위반했습니다",
            fields: [{ seq: 2, reason: "NOT_DML", detail: null }],
          },
          { status: 422 },
        );
      return HttpResponse.json({
        ...data,
        use: body.use,
        statements: body.statements.map((s, i) => ({ ...s, seq: i + 1, sectionName: null })),
        updatedAt: "2026-11-05T11:00:00",
      });
    }),
  );
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <SyncSettings systemId={1} scope="P" data={data} sections={sections} onSaved={onSaved} />
        ),
      },
    ],
    { initialEntries: ["/"] },
  );
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { onSaved };
}

const card = (n: number) => screen.getByTestId(`sync-stmt-${n}`);
const confirm = async (name: string) =>
  waitFor(
    async () => {
      await userEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
    },
    { timeout: 5000 },
  );

describe("SyncSettings (S8 Sync 설정)", () => {
  beforeEach(() => {
    server.use(
      http.get(`${API}/admin/systems/1/sync-query/binds`, () =>
        HttpResponse.json({ registrationId: null, binds: [], items: {} }),
      ),
      http.get(`${API}/projects`, () => HttpResponse.json([])),
    );
  });

  it("folds each statement to its kind and unit, and opens the one picked", async () => {
    show();
    expect(screen.getByText("실행할 문장 2개")).toBeInTheDocument();
    expect(card(1)).toHaveTextContent("DELETE · Registration당 1번");
    expect(card(2)).toHaveTextContent("INSERT · Item마다: Block");
    // the first is picked at the start
    expect(within(card(1)).getByLabelText("문장 1 SQL")).toHaveValue(DEL);
    expect(within(card(2)).queryByLabelText("문장 2 SQL")).not.toBeInTheDocument();
    await userEvent.click(within(card(2)).getByText("문장 2"));
    expect(within(card(2)).getByLabelText("문장 2 SQL")).toHaveValue(INS);
    expect(within(card(1)).queryByLabelText("문장 1 SQL")).not.toBeInTheDocument();
    expect(within(card(2)).getByText("선택한 Section의 Item마다 실행")).toBeInTheDocument();
  });

  it("indents a statement with Tab", async () => {
    show();
    const sql = screen.getByLabelText("문장 1 SQL");
    await userEvent.click(sql);
    await userEvent.keyboard("{Tab}");
    expect(sql).toHaveValue(`${DEL}  `);
    expect(sql).toHaveFocus();
  });

  it("says saved, and enables saving only after a change", async () => {
    show();
    expect(screen.getByText("저장됨 · 11-05 10:30")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Sync 설정 저장" });
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText("문장 1 SQL"), " AND 1 = 1");
    expect(screen.getByText("저장 안 됨")).toBeInTheDocument();
    expect(save).toBeEnabled();
  });

  it("moves, removes, adds and sets the unit of statements, then saves the list in order", async () => {
    const puts: Put[] = [];
    const { onSaved } = show(DATA, puts);
    await userEvent.click(within(card(2)).getByRole("button", { name: "문장 2 위로" }));
    expect(card(1)).toHaveTextContent("INSERT · Item마다: Block");
    await userEvent.click(within(card(2)).getByRole("button", { name: "문장 2 삭제" }));
    await confirm("삭제");
    await waitFor(() => expect(screen.getByText("실행할 문장 1개")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "+ 문장 추가" }));
    // the new statement is picked
    const sql = within(card(2)).getByLabelText("문장 2 SQL");
    await userEvent.click(sql);
    await userEvent.paste("UPDATE SYNC_REG SET A = 1 WHERE P = :project_code");
    await userEvent.click(within(card(1)).getByText("문장 1"));
    await userEvent.click(within(card(1)).getByLabelText("실행 단위"));
    await userEvent.click(screen.getByTitle("Registration당 1번"));
    expect(card(1)).toHaveTextContent("INSERT · Registration당 1번");
    await userEvent.click(screen.getByRole("button", { name: "Sync 설정 저장" }));
    await waitFor(() =>
      expect(puts).toEqual([
        {
          use: true,
          statements: [
            { sqlText: INS, sectionKey: null },
            { sqlText: "UPDATE SYNC_REG SET A = 1 WHERE P = :project_code", sectionKey: null },
          ],
        },
      ]),
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it("tests next to the statements: the bind table follows the picked one, off while unused", async () => {
    show();
    expect(screen.getByText("사용 가능한 바인드 · 문장 1")).toBeInTheDocument();
    await userEvent.click(within(card(2)).getByText("문장 2"));
    expect(screen.getByText("사용 가능한 바인드 · 문장 2")).toBeInTheDocument();
    await userEvent.click(screen.getByText("사용 안 함"));
    expect(screen.getByText("사용으로 바꾸면 테스트할 수 있습니다")).toBeInTheDocument();
  });

  it("has no unit choice when the System has no Item Section", () => {
    show(DATA, [], []);
    expect(screen.queryByLabelText("실행 단위")).not.toBeInTheDocument();
    expect(screen.getByText("이 건에 한 번 실행")).toBeInTheDocument();
  });

  it("shows a refused reason under its statement", async () => {
    show();
    await userEvent.click(within(card(2)).getByText("문장 2"));
    const sql = within(card(2)).getByLabelText("문장 2 SQL");
    await userEvent.clear(sql);
    await userEvent.click(sql);
    await userEvent.paste("SELECT 1 FROM DUAL");
    await userEvent.click(screen.getByRole("button", { name: "Sync 설정 저장" }));
    expect(
      await within(card(2)).findByText(
        "INSERT INTO · UPDATE · MERGE INTO · DELETE FROM 중 하나여야 합니다",
      ),
    ).toBeInTheDocument();
  });

  it("asks before saving with Sync turned off", async () => {
    const puts: Put[] = [];
    show(DATA, puts);
    await userEvent.click(screen.getByText("사용 안 함"));
    await userEvent.click(screen.getByRole("button", { name: "Sync 설정 저장" }));
    expect((await screen.findAllByText("Sync 사용을 중지할까요?"))[0]).toBeInTheDocument();
    await confirm("사용 중지");
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].use).toBe(false);
  });

  it("undoes the changes back to the last save after asking", async () => {
    show();
    await userEvent.type(screen.getByLabelText("문장 1 SQL"), " X");
    await userEvent.click(screen.getByRole("button", { name: "변경 취소" }));
    await confirm("되돌리기");
    await waitFor(() => expect(screen.getByLabelText("문장 1 SQL")).toHaveValue(DEL));
    expect(screen.getByRole("button", { name: "Sync 설정 저장" })).toBeDisabled();
  });

  it("starts from the full replace example after asking", async () => {
    show(EMPTY);
    expect(screen.getByText(/아직 Sync Query가 없습니다/)).toBeInTheDocument();
    await userEvent.click(screen.getByText("Item 삭제·이름 변경까지 반영하는 전체 교체 예시"));
    await userEvent.click(screen.getByRole("button", { name: "이 예시로 작성" }));
    await confirm("예시로 바꾸기");
    await waitFor(() => expect(screen.getByText("실행할 문장 2개")).toBeInTheDocument());
    expect(card(1)).toHaveTextContent("DELETE · Registration당 1번");
    expect(card(2)).toHaveTextContent("INSERT · Item마다: Block");
  });

  it("names what the statements refer to that the latest version lacks, and opens it", async () => {
    show({ ...DATA, problems: [{ seq: 2, inputKey: "jira_key", sectionKey: null }] });
    expect(
      screen.getByText(/Sync Query가 참조하는 항목이 최신 버전에 없습니다: 문장 2 :in_jira_key/),
    ).toBeInTheDocument();
    expect(within(card(2)).getByText("최신 버전에 없음: :in_jira_key")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "문장 확인" }));
    expect(within(card(2)).getByLabelText("문장 2 SQL")).toBeInTheDocument();
  });
});
