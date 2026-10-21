import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Dependents, SystemInfo, VersionDefinition } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { DepsTab } from "./DepsTab";

const sys = (id: number, code: string, scope: "P" | "PR", over: Partial<SystemInfo> = {}) =>
  ({
    id,
    systemCode: code,
    systemName: code,
    description: null,
    scope,
    use: true,
    owners: [],
    latestVersionId: id * 10,
    latestVersionNo: 1,
    draftVersionId: null,
    healthCheck: false,
    registrations: { ongoing: 0, total: 0 },
    updatedBy: null,
    updatedAt: "2026-10-01T00:00:00",
    ...over,
  }) as SystemInfo;

const DVFS = sys(1, "DVFS", "PR", { draftVersionId: 11 });
const SYSTEMS = [DVFS, sys(2, "JIRA", "P"), sys(3, "TRACEX", "PR")];

const DRAFT: VersionDefinition = {
  versionId: 11,
  systemId: 1,
  versionNo: null,
  state: "DRAFT",
  changes: [],
  warnings: [],
  sections: [
    {
      sectionKey: "common",
      name: "Common",
      subcatType: null,
      minItems: 0,
      inputs: [
        {
          inputKey: "result_path",
          type: "TEXT",
          label: "결과 경로",
          required: false,
          attrs: [],
          options: [],
          reuse: { mode: "LINK", systemCode: "JIRA", systemName: "JIRA", inputKey: "out_path" },
        },
        { inputKey: "memo", type: "TEXT", label: "메모", required: false, attrs: [], options: [] },
      ],
    },
  ],
};

const DEPENDENTS: Dependents = {
  successors: [
    { systemId: 5, systemCode: "PERF", systemName: "Perf", scope: "PR" },
    { systemId: 6, systemCode: "THERM", systemName: "ThermSim", scope: "PR" },
  ],
  references: [
    {
      systemId: 5,
      systemCode: "PERF",
      systemName: "Perf",
      version: "v2",
      inputKey: "dvfs_spec",
      sourceInputKey: "spec_path",
      mode: "LINK",
    },
  ],
};

function show(preds = [SYSTEMS[1]], system = DVFS) {
  const puts: unknown[] = [];
  let current = preds;
  server.use(
    http.get(`${API}/admin/systems`, () => HttpResponse.json(SYSTEMS)),
    http.get(`${API}/admin/systems/1/predecessors`, () =>
      HttpResponse.json({
        predecessors: current.map((s) => ({
          systemId: s.id,
          systemCode: s.systemCode,
          systemName: s.systemName,
          scope: s.scope,
        })),
      }),
    ),
    http.get(`${API}/admin/systems/1/draft`, () => HttpResponse.json(DRAFT)),
    http.get(`${API}/admin/systems/1/dependents`, () => HttpResponse.json(DEPENDENTS)),
    http.put(`${API}/admin/systems/1/predecessors`, async ({ request }) => {
      const body = (await request.json()) as { systemIds: number[] };
      puts.push(body);
      current = SYSTEMS.filter((s) => body.systemIds.includes(s.id));
      return HttpResponse.json({ predecessors: [] });
    }),
  );
  renderAt(<DepsTab system={system} />);
  return puts;
}

describe("DepsTab (S8 선후행 · 연결)", () => {
  it("marks a PR predecessor of a P System as guidance only", async () => {
    // spec.md → PR 선행 → P 후행
    const portal = { ...sys(1, "PORTAL", "P"), draftVersionId: 11 };
    show([SYSTEMS[1], SYSTEMS[2]], portal);
    const preds = await screen.findByRole("region", { name: "선행 System" });
    expect(await within(preds).findByText("TRACEX · PR")).toBeInTheDocument();
    expect(within(preds).getAllByText("등록 안내 전용 · 연결 불가")).toHaveLength(1);
  });

  it("keeps card titles on one line; a narrow header row wraps instead (style.md → 반응형)", async () => {
    show();
    for (const name of ["선행 System", "Input 연결"]) {
      const title = within(await screen.findByRole("region", { name })).getByText(name);
      expect(title).toHaveClass("reg-nowrap");
      expect(title.parentElement).toHaveClass("reg-card-head");
    }
  });

  it("shows the predecessors, the Input links of the Draft and who refers to this System", async () => {
    show();
    const preds = await screen.findByRole("region", { name: "선행 System" });
    expect(await within(preds).findByText("JIRA · P")).toBeInTheDocument();
    const links = screen.getByRole("region", { name: "Input 연결" });
    const row = (await within(links).findByText("result_path")).closest("tr")!;
    expect(within(row).getByText("LINK")).toBeInTheDocument();
    expect(within(row).getByText("JIRA.out_path")).toBeInTheDocument();
    expect(within(links).queryByText("memo")).not.toBeInTheDocument();
    expect(within(links).getByRole("link", { name: "입력 정의에서 연결하기 →" })).toHaveAttribute(
      "href",
      "/admin/systems/1?tab=inputs",
    );
    const refs = screen.getByRole("region", { name: "이 System을 참조하는 후행" });
    expect(
      await within(refs).findByText("spec_path → Perf.dvfs_spec (LINK, v2)"),
    ).toBeInTheDocument();
    expect(within(refs).getByText("참조 Input 없음")).toBeInTheDocument();
    expect(within(refs).getByRole("link", { name: "의존 그래프에서 보기 →" })).toHaveAttribute(
      "href",
      "/admin/graph?focus=1",
    );
  });

  it("adds and removes predecessors right away", async () => {
    const puts = show();
    const preds = await screen.findByRole("region", { name: "선행 System" });
    await userEvent.click(within(preds).getByLabelText("선행 추가"));
    await userEvent.click(await screen.findByTitle("TRACEX"));
    await userEvent.click(within(preds).getByRole("button", { name: "추가" }));
    await waitFor(() => expect(puts).toEqual([{ systemIds: [2, 3] }]));
    expect(await within(preds).findByText("TRACEX · PR")).toBeInTheDocument();
    await userEvent.click(within(preds).getByRole("button", { name: "JIRA 빼기" }));
    await waitFor(() => expect(puts.at(-1)).toEqual({ systemIds: [3] }));
  });

  it("explains why the list was refused", async () => {
    show();
    server.use(
      http.put(`${API}/admin/systems/1/predecessors`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "선행 System 규칙을 어겼습니다",
            fields: [{ field: "systemIds", reason: "LINK_IN_USE", detail: "result_path" }],
          },
          { status: 409 },
        ),
      ),
    );
    const preds = await screen.findByRole("region", { name: "선행 System" });
    await userEvent.click(await within(preds).findByRole("button", { name: "JIRA 빼기" }));
    expect(
      await within(preds).findByText("Input 연결이 남아 있어 뺄 수 없습니다 (result_path)"),
    ).toBeInTheDocument();
  });
});
