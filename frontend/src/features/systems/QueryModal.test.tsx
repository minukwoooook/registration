import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { server } from "../../mocks/server";
import { ADMIN_ME, API, meHandler, renderAt } from "../../test/render";
import { QueryModal } from "./QueryModal";

const BINDS = { scope: "P" as const, itemSection: false, inputs: [] };

function Harness({ initial = "", readOnly = false }: { initial?: string; readOnly?: boolean }) {
  const [sql, setSql] = useState(initial);
  return (
    <QueryModal
      title="실행 환경 · 옵션 쿼리"
      purpose="OPTION"
      value={sql}
      onChange={setSql}
      readOnly={readOnly}
      inputBinds={BINDS}
    />
  );
}

describe("QueryModal", () => {
  beforeEach(() =>
    server.use(
      meHandler(ADMIN_ME),
      http.get(`${API}/projects`, () => HttpResponse.json([])),
    ),
  );

  it("shows the first line of the SQL, or asks for one, next to the edit button", () => {
    renderAt(<Harness initial={"SELECT os VALUE, os LABEL\nFROM t"} />);
    expect(screen.getByText("SELECT os VALUE, os LABEL")).toBeInTheDocument();
    expect(screen.queryByText(/FROM t/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "SQL 편집 · 테스트" })).toBeInTheDocument();
    expect(screen.queryByLabelText("SQL")).not.toBeInTheDocument();
  });

  it("names its button as the caller says, and opens the dialog from it (P9zw)", async () => {
    renderAt(
      <QueryModal
        title="실행 환경 · 조회 쿼리"
        purpose="OPTION"
        value=""
        onChange={() => {}}
        readOnly={false}
        inputBinds={BINDS}
        buttonLabel="조회 쿼리 작성"
      />,
    );
    expect(screen.queryByRole("button", { name: "SQL 편집 · 테스트" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "조회 쿼리 작성" }));
    expect(
      await screen.findByRole("dialog", { name: "실행 환경 · 조회 쿼리" }),
    ).toBeInTheDocument();
  });

  it("asks for a query when there is none", () => {
    renderAt(<Harness />);
    expect(screen.getByText("쿼리를 입력하세요")).toBeInTheDocument();
  });

  it("edits the SQL in a titled dialog that only closes, and keeps the edit", async () => {
    renderAt(<Harness initial="SELECT 1 VALUE, 1 LABEL FROM DUAL" />);
    const open = screen.getByRole("button", { name: "SQL 편집 · 테스트" });
    await userEvent.click(open);
    const dialog = await screen.findByRole("dialog", { name: "실행 환경 · 옵션 쿼리" });
    expect(within(dialog).getByText("쿼리에 사용 가능한 바인드 변수")).toBeInTheDocument();
    const sql = within(dialog).getByLabelText("SQL");
    await userEvent.clear(sql);
    await userEvent.type(sql, "SELECT 2 VALUE, 2 LABEL FROM DUAL");
    expect(within(dialog).queryByRole("button", { name: /취소|저장/ })).not.toBeInTheDocument();
    // In jsdom antd's dialog motion never ends: its pointer-events stay off, so the button is
    // pressed from the keyboard, and the dialog only starts leaving (frontend/CLAUDE.md). Focus
    // going back to the button is checked in the browser.
    // It applies the edit to the Draft and says saving is [Draft 저장]'s (P9zx).
    expect(within(dialog).getByText("Draft 저장을 눌러야 저장됩니다")).toBeInTheDocument();
    within(dialog).getByRole("button", { name: "작성 내용 적용" }).focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(dialog).toHaveClass("ant-zoom-leave"));
    const summary = screen.getAllByText("SELECT 2 VALUE, 2 LABEL FROM DUAL")[0];
    expect(dialog).not.toContainElement(summary);
  });

  it("only closes a read-only query (P9zx)", async () => {
    renderAt(<Harness initial="SELECT 1 VALUE, 1 LABEL FROM DUAL" readOnly />);
    await userEvent.click(screen.getByRole("button", { name: "SQL 편집 · 테스트" }));
    const dialog = await screen.findByRole("dialog", { name: "실행 환경 · 옵션 쿼리" });
    expect(within(dialog).getByRole("button", { name: "닫기" })).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "작성 내용 적용" }),
    ).not.toBeInTheDocument();
  });

  it("opens when asked from outside, e.g. from an error link", async () => {
    const props = {
      title: "OS · 옵션 쿼리",
      purpose: "OPTION" as const,
      value: "SELECT 1 VALUE, 1 LABEL FROM DUAL",
      onChange: () => {},
      readOnly: false,
      inputBinds: BINDS,
    };
    function Asker() {
      const [seq, setSeq] = useState<number>();
      return (
        <>
          <button onClick={() => setSeq(1)}>ask</button>
          <QueryModal {...props} openSeq={seq} />
        </>
      );
    }
    renderAt(<Asker />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "ask" }));
    expect(await screen.findByRole("dialog", { name: "OS · 옵션 쿼리" })).toBeInTheDocument();
  });

  it("opens the SQL read-only on a published version", async () => {
    renderAt(<Harness initial="SELECT 1 VALUE, 1 LABEL FROM DUAL" readOnly />);
    await userEvent.click(screen.getByRole("button", { name: "SQL 편집 · 테스트" }));
    expect(await screen.findByLabelText("SQL")).toHaveAttribute("readonly");
  });
});
