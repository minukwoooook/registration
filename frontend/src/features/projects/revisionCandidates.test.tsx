import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { API, newQueryClient } from "../../test/render";
import { normalize, useRevisionCandidates } from "./revisionCandidates";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={newQueryClient()}>{children}</QueryClientProvider>
);

describe("revisionCandidates", () => {
  it("normalizes a name as the server stores it", () => {
    expect(normalize(" evt 2 ")).toBe("EVT2");
  });

  it("offers EVT0 and EVT1, then the ERP Revisions, and marks the added ones", async () => {
    server.use(
      http.get(`${API}/erp/projects/:code/revisions`, () =>
        HttpResponse.json([
          { name: "EVT1", erpName: "EVT1_ERP" },
          { name: "PVT0", erpName: "PVT0" },
        ]),
      ),
    );
    const { result } = renderHook(
      () =>
        useRevisionCandidates({ projectId: 1, projectCode: "A", fromErp: true, added: ["evt0"] }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.options).toHaveLength(3));
    expect(result.current.options).toEqual([
      { name: "EVT0", erpName: "EVT0" },
      { name: "EVT1", erpName: "EVT1_ERP" },
      { name: "PVT0", erpName: "PVT0" },
    ]);
    expect([...result.current.taken]).toEqual(["EVT0"]);
  });

  it("asks no ERP for a Project made by hand", () => {
    const { result } = renderHook(
      () => useRevisionCandidates({ projectId: 1, projectCode: "A", fromErp: false, added: [] }),
      { wrapper },
    );
    expect(result.current.options.map((o) => o.name)).toEqual(["EVT0", "EVT1"]);
  });
});
