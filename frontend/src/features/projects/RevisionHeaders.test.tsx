import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import type { Revision } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { RevisionHeaders } from "./RevisionHeaders";

const REVS: Revision[] = [
  {
    id: 11,
    name: "EVT1",
    mto: "2026-07-22",
    milestones: [
      { code: "ML1", date: "2026-04-01" },
      { code: "ML2", date: "2026-05-15" },
    ],
  },
  { id: 12, name: "PROTO", mto: null, milestones: [] },
];

function show(onChanged = vi.fn(), source: "ERP" | "LOCAL" = "ERP") {
  renderAt(
    <RevisionHeaders
      projectId={1}
      projectCode="PRJ1"
      source={source}
      revisions={REVS}
      onChanged={onChanged}
    />,
  );
  return onChanged;
}

async function openMenu(name: string) {
  await userEvent.click(screen.getByRole("button", { name: `${name} 메뉴` }));
}

describe("RevisionHeaders", () => {
  it("shows each Revision with its MTO and ERP milestones", () => {
    show();
    const evt1 = screen.getByText("EVT1").closest("[data-revision]")!;
    expect(
      within(evt1 as HTMLElement).getByText("MTO 26-07-22 · ML1 04-01 · ML2 05-15"),
    ).toBeInTheDocument();
    const proto = screen.getByText("PROTO").closest("[data-revision]")!;
    expect(within(proto as HTMLElement).getByText("MTO 미정")).toBeInTheDocument();
  });

  it("is the header row of the System × Revision table", () => {
    renderAt(
      <RevisionHeaders
        projectId={1}
        projectCode="PRJ1"
        source="ERP"
        revisions={REVS}
        onChanged={vi.fn()}
        rows={[
          { systemId: 3, name: "DVFS", predecessors: ["JIRA"], defaultSystem: true, cells: {} },
        ]}
        recommendedRows={[
          { systemId: 4, name: "PowerSim", predecessors: [], defaultSystem: false, cells: {} },
        ]}
        renderCell={(row, rev) => `${row.name}@${rev.name}`}
      />,
    );
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers[0]).toBe("System");
    expect(screen.getByRole("cell", { name: "DVFS@PROTO" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "DVFS기본선행 JIRA" })).toBeInTheDocument();
    // recommended-only rows come after their own heading
    const cells = screen.getAllByRole("cell").map((c) => c.textContent);
    expect(cells.indexOf("추천 · 아직 어느 Revision에도 없음")).toBeLessThan(
      cells.indexOf("PowerSim@PROTO"),
    );
  });

  it("adds a Revision from the ERP candidates first", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/erp/projects/PRJ1/revisions`, () =>
        HttpResponse.json([
          { name: "EVT0", erpName: "EVT0", added: false, milestones: [] },
          { name: "EVT1", erpName: "Evt 1", added: true, milestones: [] },
        ]),
      ),
      http.post(`${API}/projects/1/revisions`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 13, name: "EVT0", mto: null }, { status: 201 });
      }),
    );
    const onChanged = show();
    await userEvent.click(screen.getByRole("button", { name: "Revision 추가" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("radio", { name: /EVT1/ })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("radio", { name: /EVT0/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
    await waitFor(() => expect(body).toEqual({ name: "EVT0", mto: null }));
    expect(onChanged).toHaveBeenCalled();
  });

  it("adds a Revision by name when it is not in the ERP list", async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/projects/1/revisions`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 13, name: "EVT9", mto: null }, { status: 201 });
      }),
    );
    show(vi.fn(), "LOCAL");
    await userEvent.click(screen.getByRole("button", { name: "Revision 추가" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Revision 이름"), "evt 9");
    await userEvent.click(within(dialog).getByRole("button", { name: "추가" }));
    await waitFor(() => expect(body).toEqual({ name: "evt 9", mto: null }));
  });

  it("renames a Revision from its header menu", async () => {
    let body: unknown;
    server.use(
      http.patch(`${API}/revisions/12`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({});
      }),
    );
    show();
    await openMenu("PROTO");
    await userEvent.click(await screen.findByText("이름 변경"));
    const dialog = await screen.findByRole("dialog");
    await userEvent.clear(within(dialog).getByLabelText("Revision 이름"));
    await userEvent.type(within(dialog).getByLabelText("Revision 이름"), "proto 1");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(body).toEqual({ name: "proto 1" }));
  });

  it("changes and clears the MTO", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.patch(`${API}/revisions/11`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({});
      }),
    );
    show();
    await openMenu("EVT1");
    await userEvent.click(await screen.findByText("MTO 수정"));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "MTO 미정" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(bodies).toEqual([{ mto: null }]));
  });

  it("deletes after confirmation", async () => {
    let deleted = false;
    server.use(
      http.delete(`${API}/revisions/12`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    show();
    await openMenu("PROTO");
    await userEvent.click(await screen.findByText("삭제"));
    await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
    await waitFor(() => expect(deleted).toBe(true));
  });
});
