import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { SubcatType } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { SubcatTypesTab } from "./SubcatTypesTab";

const BLOCK: SubcatType = {
  id: 1,
  typeCode: "BLOCK",
  typeName: "Block",
  listQueryId: 10,
  needRevision: true,
  use: true,
  userDefined: false,
};
const UD: SubcatType = {
  id: 2,
  typeCode: "USER_DEFINED",
  typeName: "User Defined",
  listQueryId: null,
  needRevision: false,
  use: true,
  userDefined: true,
};

function withTypes(types: SubcatType[]) {
  server.use(http.get(`${API}/admin/subcat-types`, () => HttpResponse.json(types)));
}

describe("SubcatTypesTab", () => {
  it("lists the types", async () => {
    withTypes([BLOCK, UD]);
    renderAt(<SubcatTypesTab />);
    const row = (await screen.findByText("BLOCK")).closest("tr")!;
    expect(within(row).getByText("Block")).toBeInTheDocument();
    expect(within(row).getByText("목록 쿼리")).toBeInTheDocument();
    expect(within(row).getByText("Revision 필요")).toBeInTheDocument();
    const ud = screen.getByText("USER_DEFINED").closest("tr")!;
    expect(within(ud).getByText("직접 입력")).toBeInTheDocument();
  });

  it("adds a listed type: saves the query first, then the type", async () => {
    withTypes([]);
    const calls: { path: string; body: unknown }[] = [];
    server.use(
      http.post(`${API}/admin/queries`, async ({ request }) => {
        calls.push({ path: "queries", body: await request.json() });
        return HttpResponse.json({ id: 77 }, { status: 201 });
      }),
      http.post(`${API}/admin/subcat-types`, async ({ request }) => {
        calls.push({ path: "subcat-types", body: await request.json() });
        return HttpResponse.json({ ...BLOCK, id: 5 }, { status: 201 });
      }),
    );
    renderAt(<SubcatTypesTab />);
    await userEvent.click(await screen.findByRole("button", { name: "타입 추가" }));
    const dialog = await screen.findByRole("dialog", { name: "Item Type 추가" });
    await userEvent.type(within(dialog).getByLabelText("타입 코드"), "BLOCK");
    await userEvent.type(within(dialog).getByLabelText("이름"), "Block");
    await userEvent.click(within(dialog).getByLabelText("Revision 필요"));
    await userEvent.click(within(dialog).getByLabelText("SQL"));
    await userEvent.paste("SELECT 1 VALUE FROM DUAL");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[0]).toEqual({
      path: "queries",
      body: { purpose: "SUBCAT_LIST", sqlText: "SELECT 1 VALUE FROM DUAL" },
    });
    expect(calls[1]).toEqual({
      path: "subcat-types",
      body: {
        typeCode: "BLOCK",
        typeName: "Block",
        listQueryId: 77,
        needRevision: true,
        use: true,
      },
    });
  });

  it("a new type always has a list query (User Defined is built in)", async () => {
    withTypes([UD]);
    renderAt(<SubcatTypesTab />);
    await userEvent.click(await screen.findByRole("button", { name: "타입 추가" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByText(/직접 입력/)).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("SQL")).toBeInTheDocument();
  });

  it("User Defined can only be renamed", async () => {
    withTypes([UD]);
    let body: unknown;
    server.use(
      http.patch(`${API}/admin/subcat-types/2`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(UD);
      }),
    );
    renderAt(<SubcatTypesTab />);
    await userEvent.click(await screen.findByRole("button", { name: "USER_DEFINED 수정" }));
    const dialog = await screen.findByRole("dialog", { name: "Item Type 수정" });
    expect(within(dialog).queryByLabelText("Revision 필요")).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText("사용")).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText("SQL")).not.toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText("이름"));
    await userEvent.type(within(dialog).getByLabelText("이름"), "Custom");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(body).toEqual({ typeName: "Custom" }));
  });

  it("shows why the list query was rejected and does not save the type", async () => {
    withTypes([]);
    let typePosted = false;
    server.use(
      http.post(`${API}/admin/queries`, () =>
        HttpResponse.json(
          {
            code: "QUERY_REJECTED",
            message: "x",
            fields: [{ reason: "NOT_SELECT", detail: null }],
          },
          { status: 422 },
        ),
      ),
      http.post(`${API}/admin/subcat-types`, () => {
        typePosted = true;
        return HttpResponse.json(BLOCK, { status: 201 });
      }),
    );
    renderAt(<SubcatTypesTab />);
    await userEvent.click(await screen.findByRole("button", { name: "타입 추가" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("타입 코드"), "BLOCK");
    await userEvent.type(within(dialog).getByLabelText("이름"), "Block");
    await userEvent.click(within(dialog).getByLabelText("SQL"));
    await userEvent.paste("DELETE FROM T");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    expect(
      await within(dialog).findByText("SELECT 또는 WITH 문만 쓸 수 있습니다"),
    ).toBeInTheDocument();
    expect(typePosted).toBe(false);
  });

  it("edits a type: loads its query, then updates query and type", async () => {
    withTypes([BLOCK]);
    const calls: { path: string; body: unknown }[] = [];
    server.use(
      http.get(`${API}/admin/queries/10`, () =>
        HttpResponse.json({
          id: 10,
          purpose: "SUBCAT_LIST",
          sqlText: "SELECT 'A' VALUE FROM DUAL",
        }),
      ),
      http.patch(`${API}/admin/queries/10`, async ({ request }) => {
        calls.push({ path: "query", body: await request.json() });
        return HttpResponse.json({});
      }),
      http.patch(`${API}/admin/subcat-types/1`, async ({ request }) => {
        calls.push({ path: "type", body: await request.json() });
        return HttpResponse.json(BLOCK);
      }),
    );
    renderAt(<SubcatTypesTab />);
    await userEvent.click(await screen.findByRole("button", { name: "BLOCK 수정" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("타입 코드")).toBeDisabled();
    const sql = within(dialog).getByLabelText("SQL");
    await waitFor(() => expect(sql).toHaveValue("SELECT 'A' VALUE FROM DUAL"));
    await userEvent.clear(sql);
    await userEvent.click(sql);
    await userEvent.paste("SELECT 'B' VALUE FROM DUAL");
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[0]).toEqual({ path: "query", body: { sqlText: "SELECT 'B' VALUE FROM DUAL" } });
    expect(calls[1]).toEqual({
      path: "type",
      body: { typeName: "Block", listQueryId: 10, needRevision: true, use: true },
    });
  });
});
