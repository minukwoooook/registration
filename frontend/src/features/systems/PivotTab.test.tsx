import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { PivotTab } from "./PivotTab";

const versions = [
  { versionId: 12, versionNo: 2, state: "PUBLISHED", registrationCount: 3 },
  { versionId: 11, versionNo: 1, state: "RETIRED", registrationCount: 0 },
  { versionId: 13, versionNo: null, state: "DRAFT", registrationCount: 0 },
];

function mock(seen: URLSearchParams[]) {
  server.use(
    http.get(`${API}/admin/systems/1/versions`, () => HttpResponse.json(versions)),
    http.get(`${API}/admin/systems/1/pivot-sql`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      seen.push(q);
      return HttpResponse.json({
        versionNo: Number(q.get("version") ?? 2),
        sectionKey: q.get("section") ?? "common",
        sections: [
          { sectionKey: "common", name: "Common" },
          { sectionKey: "blk", name: "Block" },
        ],
        sql: `SELECT * -- ${q.get("section") ?? "common"} ${q.get("activeOnly") ?? "false"}`,
        longSql: `SELECT INPUT_DATA -- ${q.get("activeOnly") ?? "false"}`,
      });
    }),
  );
}

describe("PivotTab (S8 조회 SQL)", () => {
  it("shows the SQL of the latest version's common Section, only supported ones", async () => {
    const seen: URLSearchParams[] = [];
    mock(seen);
    renderAt(<PivotTab systemId={1} />);
    // two requests in a row (versions, then the SQL): slow when the whole suite runs
    expect(
      await screen.findByText("SELECT * -- common true", {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(seen.at(-1)?.get("version")).toBe("2");
    expect(seen.at(-1)?.get("activeOnly")).toBe("true");
    expect(screen.getByText(/Item별 Input Group을 고르면 ITEM_NAME 열이 붙고/)).toBeInTheDocument();
  });

  it("changes Section and the 등록 완료만 option", async () => {
    const seen: URLSearchParams[] = [];
    mock(seen);
    renderAt(<PivotTab systemId={1} />);
    await screen.findByText("SELECT * -- common true");
    await userEvent.click(screen.getByRole("checkbox", { name: "등록 완료만" }));
    expect(await screen.findByText("SELECT * -- common false")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: "Section" }));
    await userEvent.click(await screen.findByTitle("Block"));
    expect(await screen.findByText("SELECT * -- blk false")).toBeInTheDocument();
  });

  it("copies the SQL", async () => {
    const seen: URLSearchParams[] = [];
    mock(seen);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderAt(<PivotTab systemId={1} />);
    await screen.findByText("SELECT * -- common true");
    await userEvent.click(screen.getByRole("button", { name: "PIVOT SQL 복사" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("SELECT * -- common true"));
  });

  it("shows and copies the long-format SQL, which follows 등록 완료만", async () => {
    const seen: URLSearchParams[] = [];
    mock(seen);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderAt(<PivotTab systemId={1} />);
    expect(
      await screen.findByText("SELECT INPUT_DATA -- true", {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(screen.getByText("값 목록 SQL")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "값 목록 SQL 복사" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("SELECT INPUT_DATA -- true"));
    await userEvent.click(screen.getByRole("checkbox", { name: "등록 완료만" }));
    expect(await screen.findByText("SELECT INPUT_DATA -- false")).toBeInTheDocument();
  });
});
