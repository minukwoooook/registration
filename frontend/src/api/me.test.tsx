import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { server } from "../mocks/server";
import { ADMIN_ME, meHandler, newQueryClient } from "../test/render";
import { useMe } from "./me";

describe("useMe", () => {
  it("loads the current user once and shares it", async () => {
    let calls = 0;
    server.use(meHandler(ADMIN_ME));
    server.events.on("request:start", () => void calls++);
    const qc = newQueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const a = renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(a.result.current.data).toEqual(ADMIN_ME));
    const b = renderHook(() => useMe(), { wrapper });
    expect(b.result.current.data).toEqual(ADMIN_ME);
    expect(calls).toBe(1);
    server.events.removeAllListeners();
  });
});
