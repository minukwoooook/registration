import { withBase } from "../app/basePath";
import { getUserId } from "../app/session";

const BASE = "/api/v1";

export type ErrorField = {
  field?: string;
  inputKey?: string | null;
  item?: string | null;
  /** Sync Query: the statement it is about (1-based). */
  seq?: number;
  reason: string;
  detail?: string | null;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: ErrorField[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Options = { method?: string; body?: unknown; signal?: AbortSignal };

export async function apiFetch<T = unknown>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const userId = getUserId();
  if (userId) headers["X-User-Id"] = userId;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(new URL(withBase(BASE + path), window.location.origin), {
    method: opts.method ?? "GET",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: opts.signal,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    if (err && typeof err.code === "string") {
      throw new ApiError(res.status, err.code, err.message ?? "", err.fields ?? []);
    }
    throw new ApiError(res.status, "UNKNOWN", `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
