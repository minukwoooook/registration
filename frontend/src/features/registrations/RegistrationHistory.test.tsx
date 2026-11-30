import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { HistoryPage } from "../../api/types";
import { server } from "../../mocks/server";
import { API, renderAt } from "../../test/render";
import { RegistrationHistory } from "./RegistrationHistory";

const PAGE1: HistoryPage = {
  entries: [
    {
      kind: "VALUE",
      at: "2026-09-30T10:00:00",
      by: "pm01",
      byName: "김하늘",
      inputKey: "jira_key",
      label: "Jira Project Key",
      item: null,
      valueSeq: 1,
      oldValue: "DV-A",
      newValue: "DV-B",
      source: "USER",
    },
    {
      kind: "EVENT",
      at: "2026-09-30T09:00:00",
      by: "pm01",
      byName: "김하늘",
      eventType: "STATUS",
      fromValue: "INCOMPLETE",
      toValue: "IN_PROGRESS",
      reason: "INPUT_CHANGE",
    },
  ],
  nextCursor: "c1",
};

const PAGE2: HistoryPage = {
  entries: [
    {
      kind: "EVENT",
      at: "2026-09-29T09:00:00",
      by: "pm01",
      byName: "김하늘",
      eventType: "ITEM",
      fromValue: null,
      toValue: "CPU",
      reason: "ITEM_CHANGE",
    },
    {
      kind: "VALUE",
      at: "2026-09-29T08:00:00",
      by: "pm01",
      byName: "김하늘",
      inputKey: "spec",
      label: "Spec",
      item: "CPU",
      valueSeq: 1,
      oldValue: null,
      newValue: "/cpu",
      source: "COPY",
    },
  ],
  nextCursor: null,
};

describe("RegistrationHistory", () => {
  it("lists value changes and events, newest first, and loads more", async () => {
    server.use(
      http.get(`${API}/registrations/1/history`, ({ request }) =>
        HttpResponse.json(new URL(request.url).searchParams.get("cursor") ? PAGE2 : PAGE1),
      ),
    );
    renderAt(<RegistrationHistory regId={1} />);
    expect(await screen.findByText("Jira Project Key: DV-A → DV-B")).toBeInTheDocument();
    expect(screen.getByText("Status: Needs input → Registered (Values saved)")).toBeInTheDocument();
    expect(screen.getAllByText("김하늘")).toHaveLength(2);

    await userEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(await screen.findByText("Item added: CPU")).toBeInTheDocument();
    expect(screen.getByText("Spec · CPU: (none) → /cpu (Copied)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show more" })).not.toBeInTheDocument();
  });

  it("names a status change by a PRA Date change", async () => {
    const event = PAGE1.entries[1];
    server.use(
      http.get(`${API}/registrations/1/history`, () =>
        HttpResponse.json({
          entries: [{ ...event, fromValue: "IN_PROGRESS", toValue: "DONE", reason: "PRA_CHANGE" }],
          nextCursor: null,
        }),
      ),
    );
    renderAt(<RegistrationHistory regId={1} />);
    expect(
      await screen.findByText("Status: Registered → Support ended (PRA Date changed)"),
    ).toBeInTheDocument();
  });

  it("names the creation by how the System was added", async () => {
    const event = PAGE1.entries[1];
    server.use(
      http.get(`${API}/registrations/1/history`, () =>
        HttpResponse.json({
          entries: [{ ...event, eventType: "CREATE", fromValue: null, toValue: "DEFAULT_SYS" }],
          nextCursor: null,
        }),
      ),
    );
    renderAt(<RegistrationHistory regId={1} />);
    expect(await screen.findByText("Added: Default System")).toBeInTheDocument();
  });
});
