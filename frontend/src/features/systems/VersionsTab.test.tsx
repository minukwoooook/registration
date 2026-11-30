import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { VersionsTab } from "./VersionsTab";

const version = (
  versionId: number,
  versionNo: number | null,
  state: string,
  registrationCount = 0,
  extra = {},
) => ({
  versionId,
  versionNo,
  state,
  note: null,
  publishedBy: versionNo ? "adm01" : null,
  publishedAt: versionNo ? "2026-09-29T10:00:00" : null,
  registrationCount,
  ...extra,
});

const definition = (versionId: number, changes: unknown[] = []) => ({
  versionId,
  systemId: 1,
  versionNo: 2,
  state: "PUBLISHED",
  sections: [],
  changes,
});

const item = (id: number, name: string, current: string, after: string, extra = {}) => ({
  registrationId: id,
  projectDisplayName: name,
  revisionName: "EVT0",
  fromVersionNo: 1,
  currentStatus: current,
  currentMissing: current === "INCOMPLETE" ? 1 : 0,
  afterStatus: after,
  afterMissing: after === "INCOMPLETE" ? 2 : 0,
  defaultsFilled: 0,
  selectedByDefault: current === "INCOMPLETE" || current === "IN_PROGRESS",
  reasons: [],
  ...extra,
});

function mockVersions(list: unknown[]) {
  server.use(
    http.get(`${API}/admin/systems/1/versions`, () => HttpResponse.json(list)),
    http.get(`${API}/admin/versions/:vid`, ({ params }) =>
      HttpResponse.json(
        definition(Number(params.vid), [
          { kind: "INPUT_ADDED", sectionKey: "common", inputKey: "pd" },
        ]),
      ),
    ),
  );
}

describe("VersionsTab (S8 버전 · 일괄 적용)", () => {
  it("lists the versions with how many Registrations follow each", async () => {
    mockVersions([
      version(3, null, "DRAFT"),
      version(2, 2, "PUBLISHED", 0, { note: "둘째" }),
      version(1, 1, "RETIRED"),
    ]);
    renderAt(<VersionsTab systemId={1} />);
    const v2 = (await screen.findByRole("button", { name: /v2/ })).closest("li")!;
    expect(within(v2).getByText("발행")).toBeInTheDocument();
    expect(within(v2).getByText(/등록 0/)).toBeInTheDocument();
    expect(within(v2).getByText(/둘째/)).toBeInTheDocument();
    expect(screen.getByText("종료")).toBeInTheDocument();
    expect(screen.getByText("작성 중")).toBeInTheDocument();
    // No Registration at all (P9zx)
    expect(
      await screen.findByText(
        "기존 Registration이 없습니다. 이후 새 버전을 발행하면 적용할 대상을 여기서 선택할 수 있습니다.",
      ),
    ).toBeInTheDocument();
  });

  it("says when Registrations exist but none follows an old version", async () => {
    mockVersions([version(2, 2, "PUBLISHED", 4), version(1, 1, "RETIRED")]);
    renderAt(<VersionsTab systemId={1} />);
    expect(await screen.findByText("적용할 옛 버전의 등록이 없습니다")).toBeInTheDocument();
  });

  it("sends a System with no version to its input definition (P9zx)", async () => {
    mockVersions([version(3, null, "DRAFT")]);
    const go: string[] = [];
    renderAt(<VersionsTab systemId={1} onGo={(t) => go.push(t)} />);
    expect(
      await screen.findByText(
        "아직 발행한 버전이 없습니다. 입력 정의에서 폼을 구성하고 발행하세요.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "입력 정의로 이동 →" }));
    expect(go).toEqual(["inputs"]);
  });

  it("tells right after the first publish what the ADMIN can do next (P9zx)", async () => {
    mockVersions([version(1, 1, "PUBLISHED")]);
    const go: string[] = [];
    const first = renderAt(
      <VersionsTab systemId={1} firstPublished inUse onGo={(t) => go.push(t)} />,
    );
    expect(await screen.findByText("첫 폼을 v1으로 발행했습니다")).toBeInTheDocument();
    expect(
      screen.getByText(
        "사용자가 이 System을 추가하고 정보를 입력할 수 있습니다. 처음 발행한 버전이라 기존 Registration에 일괄 적용할 내용은 없습니다.",
      ),
    ).toBeInTheDocument();
    for (const name of ["발행한 폼 확인", "Sync 설정으로 ›", "상태 체크로 ›"])
      await userEvent.click(screen.getByRole("button", { name }));
    expect(go).toEqual(["inputs-preview", "sync", "health"]);

    first.unmount();
    const stopped = renderAt(<VersionsTab systemId={1} firstPublished inUse={false} />);
    expect(
      await screen.findByText(
        "현재 사용 중지 상태입니다. 기본 정보에서 사용으로 바꾸면 사용자가 새로 추가할 수 있습니다.",
      ),
    ).toBeInTheDocument();
    stopped.unmount();
    renderAt(<VersionsTab systemId={1} />);
    await screen.findByRole("button", { name: /v1/ });
    expect(screen.queryByText("첫 폼을 v1으로 발행했습니다")).not.toBeInTheDocument();
  });

  it("shows the change summary of the version picked", async () => {
    mockVersions([version(2, 2, "PUBLISHED"), version(1, 1, "RETIRED")]);
    renderAt(<VersionsTab systemId={1} />);
    expect(await screen.findByText("v1 → v2 변경 요약")).toBeInTheDocument();
    expect(await screen.findByText("Input 추가 · common › pd")).toBeInTheDocument();
  });

  it("previews the bulk apply from the newest old version with Registrations", async () => {
    mockVersions([version(2, 2, "PUBLISHED"), version(1, 1, "PUBLISHED", 3)]);
    let asked: unknown = null;
    server.use(
      http.post(`${API}/admin/versions/2/apply-preview`, async ({ request }) => {
        asked = await request.json();
        return HttpResponse.json({
          versionNo: 2,
          items: [
            item(31, "A칩", "IN_PROGRESS", "INCOMPLETE", {
              defaultsFilled: 1,
              reasons: [
                {
                  kind: "DEFAULT_FILLED",
                  sectionKey: "common",
                  inputKey: "pd",
                  item: null,
                  values: ["PD_MAIN"],
                },
                {
                  kind: "MISSING_ADDED",
                  sectionKey: "blk",
                  inputKey: "spec",
                  item: "GPU",
                  values: [],
                },
              ],
            }),
            item(40, "B센서", "INCOMPLETE", "IN_PROGRESS", {
              reasons: [
                {
                  kind: "MISSING_RESOLVED",
                  sectionKey: "common",
                  inputKey: "a",
                  item: null,
                  values: [],
                },
              ],
            }),
            item(52, "C칩", "DONE", "DONE"),
          ],
        });
      }),
    );
    renderAt(<VersionsTab systemId={1} />);
    expect(await screen.findByText("v1 → v2 일괄 적용 미리보기")).toBeInTheDocument();
    await waitFor(() => expect(asked).toEqual({ fromVersionIds: [1] }));
    const a = (await screen.findByText("A칩/EVT0")).closest("tr")!;
    expect(within(a).getByRole("checkbox")).toBeChecked();
    expect(within(a).getByText("pd 기본값 PD_MAIN · spec(GPU) 필수 누락 추가")).toBeInTheDocument();
    const b = screen.getByText("B센서/EVT0").closest("tr")!;
    expect(within(b).getByText("a 누락 해소")).toBeInTheDocument();
    const c = screen.getByText("C칩/EVT0").closest("tr")!;
    expect(within(c).getByRole("checkbox")).not.toBeChecked();
    expect(within(c).getByText("기본 제외 (Support ended)")).toBeInTheDocument();

    expect(screen.getByTestId("kpi-selected")).toHaveTextContent("2");
    expect(screen.getByTestId("kpi-incomplete")).toHaveTextContent("1");
    expect(screen.getByTestId("kpi-defaults")).toHaveTextContent("1");
    expect(screen.getByRole("button", { name: "선택 2건을 v2로 적용" })).toBeEnabled();
  });

  it("applies the selected Registrations", async () => {
    mockVersions([version(2, 2, "PUBLISHED"), version(1, 1, "PUBLISHED", 2)]);
    let applied: unknown = null;
    server.use(
      http.post(`${API}/admin/versions/2/apply-preview`, () =>
        HttpResponse.json({
          versionNo: 2,
          items: [item(31, "A칩", "IN_PROGRESS", "IN_PROGRESS"), item(52, "C칩", "DONE", "DONE")],
        }),
      ),
      http.post(`${API}/admin/versions/2/apply`, async ({ request }) => {
        applied = await request.json();
        return HttpResponse.json({ applied: 2, retired: [1] });
      }),
    );
    renderAt(<VersionsTab systemId={1} />);
    const c = (await screen.findByText("C칩/EVT0")).closest("tr")!;
    await userEvent.click(within(c).getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "선택 2건을 v2로 적용" }));
    await userEvent.click(await screen.findByRole("button", { name: "적용" }));
    await waitFor(() => expect(applied).toEqual({ registrationIds: [31, 52] }));
    expect(await screen.findByText("2건을 v2로 적용했습니다 · v1 종료")).toBeInTheDocument();
  });
});
