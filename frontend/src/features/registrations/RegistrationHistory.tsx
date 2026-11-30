import { useInfiniteQuery } from "@tanstack/react-query";
import { Button, Empty, Spin, Table, Typography } from "antd";
import { apiFetch } from "../../api/client";
import type { HistoryEntry, HistoryPage } from "../../api/types";
import { statusText } from "../../components/statusText";

// S5 [변경 이력]: value history and Registration events in one list, newest first (ADR-0013).

const REASON: Record<string, string> = {
  CREATE: "Created",
  INPUT_CHANGE: "Values saved",
  ITEM_CHANGE: "Items changed",
  VERSION_APPLY: "Version applied",
  LINK_CHANGE: "Linked value changed",
  PRED_DEACTIVATE: "Predecessor deactivated",
  PRED_REACTIVATE: "Predecessor reactivated",
  PRED_DELETE: "Predecessor deleted",
  PRA_CHANGE: "PRA Date changed",
  // Before P9n the Revision MTO was the default end; old history keeps these (ADR-0028).
  MTO_CHANGE: "MTO changed",
  REVISION_ADD: "Revision added",
  REVISION_DELETE: "Revision deleted",
  SUPPORT_PERIOD: "Support period",
  MANUAL: "By user",
  DATE: "By date",
};

const SOURCE: Record<string, string> = {
  COPY: "Copied",
  DEFAULT: "Default",
  LINK: "Linked",
  PREFILL: "Prefilled",
};

const ORIGIN: Record<string, string> = {
  MANUAL: "Added manually",
  DEFAULT_SYS: "Default System",
  PREDECESSOR: "Added as a predecessor",
};

/** One line describing the entry. */
function describeEntry(e: HistoryEntry): string {
  if (e.kind === "VALUE") {
    const where = e.item ? `${e.label} · ${e.item}` : e.label;
    const source = e.source && SOURCE[e.source] ? ` (${SOURCE[e.source]})` : "";
    return `${where}: ${e.oldValue ?? "(none)"} → ${e.newValue ?? "(none)"}${source}`;
  }
  const reason = e.reason && REASON[e.reason] ? ` (${REASON[e.reason]})` : "";
  switch (e.eventType) {
    case "CREATE":
      return `Added: ${ORIGIN[e.toValue ?? ""] ?? e.toValue}`;
    case "STATUS":
      return `Status: ${e.fromValue ? statusText(e.fromValue) : "(none)"} → ${statusText(e.toValue ?? "")}${reason}`;
    case "ITEM":
      return e.toValue ? `Item added: ${e.toValue}` : `Item deleted: ${e.fromValue}`;
    case "DEACTIVATE":
      return e.toValue === "Y" ? "Deactivated" : "Reactivated";
    case "SUPPORT_PERIOD":
      return `Support period: ${e.fromValue || "~"} → ${e.toValue || "~"}`;
    case "VERSION":
      return `Version: ${e.fromValue} → ${e.toValue}`;
    default:
      return `${e.eventType}: ${e.fromValue ?? ""} → ${e.toValue ?? ""}`;
  }
}

const time = (at: string) => at.slice(0, 19).replace("T", " ");

export function RegistrationHistory({ regId }: { regId: number }) {
  const history = useInfiniteQuery({
    queryKey: ["registration-history", regId],
    queryFn: ({ pageParam }) =>
      apiFetch<HistoryPage>(
        `/registrations/${regId}/history${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`,
      ),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  if (!history.data) return <Spin />;
  const entries = history.data.pages.flatMap((p) => p.entries);
  if (entries.length === 0) return <Empty description="No history yet" />;
  return (
    <>
      <Table
        size="small"
        pagination={false}
        rowKey={(e) => `${e.kind}-${e.at}-${entries.indexOf(e)}`}
        dataSource={entries}
        columns={[
          { title: "Time", key: "at", width: 170, render: (_, e) => time(e.at) },
          { title: "User", key: "by", width: 140, render: (_, e) => e.byName },
          { title: "Change", key: "what", render: (_, e) => describeEntry(e) },
        ]}
      />
      {history.hasNextPage && (
        <div style={{ textAlign: "center", marginTop: 8 }}>
          <Button loading={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>
            Show more
          </Button>
        </div>
      )}
      {history.isError && <Typography.Text type="danger">{history.error.message}</Typography.Text>}
    </>
  );
}
