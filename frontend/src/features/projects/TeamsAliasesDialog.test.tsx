import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { CARD, LOOKUPS } from "../../test/projectFixtures";
import { TeamsAliasesDialog } from "./TeamsAliasesDialog";

describe("TeamsAliasesDialog", () => {
  it("saves Related Teams and each team's alias", async () => {
    const calls: { path: string; body: unknown }[] = [];
    server.use(
      http.put(`${API}/projects/1/teams`, async ({ request }) => {
        calls.push({ path: "teams", body: await request.json() });
        return HttpResponse.json({});
      }),
      http.put(`${API}/projects/1/aliases`, async ({ request }) => {
        calls.push({ path: "aliases", body: await request.json() });
        return HttpResponse.json({});
      }),
    );
    const onSaved = vi.fn();
    renderAt(
      <TeamsAliasesDialog card={CARD} lookups={LOOKUPS} onSaved={onSaved} onCancel={vi.fn()} />,
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByLabelText("관련 팀"));
    await userEvent.click(await screen.findByTitle("검증팀"));
    const socAlias = within(dialog).getByLabelText("SoC개발팀 과제명");
    await userEvent.type(socAlias, "에이칩");
    await userEvent.clear(within(dialog).getByLabelText("검증팀 과제명"));
    await userEvent.click(within(dialog).getByRole("button", { name: "저장" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(calls).toEqual([
      { path: "teams", body: { teamCodes: ["SOC_DEV", "VERIFY"] } },
      { path: "aliases", body: { aliases: [{ teamCode: "SOC_DEV", alias: "에이칩" }] } },
    ]);
  });

  it("offers alias fields for Related Teams and teams that already have one", async () => {
    renderAt(
      <TeamsAliasesDialog
        card={{ ...CARD, aliases: [] }}
        lookups={LOOKUPS}
        onSaved={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("SoC개발팀 과제명")).toHaveValue("");
    expect(within(dialog).queryByLabelText("검증팀 과제명")).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByLabelText("다른 팀 과제명 추가"));
    await userEvent.click(await screen.findByTitle("검증팀"));
    expect(within(dialog).getByLabelText("검증팀 과제명")).toHaveValue("");
  });
});
