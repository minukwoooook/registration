import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { ProjectAttrDefsTab } from "./ProjectAttrDefsTab";

const DEFS = [{ attrKey: "boi_owner", label: "BOI 담당", sortOrder: 1, use: true }];

describe("ProjectAttrDefsTab", () => {
  it("lists the attributes", async () => {
    server.use(http.get(`${API}/admin/project-attr-defs`, () => HttpResponse.json(DEFS)));
    renderAt(<ProjectAttrDefsTab />);
    const row = (await screen.findByText("boi_owner")).closest("tr")!;
    expect(within(row).getByText("BOI 담당")).toBeInTheDocument();
  });

  it("adds an attribute", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/admin/project-attr-defs`, () => HttpResponse.json([])),
      http.post(`${API}/admin/project-attr-defs`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(body as object, { status: 201 });
      }),
    );
    renderAt(<ProjectAttrDefsTab />);
    await userEvent.click(await screen.findByRole("button", { name: "속성 추가" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("속성 키"), "boi_owner");
    await userEvent.type(within(dialog).getByLabelText("라벨"), "BOI 담당");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() =>
      expect(body).toEqual({ attrKey: "boi_owner", label: "BOI 담당", sortOrder: 0, use: true }),
    );
  });

  it("edits the label and order but not the key", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/admin/project-attr-defs`, () => HttpResponse.json(DEFS)),
      http.patch(`${API}/admin/project-attr-defs/boi_owner`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(DEFS[0]);
      }),
    );
    renderAt(<ProjectAttrDefsTab />);
    await userEvent.click(await screen.findByRole("button", { name: "boi_owner 수정" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("속성 키")).toBeDisabled();
    const label = within(dialog).getByLabelText("라벨");
    await userEvent.clear(label);
    await userEvent.type(label, "BOI 책임자");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(body).toEqual({ label: "BOI 책임자", sortOrder: 1, use: true }));
  });

  it("turns an attribute off", async () => {
    let body: unknown;
    server.use(
      http.get(`${API}/admin/project-attr-defs`, () => HttpResponse.json(DEFS)),
      http.patch(`${API}/admin/project-attr-defs/boi_owner`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...DEFS[0], use: false });
      }),
    );
    renderAt(<ProjectAttrDefsTab />);
    await userEvent.click(await screen.findByRole("switch", { name: "boi_owner 사용" }));
    await waitFor(() => expect(body).toEqual({ use: false }));
  });

  it("deletes an attribute after confirmation", async () => {
    let deleted = false;
    server.use(
      http.get(`${API}/admin/project-attr-defs`, () => HttpResponse.json(DEFS)),
      http.delete(`${API}/admin/project-attr-defs/boi_owner`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAt(<ProjectAttrDefsTab />);
    await userEvent.click(await screen.findByRole("button", { name: "boi_owner 삭제" }));
    await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
    await waitFor(() => expect(deleted).toBe(true));
  });
});
