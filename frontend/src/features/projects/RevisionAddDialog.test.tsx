import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { RevisionAddDialog } from "./RevisionAddDialog";

describe("RevisionAddDialog", () => {
  it("adds a Revision typed by hand and hands back the new one", async () => {
    let body: unknown;
    server.use(
      http.post(`${API}/projects/1/revisions`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          { id: 9, name: "EVT0", mto: "2026-12-31", milestones: [] },
          { status: 201 },
        );
      }),
    );
    const onDone = vi.fn();
    renderAt(
      <RevisionAddDialog
        projectId={1}
        projectCode="PRJ9"
        fromErp={false}
        onDone={onDone}
        onCancel={() => {}}
      />,
    );
    await userEvent.type(screen.getByLabelText("Revision 이름"), "evt 0");
    fireEvent.change(screen.getByLabelText("MTO"), { target: { value: "2026-12-31" } });
    await userEvent.click(screen.getByRole("button", { name: "추가" }));
    await waitFor(() =>
      expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ id: 9, name: "EVT0" })),
    );
    expect(body).toEqual({ name: "evt 0", mto: "2026-12-31" });
  });

  it("offers the ERP Revisions not added yet", async () => {
    server.use(
      http.get(`${API}/erp/projects/PRJ1/revisions`, () =>
        HttpResponse.json([
          { name: "EVT0", erpName: "EVT0", added: true },
          { name: "EVT1", erpName: "Evt 1", added: false },
        ]),
      ),
    );
    renderAt(
      <RevisionAddDialog
        projectId={1}
        projectCode="PRJ1"
        fromErp
        onDone={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(await screen.findByRole("radio", { name: /EVT0 · 추가됨/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "EVT1 (전사 Evt 1)" })).toBeEnabled();
  });
});
