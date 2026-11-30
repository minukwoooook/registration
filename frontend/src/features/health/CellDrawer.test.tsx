import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { HeatmapRow } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { CellDrawer } from "./CellDrawer";

const ROW: HeatmapRow = {
  projectId: 10,
  displayName: "A칩",
  productType: "SOC",
  cells: {
    "3": {
      state: "ERROR",
      detail: [
        {
          registrationId: 31,
          revisionName: "EVT1",
          state: "ERROR",
          message: "spec 경로 없음",
          streak: 2,
          checkedAt: "2026-10-05T14:00:00",
          noCheck: false,
        },
        {
          registrationId: 30,
          revisionName: "EVT0",
          state: "INCOMPLETE",
          message: null,
          streak: 0,
          checkedAt: null,
          noCheck: false,
        },
      ],
    },
  },
};
const COLUMN = { systemId: 3, name: "DVFS", scope: "PR" };

describe("CellDrawer", () => {
  it("lists the cell's Registrations; only a checked one can be re-checked", async () => {
    renderAt(<CellDrawer row={ROW} column={COLUMN} onClose={() => {}} />);
    const drawer = await screen.findByRole("dialog");
    const [evt1, evt0] = within(drawer).getAllByTestId("cell-reg");
    expect(evt1).toHaveTextContent("EVT1");
    expect(within(evt1).getByRole("button", { name: "Check again" })).toBeEnabled();
    expect(within(evt0).getByRole("button", { name: "Check again" })).toBeDisabled();
    expect(within(evt0).getByRole("link", { name: "Open form" })).toHaveAttribute(
      "href",
      "/registrations/30",
    );
  });

  it("shows a refused re-check", async () => {
    server.use(
      http.post(`${API}/health/31/run`, () =>
        HttpResponse.json(
          { code: "RULE_VIOLATION", message: "상태 체크 대상이 아닙니다", fields: [] },
          { status: 409 },
        ),
      ),
    );
    renderAt(<CellDrawer row={ROW} column={COLUMN} onClose={() => {}} />);
    const drawer = await screen.findByRole("dialog");
    const [evt1] = within(drawer).getAllByTestId("cell-reg");
    await userEvent.click(within(evt1).getByRole("button", { name: "Check again" }));
    await waitFor(() =>
      expect(within(evt1).getByText("상태 체크 대상이 아닙니다")).toBeInTheDocument(),
    );
  });
});
