import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { AlarmRule, DefaultPtypes, SystemInfo } from "../../api/types";
import { server } from "../../mocks/server";
import { LOOKUPS } from "../../test/projectFixtures";
import { API, renderAt } from "../../test/render";
import { DefaultsTab } from "./DefaultsTab";

const DVFS = {
  id: 1,
  systemCode: "DVFS",
  systemName: "DVFS",
  systemGroup: "Core",
  description: null,
  scope: "PR",
  use: true,
  owners: [],
  latestVersionId: 10,
  latestVersionNo: 1,
  draftVersionId: null,
  healthCheck: false,
  registrations: { ongoing: 0, total: 0 },
  sync: { use: false, stopped: false, unresolvedFailures: 0 },
  updatedBy: null,
  updatedAt: "2026-10-01T00:00:00",
} as SystemInfo;

const PTYPES: DefaultPtypes = {
  productTypes: ["SOC", "SENSOR"],
  missingPredecessors: [{ productType: "SENSOR", systemId: 2, systemName: "JIRA" }],
};

const RULE: AlarmRule = {
  id: 70,
  productType: "SOC",
  milestone: "ML2",
  days: [30, 14, 7],
  nextSend: { date: "2026-10-01", daysBefore: 14, label: "A칩/EVT1" },
};

function show(
  ptypes = PTYPES,
  rules: AlarmRule[] = [RULE],
  calls: { method: string; path: string; body: unknown }[] = [],
) {
  const record = async (request: Request) => {
    const url = new URL(request.url);
    const body =
      request.method === "GET" || request.method === "DELETE" ? null : await request.json();
    calls.push({ method: request.method, path: url.pathname.replace("/api/v1", ""), body });
    return body;
  };
  server.use(
    http.get(`${API}/lookups`, () => HttpResponse.json(LOOKUPS)),
    http.get(`${API}/admin/systems/1/default-ptypes`, () => HttpResponse.json(ptypes)),
    http.put(`${API}/admin/systems/1/default-ptypes`, async ({ request }) => {
      const body = (await record(request)) as { productTypes: string[] };
      return HttpResponse.json({ productTypes: body.productTypes, missingPredecessors: [] });
    }),
    http.get(`${API}/admin/systems/1/alarm-rules`, () => HttpResponse.json(rules)),
    http.post(`${API}/admin/systems/1/alarm-rules`, async ({ request }) => {
      const body = (await record(request)) as AlarmRule;
      return HttpResponse.json({ ...body, id: 71, nextSend: null }, { status: 201 });
    }),
    http.delete(`${API}/admin/systems/1/alarm-rules/70`, async ({ request }) => {
      await record(request);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${API}/admin/product-types/SOC/milestones`, () =>
      HttpResponse.json(["ML1", "ML2", "ML3"]),
    ),
    http.post(`${API}/admin/product-types/:code/apply-existing/preview`, ({ params }) =>
      HttpResponse.json({
        items:
          params.code === "SOC"
            ? [
                {
                  projectId: 1,
                  projectDisplayName: "A칩",
                  revisionId: 5,
                  revisionName: "EVT1",
                  systemId: 1,
                  systemName: "DVFS",
                },
              ]
            : [],
      }),
    ),
    http.post(`${API}/admin/product-types/:code/apply-existing`, async ({ request }) => {
      await record(request);
      return HttpResponse.json({ created: request.url.includes("/SOC/") ? 1 : 0 });
    }),
  );
  renderAt(<DefaultsTab system={DVFS} />);
  return calls;
}

describe("DefaultsTab (S8 기본 적용 · 알람)", () => {
  it("checks the System's Product Types and saves a change at once", async () => {
    const calls = show();
    const soc = await screen.findByRole("checkbox", { name: "SoC" });
    expect(soc).toBeChecked();
    expect(
      screen.getByText("Milestone 도래 전에 추가 전·입력 필요 건을 메일로 알림"),
    ).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Sensor" })).toBeChecked();
    await userEvent.click(soc);
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: "PUT",
        path: "/admin/systems/1/default-ptypes",
        body: { productTypes: ["SENSOR"] },
      }),
    );
  });

  it("warns about a predecessor missing from a Product Type's list", async () => {
    show();
    const warning = await screen.findByText(/선행 JIRA가 Sensor 기본 구성에 없습니다/);
    expect(warning).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sensor 기본 구성 열기" })).toHaveAttribute(
      "href",
      "/admin/defaults?ptype=SENSOR",
    );
  });

  it("applies to ongoing Projects after a preview, this System only", async () => {
    const calls = show();
    await userEvent.click(
      await screen.findByRole("button", { name: "기존 진행 중 Project에 적용…" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("A칩")).toBeInTheDocument();
    expect(within(dialog).getByText("EVT1")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "1건 등록" }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: "POST",
        path: "/admin/product-types/SOC/apply-existing",
        body: { systemIds: [1] },
      }),
    );
  });

  it("lists Alarm Rules with D-N chips and the next send", async () => {
    show();
    const row = (await screen.findByText("ML2")).closest("tr")!;
    expect(within(row).getByText("SoC")).toBeInTheDocument();
    expect(within(row).getByText("D-30")).toBeInTheDocument();
    expect(within(row).getByText("D-7")).toBeInTheDocument();
    expect(within(row).getByText("PR: 해당 Revision")).toBeInTheDocument();
    expect(within(row).getByText("A칩/EVT1 · 10-01 (D-14)")).toBeInTheDocument();
  });

  it("adds a rule with a Milestone from ERP and the days", async () => {
    const calls = show(PTYPES, []);
    await userEvent.click(await screen.findByRole("button", { name: "+ 규칙" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByLabelText("Product Type"));
    await userEvent.click(await screen.findByTitle("SoC"));
    await userEvent.click(within(dialog).getByLabelText("Milestone"));
    await userEvent.click(await screen.findByTitle("ML3"));
    await userEvent.type(within(dialog).getByLabelText("사전 알림 일수"), "14, 7");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: "POST",
        path: "/admin/systems/1/alarm-rules",
        body: { productType: "SOC", milestone: "ML3", days: [14, 7] },
      }),
    );
  });

  it("deletes a rule after confirming", async () => {
    const calls = show();
    const row = (await screen.findByText("ML2")).closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "삭제" }));
    await screen.findByText("이 알람 규칙을 삭제할까요?");
    const buttons = screen.getAllByRole("button", { name: "삭제" });
    await userEvent.click(buttons[buttons.length - 1]); // the Popconfirm's
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE")).toBe(true));
  });
});
