import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncBinds } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import type { ItemSection, Statement } from "./syncModel";
import { SyncTestPanel } from "./SyncTestPanel";

const SECTIONS: ItemSection[] = [{ sectionKey: "blk", name: "Block", inputKeys: ["owner"] }];
const STMTS: Statement[] = [
  { sqlText: "DELETE FROM T WHERE P = :project_code AND J = :in_jira", sectionKey: null },
  { sqlText: "INSERT INTO T VALUES (:project_code, :item_name, :in_owner)", sectionKey: "blk" },
];
const BINDS: SyncBinds = {
  registrationId: 31,
  binds: [
    {
      name: "project_code",
      label: "Project 코드",
      value: "A100",
      editable: false,
      sectionKey: null,
    },
    { name: "item_name", label: "Item 이름", value: null, editable: true, sectionKey: null },
    // common Inputs carry the common Section's key, as the API sends them
    { name: "in_jira", label: "Jira 키", value: "J-1", editable: true, sectionKey: "common" },
    { name: "in_owner", label: "담당", value: null, editable: true, sectionKey: "blk" },
  ],
  items: {
    blk: [
      { itemName: "CPU", values: { in_owner: "kim" } },
      { itemName: "GPU", values: { in_owner: "lee" } },
    ],
  },
};
const UNSAMPLED: SyncBinds = {
  registrationId: null,
  binds: BINDS.binds.map((b) => ({ ...b, value: null })),
  items: {},
};

type Body = {
  statements: Statement[];
  sampleProjectId: number;
  binds: Record<string, string | null>;
  itemBinds: Record<string, Record<string, Record<string, string | null>>>;
};

function show(
  props: Partial<Parameters<typeof SyncTestPanel>[0]> = {},
  answer: () => Response = () =>
    HttpResponse.json({
      ok: true,
      results: [
        { seq: 1, itemName: null, rowCount: 1 },
        { seq: 2, itemName: "CPU", rowCount: 1 },
        { seq: 2, itemName: "GPU", rowCount: 1 },
      ],
      error: null,
    }),
  binds: SyncBinds = BINDS,
) {
  const bodies: Body[] = [];
  server.use(
    http.get(`${API}/admin/systems/1/sync-query/binds`, ({ request }) =>
      HttpResponse.json(new URL(request.url).searchParams.has("projectId") ? binds : UNSAMPLED),
    ),
    http.post(`${API}/admin/systems/1/sync-query/test`, async ({ request }) => {
      bodies.push((await request.json()) as Body);
      return answer();
    }),
  );
  const onPick = vi.fn();
  renderAt(
    <SyncTestPanel
      systemId={1}
      scope="P"
      statements={STMTS}
      selected={1}
      sections={SECTIONS}
      disabled={false}
      onPick={onPick}
      {...props}
    />,
  );
  return { bodies, onPick };
}

async function pickSample() {
  await userEvent.click(screen.getByLabelText("샘플 Project"));
  await userEvent.click(await screen.findByTitle("A100 · A칩"));
}

describe("SyncTestPanel (S8 Sync 샘플로 테스트)", () => {
  beforeEach(() => {
    server.use(
      http.get(`${API}/projects`, () =>
        HttpResponse.json([{ id: 7, code: "A100", displayName: "A칩" }]),
      ),
    );
  });

  it("lists the picked statement's binds; an Item statement adds :item_name and its Section", async () => {
    show({ selected: 0 });
    expect(await screen.findByText("사용 가능한 바인드 · 문장 1")).toBeInTheDocument();
    expect(screen.getByText("선택한 문장 기준 · 값 변경은 테스트에만 사용")).toBeInTheDocument();
    expect(await screen.findByText(":in_jira")).toBeInTheDocument();
    expect(screen.queryByText(":item_name")).not.toBeInTheDocument();
    expect(screen.queryByText(":in_owner")).not.toBeInTheDocument();
  });

  it("keeps the bind table inside the panel with fixed column shares", async () => {
    show({ selected: 0 });
    await screen.findByText(":in_jira");
    const table = screen.getByRole("table");
    expect(table).toHaveStyle({ tableLayout: "fixed" });
    const shares = [...table.querySelectorAll("col")].map((c) => c.style.width);
    expect(shares).toEqual(["28%", "20%", "20%", "32%"]);
  });

  it("needs a sample before the test, and fills the Items' saved values per Item", async () => {
    show();
    const run = await screen.findByRole("button", { name: "전체 문장 테스트 실행" });
    expect(run).toBeDisabled();
    await pickSample();
    expect(
      await screen.findByText("Block 2개 · CPU, GPU의 저장된 값으로 테스트"),
    ).toBeInTheDocument();
    const itemRow = screen.getByText(":item_name").closest("tr")!;
    expect(itemRow).toHaveTextContent("Item마다 실행");
    expect(screen.getByLabelText(":in_owner 값 (CPU)")).toHaveValue("kim");
    expect(screen.getByLabelText(":in_owner 값 (GPU)")).toHaveValue("lee");
    // the Items' inputs take the cell's width, not their own
    expect(screen.getByLabelText(":in_owner 값 (CPU)").closest(".ant-space")).toHaveStyle({
      width: "100%",
    });
    // the unused bind of this statement is dimmed
    expect(screen.getByText(":in_jira").closest("tr")).toHaveTextContent("쿼리에서 안 씀");
    expect(run).toBeEnabled();
  });

  it("runs every statement with the edited values and shows rows per statement and Item", async () => {
    const { bodies } = show();
    await pickSample();
    const gpu = await screen.findByLabelText(":in_owner 값 (GPU)");
    await userEvent.clear(gpu);
    await userEvent.type(gpu, "park");
    await userEvent.click(screen.getByRole("button", { name: "전체 문장 테스트 실행" }));
    expect(await screen.findByText("테스트 성공 · 전체 롤백")).toBeInTheDocument();
    expect(screen.getByText("문장 2 · GPU · 1행")).toBeInTheDocument();
    expect(bodies[0]).toMatchObject({
      statements: STMTS,
      sampleProjectId: 7,
      binds: { in_jira: "J-1" },
      itemBinds: { blk: { GPU: { in_owner: "park" } } },
    });
    // a change drops the result
    await userEvent.type(gpu, "2");
    expect(screen.queryByText("테스트 성공 · 전체 롤백")).not.toBeInTheDocument();
  });

  it("names the failed statement and Item and picks it on request", async () => {
    const { onPick } = show({}, () =>
      HttpResponse.json({
        ok: false,
        results: [{ seq: 1, itemName: null, rowCount: 1 }],
        error: { seq: 2, itemName: "GPU", message: "ORA-01400: cannot insert NULL" },
      }),
    );
    await pickSample();
    await userEvent.click(await screen.findByRole("button", { name: "전체 문장 테스트 실행" }));
    expect(await screen.findByText("문장 2 · GPU 실패")).toBeInTheDocument();
    expect(screen.getByText("ORA-01400: cannot insert NULL")).toBeInTheDocument();
    expect(
      screen.getByText("전체 문장 롤백 · 운영 데이터에 반영되지 않았습니다."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "실패한 문장 확인" }));
    expect(onPick).toHaveBeenCalledWith(1);
  });

  it("shows refused statements by number", async () => {
    show({}, () =>
      HttpResponse.json(
        {
          code: "QUERY_REJECTED",
          message: "x",
          fields: [{ seq: 1, reason: "TARGET_UNRESOLVED", detail: "T" }],
        },
        { status: 422 },
      ),
    );
    await pickSample();
    await userEvent.click(await screen.findByRole("button", { name: "전체 문장 테스트 실행" }));
    expect(await screen.findByText("문장 1: 쓰기 대상을 찾을 수 없습니다: T")).toBeInTheDocument();
  });

  it("asks for Item names when the sample has none of that Section", async () => {
    const { bodies } = show({}, undefined, { ...BINDS, items: { blk: [] } });
    await pickSample();
    expect(
      await screen.findByText(
        "이 샘플에는 Block Item이 없습니다. Item 이름과 값을 직접 입력하세요.",
      ),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(":item_name 값"), "NPU");
    await userEvent.click(screen.getByRole("button", { name: "전체 문장 테스트 실행" }));
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0].binds).toMatchObject({ item_name: "NPU" });
  });

  it("is off while Sync is set to unused", async () => {
    show({ disabled: true });
    expect(await screen.findByRole("button", { name: "전체 문장 테스트 실행" })).toBeDisabled();
    expect(
      within(document.body).getByText("사용으로 바꾸면 테스트할 수 있습니다"),
    ).toBeInTheDocument();
  });
});
