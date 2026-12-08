import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { RevisionAddDialog } from "./RevisionAddDialog";

function capturePost() {
  const sent: { body?: unknown } = {};
  server.use(
    http.post(`${API}/projects/1/revisions`, async ({ request }) => {
      sent.body = await request.json();
      return HttpResponse.json({ id: 9, name: "EVT2", milestones: [] }, { status: 201 });
    }),
  );
  return sent;
}

describe("RevisionAddDialog", () => {
  it("adds a Revision typed by hand and hands back the new one", async () => {
    const sent = capturePost();
    const onDone = vi.fn();
    renderAt(
      <RevisionAddDialog
        projectId={1}
        projectCode="PRJ9"
        fromErp={false}
        added={[]}
        onDone={onDone}
        onCancel={() => {}}
      />,
    );
    const add = screen.getByRole("button", { name: "Add" });
    expect(add).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Not listed? Type it"), "evt 2");
    expect(screen.queryByLabelText("MTO")).toBeNull(); // the PRA Date is per Project (ADR-0028)
    await userEvent.click(add);
    await waitFor(() =>
      expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ id: 9, name: "EVT2" })),
    );
    expect(sent.body).toEqual({ name: "evt 2" });
  });

  it("always offers EVT0 and EVT1, not the ones already added, next to an open name field", async () => {
    const sent = capturePost();
    renderAt(
      <RevisionAddDialog
        projectId={1}
        projectCode="PRJ9"
        fromErp={false}
        added={["EVT0"]}
        onDone={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByRole("radio", { name: "EVT0 · already added" })).toBeDisabled();
    const evt1 = screen.getByRole("radio", { name: "EVT1" });
    const field = screen.getByLabelText("Not listed? Type it");
    expect(screen.queryByRole("radio", { name: "Enter manually" })).toBeNull();

    await userEvent.type(field, "x");
    await userEvent.click(evt1);
    expect(evt1).toBeChecked();
    expect(field).toHaveValue("");
    await userEvent.type(field, "WS");
    expect(evt1).not.toBeChecked();
    await userEvent.click(evt1);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(sent.body).toEqual({ name: "EVT1" }));
  });

  it("asks for the ERP Revisions of this Project, since products may share a code", async () => {
    let asked: string | null = null;
    server.use(
      http.get(`${API}/erp/projects/PRJ1/revisions`, ({ request }) => {
        asked = new URL(request.url).searchParams.get("projectId");
        return HttpResponse.json([]);
      }),
    );
    renderAt(
      <RevisionAddDialog
        projectId={7}
        projectCode="PRJ1"
        fromErp
        added={[]}
        onDone={() => {}}
        onCancel={() => {}}
      />,
    );
    await waitFor(() => expect(asked).toBe("7"));
  });

  it("merges the ERP Revisions into EVT0 and EVT1 without listing a name twice", async () => {
    server.use(
      http.get(`${API}/erp/projects/PRJ1/revisions`, () =>
        HttpResponse.json([
          { name: "EVT0", erpName: "EVT0", added: true },
          { name: "EVT1", erpName: "Evt 1", added: false },
          { name: "EVT2", erpName: "EVT2", added: false },
        ]),
      ),
    );
    renderAt(
      <RevisionAddDialog
        projectId={1}
        projectCode="PRJ1"
        fromErp
        added={["EVT0"]}
        onDone={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(await screen.findByRole("radio", { name: "EVT1 (PLM Evt 1)" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: /EVT0 · already added/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "EVT2" })).toBeEnabled();
    expect(screen.getAllByRole("radio").map((r) => r.closest("label")?.textContent)).toEqual([
      "EVT0 · already added",
      "EVT1 (PLM Evt 1)",
      "EVT2",
    ]);
  });
});
