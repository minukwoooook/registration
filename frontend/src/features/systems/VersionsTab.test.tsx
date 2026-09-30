import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { VersionsTab } from "./VersionsTab";

describe("VersionsTab (S8 버전)", () => {
  it("lists the Draft and published versions", async () => {
    server.use(
      http.get(`${API}/admin/systems/1/versions`, () =>
        HttpResponse.json([
          {
            versionId: 3,
            versionNo: null,
            state: "DRAFT",
            note: null,
            publishedBy: null,
            publishedAt: null,
          },
          {
            versionId: 2,
            versionNo: 1,
            state: "PUBLISHED",
            note: "첫 발행",
            publishedBy: "adm01",
            publishedAt: "2026-09-29T10:00:00",
          },
        ]),
      ),
    );
    renderAt(<VersionsTab systemId={1} />);
    const v1 = (await screen.findByText("v1")).closest("tr")!;
    expect(within(v1).getByText("발행")).toBeInTheDocument();
    expect(within(v1).getByText("첫 발행")).toBeInTheDocument();
    expect(within(v1).getByText("adm01 · 2026-09-29 10:00")).toBeInTheDocument();
    const draft = screen.getByText("Draft", { selector: "td" }).closest("tr")!;
    expect(within(draft).getByText("작성 중")).toBeInTheDocument();
  });
});
