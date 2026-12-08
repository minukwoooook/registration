import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { server } from "../mocks/server";
import { setUserId } from "../app/session";
import { ApiError, apiFetch } from "./client";

const url = (path: string) => `http://localhost:3000/api/v1${path}`;

describe("apiFetch", () => {
  afterEach(() => {
    setUserId(null);
    vi.unstubAllEnvs();
  });

  it("calls the API under the serving base (ADR-0045)", async () => {
    vi.stubEnv("BASE_URL", "/registration/");
    server.use(
      http.get("http://localhost:3000/registration/api/v1/me", () => HttpResponse.json({ ok: 1 })),
    );
    await expect(apiFetch("/me")).resolves.toEqual({ ok: 1 });
  });

  it("sends the in-memory user ID as X-User-Id and returns JSON", async () => {
    setUserId("pm01");
    server.use(
      http.get(url("/me"), ({ request }) =>
        HttpResponse.json({ seen: request.headers.get("X-User-Id") }),
      ),
    );
    await expect(apiFetch("/me")).resolves.toEqual({ seen: "pm01" });
  });

  it("omits X-User-Id when there is no user", async () => {
    server.use(
      http.get(url("/me"), ({ request }) =>
        HttpResponse.json({ has: request.headers.has("X-User-Id") }),
      ),
    );
    await expect(apiFetch("/me")).resolves.toEqual({ has: false });
  });

  it("sends a JSON body", async () => {
    server.use(
      http.post(url("/echo"), async ({ request }) => HttpResponse.json(await request.json())),
    );
    await expect(apiFetch("/echo", { method: "POST", body: { a: 1 } })).resolves.toEqual({ a: 1 });
  });

  it("turns the common error shape into an ApiError", async () => {
    server.use(
      http.get(url("/admin/x"), () =>
        HttpResponse.json(
          { code: "FORBIDDEN", message: "ADMIN 권한이 필요합니다", fields: [] },
          { status: 403 },
        ),
      ),
    );
    const err = await apiFetch("/admin/x").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 403,
      code: "FORBIDDEN",
      message: "ADMIN 권한이 필요합니다",
    });
  });

  it("still gives an ApiError when the error body is not JSON", async () => {
    server.use(http.get(url("/boom"), () => new HttpResponse("oops", { status: 502 })));
    const err = await apiFetch("/boom").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 502, code: "UNKNOWN" });
  });
});
