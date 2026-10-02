import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { ApplyExistingDialog } from "./ApplyExistingDialog";

const ITEM = {
  projectId: 1,
  projectDisplayName: "A칩",
  revisionId: null,
  revisionName: null,
  systemId: 9,
  systemName: "LibMgr",
};

describe("ApplyExistingDialog", () => {
  it("previews what would be registered and registers it", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/admin/product-types/SOC/apply-existing/preview`, () =>
        HttpResponse.json({ items: [ITEM] }),
      ),
      http.post(`${API}/admin/product-types/SOC/apply-existing`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ created: 1 });
      }),
    );
    const onApplied = vi.fn();
    const onClose = vi.fn();
    renderAt(
      <ApplyExistingDialog
        productTypes={[{ code: "SOC", name: "SoC" }]}
        onApplied={onApplied}
        onClose={onClose}
      />,
    );
    const dialog = await screen.findByRole("dialog");
    const row = (await within(dialog).findByText("A칩")).closest("tr")!;
    expect(within(row).getByText("─")).toBeInTheDocument(); // a P System: no Revision
    expect(within(row).getByText("LibMgr")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "1건 등록" }));
    await waitFor(() => expect(onApplied).toHaveBeenCalled());
    expect(bodies).toEqual([{}]);
    expect(onClose).toHaveBeenCalled();
  });

  it("says when nothing is missing", async () => {
    server.use(
      http.post(`${API}/admin/product-types/SOC/apply-existing/preview`, () =>
        HttpResponse.json({ items: [] }),
      ),
    );
    renderAt(
      <ApplyExistingDialog
        productTypes={[{ code: "SOC", name: "SoC" }]}
        onApplied={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByText("새로 등록할 건이 없습니다")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "0건 등록" })).toBeDisabled();
  });
});
