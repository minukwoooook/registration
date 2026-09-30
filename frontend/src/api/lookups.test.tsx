import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { API, newQueryClient } from "../test/render";
import { useLookups } from "./lookups";

describe("useLookups", () => {
  it("loads the reference data", async () => {
    const data = {
      productTypes: [],
      codes: { SCOPE: [{ code: "P", name: "Project" }] },
      subcatTypes: [],
      inputTypeAttrDefs: [],
      projectAttrDefs: [],
    };
    server.use(http.get(`${API}/lookups`, () => HttpResponse.json(data)));
    const qc = newQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useLookups(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(data));
  });
});
