import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import type { SyncQuery, SystemInfo } from "../../api/types";
import { server } from "../../mocks/server";
import { API, newQueryClient } from "../../test/render";
import { SyncTab } from "./SyncTab";

const SYS: SystemInfo = {
  id: 1,
  systemCode: "BUSCFG",
  systemName: "Bus Config",
  systemGroup: "Infra",
  description: null,
  scope: "P",
  use: true,
  owners: [],
  latestVersionId: 10,
  latestVersionNo: 2,
  draftVersionId: 11,
  healthCheck: false,
  registrations: { ongoing: 2, total: 3 },
  sync: { use: true, stopped: false, unresolvedFailures: 2 },
  updatedBy: "adm01",
  updatedAt: "2026-09-29T00:00:00",
};
const DATA: SyncQuery = {
  use: true,
  statements: [
    {
      seq: 1,
      sqlText: "INSERT INTO SYNC_ITEM VALUES (:project_code, :item_name)",
      sectionKey: "blk",
      sectionName: "Block",
    },
  ],
  problems: [],
  stop: null,
  updatedBy: "adm01",
  updatedAt: "2026-11-05T10:30:00",
};
const STOP = {
  stoppedAt: "2026-11-05T10:45:00",
  runId: 900,
  registrationId: 31,
  projectDisplayName: "A칩",
  revisionName: null,
  failSeq: 1,
  failItemName: "CPU",
  error: "ORA-00942: table or view does not exist",
};

function show(
  data: SyncQuery = DATA,
  system: SystemInfo = SYS,
  path = "/",
  resumes: number[] = [],
) {
  server.use(
    http.get(`${API}/admin/systems/1/sync-query`, () => HttpResponse.json(data)),
    http.post(`${API}/admin/systems/1/sync-resume`, () => {
      resumes.push(1);
      return HttpResponse.json({ systemId: 1 });
    }),
  );
  const router = createMemoryRouter([{ path: "/", element: <SyncTab system={system} /> }], {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={newQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { resumes };
}

describe("SyncTab (S8 Sync)", () => {
  beforeEach(() => {
    server.use(
      // Item Sections come from the latest published version, not the Draft
      http.get(`${API}/admin/versions/10`, () =>
        HttpResponse.json({
          versionId: 10,
          sections: [
            { sectionKey: "common", name: "Common", subcatType: null, minItems: 0, inputs: [] },
            {
              sectionKey: "blk",
              name: "Block",
              subcatType: "BLOCK",
              minItems: 1,
              inputs: [{ inputKey: "owner" }],
            },
          ],
        }),
      ),
      http.get(`${API}/admin/systems/1/sync-query/binds`, () =>
        HttpResponse.json({ registrationId: null, binds: [], items: {} }),
      ),
      http.get(`${API}/projects`, () => HttpResponse.json([])),
      http.get(`${API}/admin/systems/1/sync-states`, ({ request }) =>
        HttpResponse.json({
          counts: { all: 3, fail: 2 },
          entries: [],
          nextCursor: null,
          failOnly: new URL(request.url).searchParams.get("result"),
        }),
      ),
      http.get(`${API}/admin/systems/1/sync-query/history`, () =>
        HttpResponse.json({
          entries: [
            {
              histId: 6,
              use: true,
              statements: DATA.statements.map(({ seq, sqlText, sectionKey }) => ({
                seq,
                sqlText,
                sectionKey,
              })),
              changedBy: "adm01",
              changedAt: "2026-11-05T10:30:00",
            },
            {
              histId: 5,
              use: false,
              statements: [],
              changedBy: "adm02",
              changedAt: "2026-11-04T09:00:00",
            },
          ],
          nextCursor: null,
        }),
      ),
    );
  });

  it("heads the tab with its state and links to the results and history", async () => {
    show();
    expect(await screen.findByText("Sync Query")).toBeInTheDocument();
    expect(screen.getByText("사용 중")).toBeInTheDocument();
    expect(
      screen.getByText("등록 완료와 값 변경을 System 운영 테이블에 반영합니다."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /실행 결과\s?· 실패 2건/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "변경 이력" })).toBeInTheDocument();
    // the unit choice names the published Item Section
    expect(await screen.findByText("INSERT · Item마다: Block")).toBeInTheDocument();
  });

  it("opens the results on the failures when asked by the URL", async () => {
    show(DATA, SYS, "/?tab=sync&result=fail");
    expect(
      await screen.findByRole("tab", { name: "실패만 2", selected: true }),
    ).toBeInTheDocument();
  });

  it("explains a stop and resumes after asking", async () => {
    const { resumes } = show(
      { ...DATA, stop: STOP },
      { ...SYS, sync: { ...SYS.sync, stopped: true } },
    );
    expect(await screen.findByText("Sync 멈춤")).toBeInTheDocument();
    const banner = screen.getByText(/Sync가 멈춰 있습니다/).closest(".ant-alert")! as HTMLElement;
    expect(within(banner).getByText(/A칩/)).toBeInTheDocument();
    expect(within(banner).getByText(/문장 1 · CPU/)).toBeInTheDocument();
    expect(within(banner).getByText("ORA-00942: table or view does not exist")).toBeInTheDocument();
    await userEvent.click(within(banner).getByRole("button", { name: "재개" }));
    expect((await screen.findAllByText("Sync를 재개할까요?"))[0]).toBeInTheDocument();
    await waitFor(
      async () => {
        await userEvent.click(screen.getAllByRole("button", { name: "재개" }).at(-1)!);
      },
      { timeout: 5000 },
    );
    await waitFor(() => expect(resumes).toEqual([1]));
  });

  it("lists saved versions of the settings and shows their statements", async () => {
    show();
    await userEvent.click(await screen.findByText("변경 이력 2건 · 저장 시점의 문장과 사용 여부"));
    const current = (await screen.findByText("현재 설정")).closest("tr")!;
    expect(current).toHaveTextContent("adm01");
    expect(current).toHaveTextContent("사용");
    expect(current).toHaveTextContent("1개");
    await userEvent.click(within(current).getByRole("button", { name: "문장 보기" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("INSERT INTO SYNC_ITEM VALUES (:project_code, :item_name)"),
    ).toBeInTheDocument();
  });
});
