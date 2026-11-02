import { cleanup, screen, waitFor, within } from "@testing-library/react";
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
    milestones: [
      { code: "ML1", date: "2026-04-01" },
      { code: "ML2", date: "2026-05-15" },
    ],
  },
  { id: 12, name: "PROTO", milestones: [] },
];

function show(onChanged = vi.fn()) {
  renderAt(<RevisionHeaders revisions={REVS} onChanged={onChanged} />);
  return onChanged;
}

async function openMenu(name: string) {
  await userEvent.click(screen.getByRole("button", { name: `${name} 메뉴` }));
}

describe("RevisionHeaders", () => {
  it("shows each Revision with its ERP milestones and no MTO (ADR-0028)", () => {
    show();
    const evt1 = screen.getByText("EVT1").closest("[data-revision]")!;
    expect(within(evt1 as HTMLElement).getByText("ML1 04-01 · ML2 05-15")).toBeInTheDocument();
    const proto = screen.getByText("PROTO").closest("[data-revision]")!;
    expect(proto.textContent).toBe("PROTO");
    expect(screen.queryByText(/MTO/)).toBeNull();
  });

  it("is the header row of the System × Revision table, after System Group and System", () => {
    renderAt(
      <RevisionHeaders
        revisions={REVS}
        onChanged={vi.fn()}
        rows={[
          {
            systemId: 3,
            name: "DVFS",
            group: "Power",
            predecessors: ["JIRA"],
            defaultSystem: true,
            cells: {},
          },
        ]}
        renderCell={(row, rev) => `${row.name}@${rev.name}`}
      />,
    );
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers.slice(0, 2)).toEqual(["System Group", "System"]);
    expect(screen.getByRole("cell", { name: "Power" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "DVFS@PROTO" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "DVFS기본" })).toBeInTheDocument();
  });

  it("leaves adding a Revision to the hub's top button", () => {
    show();
    expect(screen.queryByRole("button", { name: /Revision 추가/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")).toHaveLength(REVS.length + 2);
  });

  it("points an empty table to the step it needs: a Revision first, then a System", () => {
    renderAt(<RevisionHeaders revisions={[]} onChanged={vi.fn()} />);
    expect(
      screen.getByText(
        "아직 Revision이 없습니다 · Revision별 System은 먼저 [+ Revision 추가]로 Revision을 추가한 뒤 System을 추가하세요",
      ),
    ).toBeInTheDocument();
    cleanup();
    show();
    expect(
      screen.getByText("Revision별로 추가된 System이 없습니다 · [+ System 추가]에서 추가하세요"),
    ).toBeInTheDocument();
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

  it("has only rename and delete in the header menu", async () => {
    show();
    await openMenu("EVT1");
    const items = await screen.findAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual(["이름 변경", "삭제"]);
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

  it("tells how many Registrations of that Revision the delete removes", async () => {
    renderAt(
      <RevisionHeaders revisions={REVS} onChanged={vi.fn()} registrationCounts={{ 11: 2 }} />,
    );
    await openMenu("EVT1");
    await userEvent.click(await screen.findByText("삭제"));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("EVT1을(를) 삭제할까요?");
    expect(
      within(dialog).getByText("추가된 System 2건과 입력값도 함께 지워지며 되돌릴 수 없습니다."),
    ).toBeInTheDocument();
  });

  it("has only the title when the Revision has no Registrations", async () => {
    renderAt(
      <RevisionHeaders revisions={REVS} onChanged={vi.fn()} registrationCounts={{ 11: 2 }} />,
    );
    await openMenu("PROTO");
    await userEvent.click(await screen.findByText("삭제"));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("PROTO을(를) 삭제할까요?");
    expect(within(dialog).queryByText(/추가된 System/)).toBeNull();
  });
});
