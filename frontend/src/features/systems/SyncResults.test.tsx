import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { SyncRunEntry, SyncStateEntry, SyncStates } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { SyncResults } from "./SyncResults";

const entry = (over: Partial<SyncStateEntry>): SyncStateEntry => ({
  registrationId: 31,
  registrationDeleted: false,
  projectDisplayName: "A칩",
  revisionName: "EVT1",
  state: "DONE",
  event: null,
  tryCount: 1,
  nextRunAt: null,
  lastRun: {
    runId: 900,
    status: "OK",
    skipReason: null,
    rowCount: 3,
    error: null,
    failSeq: null,
    failItemName: null,
    defHistId: 5,
    finishedAt: "2026-11-05T10:31:00",
  },
  ...over,
});

const FAILED = entry({
  registrationId: 32,
  projectDisplayName: "B칩",
  state: "FAILED",
  event: "CHANGED",
  tryCount: 3,
  lastRun: {
    runId: 901,
    status: "FAIL",
    skipReason: null,
    rowCount: null,
    error: 'ORA-01400: cannot insert NULL into ("REG_SYNC_T"."SYNC_ITEM"."ITEM")',
    failSeq: 2,
    failItemName: "GPU",
    defHistId: 5,
    finishedAt: "2026-11-05T10:40:00",
  },
});
const STATES: SyncStates = {
  counts: { all: 4, fail: 1 },
  entries: [
    entry({}),
    FAILED,
    entry({
      registrationId: 33,
      registrationDeleted: true,
      projectDisplayName: "C칩",
      state: "SKIPPED",
      lastRun: {
        ...entry({}).lastRun!,
        status: "SKIPPED",
        skipReason: "REG_DELETED",
        rowCount: null,
      },
    }),
    entry({
      registrationId: 34,
      projectDisplayName: "D칩",
      state: "PENDING",
      event: "REGISTERED",
      tryCount: 1,
      nextRunAt: "2026-11-05T10:50:00",
    }),
  ],
  nextCursor: null,
};
const RUNS: SyncRunEntry[] = [
  {
    runId: 901,
    reqSeq: 4,
    event: "CHANGED",
    tryNo: 3,
    status: "FAIL",
    skipReason: null,
    rowCount: null,
    error: "ORA-01400: cannot insert NULL",
    failSeq: 2,
    failItemName: "GPU",
    defHistId: 5,
    startedAt: "2026-11-05T10:39:59",
    finishedAt: "2026-11-05T10:40:00",
  },
];

function show(
  props: Partial<Parameters<typeof SyncResults>[0]> = {},
  states: SyncStates = STATES,
  seen: URLSearchParams[] = [],
  retries: number[] = [],
) {
  server.use(
    http.get(`${API}/admin/systems/1/sync-states`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      seen.push(q);
      if (q.get("q"))
        return HttpResponse.json({ counts: { all: 0, fail: 0 }, entries: [], nextCursor: null });
      if (q.get("result") === "fail")
        return HttpResponse.json({
          ...states,
          entries: states.entries.filter((e) => e.state === "FAILED"),
        });
      return HttpResponse.json(states);
    }),
    http.get(`${API}/admin/registrations/32/sync-runs`, () =>
      HttpResponse.json({ entries: RUNS, nextCursor: null }),
    ),
    http.get(`${API}/admin/sync-def-hist/5`, () =>
      HttpResponse.json({
        histId: 5,
        use: true,
        statements: [
          { seq: 1, sqlText: "DELETE FROM SYNC_ITEM WHERE P = :project_code", sectionKey: null },
        ],
        changedBy: "adm01",
        changedAt: "2026-11-05T09:00:00",
      }),
    ),
    http.post(`${API}/admin/registrations/:id/sync-retry`, ({ params }) => {
      retries.push(Number(params.id));
      return HttpResponse.json({ registrationId: Number(params.id) }, { status: 202 });
    }),
  );
  renderAt(<SyncResults systemId={1} use stopped={false} failOnly={false} {...props} />);
  return { seen, retries };
}

const row = async (name: string) => (await screen.findByText(name)).closest("tr")!;
const confirm = async (name: string) =>
  waitFor(
    async () => {
      await userEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
    },
    { timeout: 5000 },
  );

describe("SyncResults (S8 Sync 실행 결과)", () => {
  it("lists each Registration's latest Sync state", async () => {
    show();
    expect(await screen.findByText("실행 결과 4건")).toBeInTheDocument();
    const done = await row("A칩");
    expect(within(done).getByText("반영됨")).toBeInTheDocument();
    expect(within(done).getByRole("link", { name: "A칩" })).toHaveAttribute(
      "href",
      "/registrations/31",
    );
    expect(within(done).getByText("EVT1")).toBeInTheDocument();
    const fail = await row("B칩");
    expect(within(fail).getByText("실패")).toBeInTheDocument();
    expect(within(fail).getByText("변경")).toBeInTheDocument();
    // a long error stays on one line, cut with an ellipsis (the full text is in the tooltip)
    const error = within(fail).getByText(/문장 2 · GPU/);
    expect(error).toHaveStyle({ whiteSpace: "nowrap", textOverflow: "ellipsis" });
    const gone = await row("C칩 (삭제됨)");
    expect(within(gone).queryByRole("link")).not.toBeInTheDocument();
    expect(within(gone).getByText("삭제된 Registration")).toBeInTheDocument();
    const wait = await row("D칩");
    expect(within(wait).getByText("재시도 대기")).toBeInTheDocument();
    expect(within(wait).getByText("등록 완료")).toBeInTheDocument();
    expect(screen.getByText("4건 표시 / 전체 4건")).toBeInTheDocument();
  });

  it("filters to failures and searches, and offers the full list when nothing matches", async () => {
    const { seen } = show();
    await userEvent.click(await screen.findByRole("tab", { name: "실패만 1" }));
    await waitFor(() => expect(screen.queryByText("A칩")).not.toBeInTheDocument());
    expect(seen.at(-1)!.get("result")).toBe("fail");
    await userEvent.type(screen.getByLabelText("Project 또는 Revision 검색"), "zz");
    expect(await screen.findByText("조건에 맞는 실행 결과가 없습니다.")).toBeInTheDocument();
    expect(seen.at(-1)!.get("q")).toBe("zz");
    await userEvent.click(screen.getByRole("button", { name: "전체 결과 보기" }));
    expect(await screen.findByText("A칩")).toBeInTheDocument();
  });

  it("says when nothing ran yet", async () => {
    show({}, { counts: { all: 0, fail: 0 }, entries: [], nextCursor: null });
    expect(await screen.findByText(/아직 실행 결과가 없습니다/)).toBeInTheDocument();
  });

  it("re-runs a failure after asking", async () => {
    const { retries } = show();
    const fail = await row("B칩");
    expect(
      within(await row("A칩")).queryByRole("button", { name: "재실행" }),
    ).not.toBeInTheDocument();
    await userEvent.click(within(fail).getByRole("button", { name: "재실행" }));
    expect((await screen.findAllByText(/시도 횟수는 0으로 돌아갑니다/))[0]).toBeInTheDocument();
    await confirm("재실행");
    await waitFor(() => expect(retries).toEqual([32]));
  });

  it("keeps re-running off while Sync is stopped or unused", async () => {
    show({ stopped: true });
    expect(within(await row("B칩")).getByRole("button", { name: "재실행" })).toBeDisabled();
  });

  it("shows a Registration's attempts and the statements each one used", async () => {
    show();
    await userEvent.click(within(await row("B칩")).getByRole("button", { name: "기록" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(
        "3회 실패해 자동 재시도가 멈췄습니다. 입력 값이나 쿼리를 고친 뒤 재실행하세요.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("ORA-01400: cannot insert NULL")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByText("이 시도에 사용한 문장 보기 · 정의 #5"));
    expect(
      await within(dialog).findByText("DELETE FROM SYNC_ITEM WHERE P = :project_code"),
    ).toBeInTheDocument();
  });
});
