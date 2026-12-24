import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { ExtTokenRow } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { ApiTokensPage } from "./ApiTokensPage";

type Token = NonNullable<ExtTokenRow["token"]>;

const token = (t: Partial<Token>): Token => ({
  tokenId: 5,
  prefix: "reg_RNQ7n0ew",
  state: "VALID",
  expiresOn: null,
  revokedAt: null,
  revokedBy: null,
  createdBy: "adm01",
  createdAt: "2026-12-20T10:00:00",
  lastCalledAt: null,
  viewable: true,
  ...t,
});

const row = (r: Partial<ExtTokenRow>): ExtTokenRow => ({
  clientId: 1,
  type: "SYSTEM",
  name: "Jenkins",
  userId: null,
  userName: null,
  ownerId: "pm01",
  ownerName: "김하늘",
  description: null,
  use: true,
  userMissing: false,
  lastCalledAt: null,
  token: token({}),
  ...r,
});

const LEGACY = row({
  clientId: 9,
  type: "LEGACY",
  name: "공유 키",
  ownerId: null,
  ownerName: null,
  token: null,
  lastCalledAt: "2026-12-22T18:04:00",
});
const JENKINS = row({ token: token({ lastCalledAt: "2026-12-23T09:15:30" }) });
const QA = row({
  clientId: 2,
  name: "QA 대시보드",
  token: token({ tokenId: 6, prefix: "reg_9fTtA1mQ", state: "EXPIRED", expiresOn: "2026-11-30" }),
});
const LEAVER = row({
  clientId: 3,
  type: "USER",
  name: "데이터 추출",
  userId: "gone",
  ownerId: "gone",
  ownerName: null,
  userMissing: true,
  token: token({ tokenId: 7, prefix: "reg_Hq7cE2nB" }),
});
const OFF = row({ clientId: 4, name: "리포트 서버", use: false, token: token({ tokenId: 8 }) });
const REVOKED = row({
  clientId: 5,
  name: "구 배포 도구",
  token: token({ tokenId: 9, state: "REVOKED", viewable: false }),
});

let copied = "";

const clickLast = async (name: string) =>
  waitFor(
    async () => {
      await userEvent.click(screen.getAllByRole("button", { name }).at(-1)!);
    },
    { timeout: 5000 },
  );

const serve = (rows: ExtTokenRow[]) =>
  server.use(http.get(`${API}/admin/ext-tokens`, () => HttpResponse.json(rows)));

const rowOf = async (text: string) => (await screen.findByText(text)).closest("tr")!;

describe("ApiTokensPage (S13)", () => {
  it("lists one row per token with the shared key first", async () => {
    serve([LEGACY, JENKINS, QA, LEAVER, OFF, REVOKED]);
    renderAt(<ApiTokensPage />);

    const legacy = await rowOf("서버 설정 (EXTERNAL_API_TOKEN)");
    expect(within(legacy).getByText("공유 키", { selector: ".reg-kind" })).toBeInTheDocument();
    expect(within(legacy).getByText("2026-12-22 18:04")).toBeInTheDocument();
    expect(within(legacy).getByRole("button", { name: "수정" })).toBeInTheDocument();
    expect(within(legacy).queryByRole("button", { name: "재발급" })).not.toBeInTheDocument();

    const jenkins = await rowOf("Jenkins");
    expect(within(jenkins).getByText("김하늘 (pm01)")).toBeInTheDocument();
    expect(within(jenkins).getByText("reg_RNQ7n0ew••••••••")).toBeInTheDocument();
    expect(within(jenkins).getByText("유효")).toBeInTheDocument();
    expect(within(jenkins).getByText("없음")).toBeInTheDocument();
    expect(within(jenkins).getByText("2026-12-23 09:15")).toBeInTheDocument();

    expect(within(await rowOf("QA 대시보드")).getByText("만료")).toBeInTheDocument();
    expect(within(await rowOf("데이터 추출")).getByText("HR 정보에 없음")).toBeInTheDocument();
    expect(within(await rowOf("리포트 서버")).getByText("사용 중지")).toBeInTheDocument();
    const revoked = await rowOf("구 배포 도구");
    expect(within(revoked).getByText("폐기")).toBeInTheDocument();
    expect(within(revoked).queryByRole("button", { name: "보기" })).not.toBeInTheDocument();
    expect(within(revoked).queryByRole("button", { name: "재발급" })).not.toBeInTheDocument();
    expect(within(revoked).queryByRole("button", { name: "폐기" })).not.toBeInTheDocument();
    expect(screen.getByText("토큰 5개")).toBeInTheDocument();
  });

  it("filters by 주체 and keeps the shared key row", async () => {
    serve([LEGACY, JENKINS, LEAVER]);
    renderAt(<ApiTokensPage />);
    await screen.findByText("Jenkins");

    await userEvent.click(screen.getByText("사용자", { selector: ".ant-segmented-item-label" }));

    expect(screen.queryByText("Jenkins")).not.toBeInTheDocument();
    expect(screen.getByText("데이터 추출")).toBeInTheDocument();
    expect(screen.getByText("서버 설정 (EXTERNAL_API_TOKEN)")).toBeInTheDocument();
    expect(screen.getByText("토큰 1개")).toBeInTheDocument();
  });

  it("shows a token in its row with [보기] and hides it again", async () => {
    let seen = 0;
    serve([JENKINS]);
    server.use(
      http.post(`${API}/admin/ext-clients/1/tokens/5/reveal`, () => {
        seen += 1;
        return HttpResponse.json({ token: "reg_RNQ7n0ew_full_text" });
      }),
    );
    renderAt(<ApiTokensPage />);
    const jenkins = await rowOf("Jenkins");

    await userEvent.click(within(jenkins).getByRole("button", { name: "보기" }));

    expect(await within(jenkins).findByText("reg_RNQ7n0ew_full_text")).toBeInTheDocument();
    expect(within(jenkins).getByRole("button", { name: "복사" })).toBeInTheDocument();
    expect(seen).toBe(1);
    await userEvent.click(within(jenkins).getByRole("button", { name: "숨기기" }));
    expect(within(jenkins).queryByText("reg_RNQ7n0ew_full_text")).not.toBeInTheDocument();
    expect(within(jenkins).getByText("reg_RNQ7n0ew••••••••")).toBeInTheDocument();
  });

  it.each([
    [
      "copies the shown token",
      { writeText: (t: string) => Promise.resolve(void (copied = t)) },
      "복사했습니다",
    ],
    [
      "says when the clipboard is not available",
      undefined,
      "복사하지 못했습니다. 토큰을 직접 선택해 복사하세요.",
    ],
  ])("%s", async (_name, clipboard, expected) => {
    copied = "";
    serve([JENKINS]);
    server.use(
      http.post(`${API}/admin/ext-clients/1/tokens/5/reveal`, () =>
        HttpResponse.json({ token: "reg_RNQ7n0ew_full_text" }),
      ),
    );
    renderAt(<ApiTokensPage />);
    const jenkins = await rowOf("Jenkins");
    await userEvent.click(within(jenkins).getByRole("button", { name: "보기" }));
    const copy = await within(jenkins).findByRole("button", { name: "복사" });
    Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });

    await userEvent.click(copy);

    expect(await screen.findByText(expected)).toBeInTheDocument();
    expect(copied).toBe(clipboard ? "reg_RNQ7n0ew_full_text" : "");
  });

  it("issues a system token in the dialog and shows it", async () => {
    let body: unknown;
    serve([LEGACY]);
    server.use(
      http.post(`${API}/admin/ext-tokens`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          { row: row({ name: "Jenkins 빌드 서버" }), token: "reg_new_secret" },
          { status: 201 },
        );
      }),
    );
    renderAt(<ApiTokensPage />);
    await userEvent.click(await screen.findByRole("button", { name: "+ Token 발급" }));
    const dialog = await screen.findByRole("dialog");
    const issue = within(dialog).getByRole("button", { name: "발급" });
    expect(issue).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText("시스템 이름"), "Jenkins 빌드 서버");
    await userEvent.type(within(dialog).getByLabelText("담당자 · Knox ID"), "pm01");
    await userEvent.type(within(dialog).getByLabelText("만료일 · 선택"), "2027-06-30");
    await clickLast("발급");

    expect(await screen.findByDisplayValue("reg_new_secret")).toBeInTheDocument();
    expect(screen.getByText(/나중에 표의 \[보기\]에서 다시 볼 수 있습니다/)).toBeInTheDocument();
    expect(body).toEqual({
      type: "SYSTEM",
      name: "Jenkins 빌드 서버",
      ownerId: "pm01",
      description: null,
      expiresOn: "2027-06-30",
    });
  });

  it("needs a user picked from the search for a user token", async () => {
    let body: unknown;
    serve([LEGACY]);
    server.use(
      http.get(`${API}/users`, () =>
        HttpResponse.json([
          { userId: "adm01", name: "박서연", teamCode: "DESIGN_SYS", teamName: "설계시스템팀" },
        ]),
      ),
      http.post(`${API}/admin/ext-tokens`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          { row: row({ type: "USER", name: "개인 분석" }), token: "reg_user_secret" },
          { status: 201 },
        );
      }),
    );
    renderAt(<ApiTokensPage />);
    await userEvent.click(await screen.findByRole("button", { name: "+ Token 발급" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("radio", { name: /사용자/ }));
    await userEvent.type(within(dialog).getByLabelText("이름 · 용도"), "개인 분석");
    const issue = within(dialog).getByRole("button", { name: "발급" });
    expect(issue).toBeDisabled(); // the user is still missing

    await userEvent.type(within(dialog).getByRole("combobox", { name: "사용자" }), "박서");
    await userEvent.click(await screen.findByText("박서연 (adm01)"));
    await waitFor(() => expect(issue).toBeEnabled());
    await userEvent.click(issue);

    expect(await screen.findByDisplayValue("reg_user_secret")).toBeInTheDocument();
    expect(body).toEqual({
      type: "USER",
      name: "개인 분석",
      userId: "adm01",
      description: null,
      expiresOn: null,
    });
  });

  it("reissues a token for the same 주체 and shows it", async () => {
    let body: unknown;
    serve([JENKINS]);
    server.use(
      http.post(`${API}/admin/ext-clients/1/tokens`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ row: JENKINS, token: "reg_reissued" }, { status: 201 });
      }),
    );
    renderAt(<ApiTokensPage />);
    await userEvent.click(within(await rowOf("Jenkins")).getByRole("button", { name: "재발급" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/폐기할 때까지 그대로 쓸 수 있으니/)).toBeInTheDocument();
    await clickLast("재발급");

    expect(await screen.findByDisplayValue("reg_reissued")).toBeInTheDocument();
    expect(body).toEqual({ expiresOn: null });
  });

  it("edits a 주체 and sends only what changed", async () => {
    let body: unknown;
    serve([JENKINS]);
    server.use(
      http.patch(`${API}/admin/ext-clients/1`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAt(<ApiTokensPage />);
    await userEvent.click(within(await rowOf("Jenkins")).getByRole("button", { name: "수정" }));
    const dialog = await screen.findByRole("dialog");
    const save = within(dialog).getByRole("button", { name: "저장" });
    expect(save).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText("설명 · 선택"), "빌드 서버");
    await userEvent.click(save);

    await waitFor(() => expect(body).toEqual({ description: "빌드 서버" }));
  });

  it("lets the shared key only be turned off, with a warning", async () => {
    let body: unknown;
    serve([LEGACY]);
    server.use(
      http.patch(`${API}/admin/ext-clients/9`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAt(<ApiTokensPage />);
    const legacy = await rowOf("서버 설정 (EXTERNAL_API_TOKEN)");
    await userEvent.click(within(legacy).getByRole("button", { name: "수정" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByLabelText(/이름/)).not.toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("switch", { name: "사용 여부" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    expect(
      await screen.findByText("공유 키(EXTERNAL_API_TOKEN)로 부르는 호출이 모두 거부됩니다."),
    ).toBeInTheDocument();
    await clickLast("사용 중지");

    await waitFor(() => expect(body).toEqual({ use: false }));
  });

  it("revokes a token after confirming", async () => {
    let revoked = false;
    serve([JENKINS]);
    server.use(
      http.post(`${API}/admin/ext-clients/1/tokens/5/revoke`, () => {
        revoked = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAt(<ApiTokensPage />);
    await userEvent.click(within(await rowOf("Jenkins")).getByRole("button", { name: "폐기" }));
    expect((await screen.findAllByText("토큰을 폐기할까요?")).length).toBeGreaterThan(0);
    await clickLast("폐기");

    await waitFor(() => expect(revoked).toBe(true));
  });

  it("hides a shown token once it is revoked", async () => {
    let list = [JENKINS];
    server.use(
      http.get(`${API}/admin/ext-tokens`, () => HttpResponse.json(list)),
      http.post(`${API}/admin/ext-clients/1/tokens/5/reveal`, () =>
        HttpResponse.json({ token: "reg_RNQ7n0ew_full_text" }),
      ),
      http.post(`${API}/admin/ext-clients/1/tokens/5/revoke`, () => {
        list = [{ ...JENKINS, token: token({ state: "REVOKED", viewable: false }) }];
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAt(<ApiTokensPage />);
    await userEvent.click(within(await rowOf("Jenkins")).getByRole("button", { name: "보기" }));
    expect(await screen.findByText("reg_RNQ7n0ew_full_text")).toBeInTheDocument();

    await userEvent.click(within(await rowOf("Jenkins")).getByRole("button", { name: "폐기" }));
    await clickLast("폐기");

    expect(await screen.findByText("reg_RNQ7n0ew••••••••")).toBeInTheDocument();
    expect(screen.queryByText("reg_RNQ7n0ew_full_text")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "복사" })).not.toBeInTheDocument();
  });

  it("says when the server has no token key", async () => {
    serve([JENKINS]);
    server.use(
      http.post(`${API}/admin/ext-clients/1/tokens/5/reveal`, () =>
        HttpResponse.json(
          {
            code: "RULE_VIOLATION",
            message: "EXT_TOKEN_KEY is not set on the server",
            fields: [{ field: "token", reason: "TOKEN_KEY_MISSING" }],
          },
          { status: 409 },
        ),
      ),
    );
    renderAt(<ApiTokensPage />);
    await userEvent.click(within(await rowOf("Jenkins")).getByRole("button", { name: "보기" }));

    expect(
      await screen.findByText("서버에 토큰 암호화 키(EXT_TOKEN_KEY)가 설정되지 않았습니다."),
    ).toBeInTheDocument();
  });
});
