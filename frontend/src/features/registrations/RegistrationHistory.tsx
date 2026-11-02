import { useInfiniteQuery } from "@tanstack/react-query";
import { Button, Empty, Spin, Table, Typography } from "antd";
import { apiFetch } from "../../api/client";
import type { HistoryEntry, HistoryPage } from "../../api/types";
import { statusText } from "../../components/statusText";

// S5 [변경 이력]: value history and Registration events in one list, newest first (ADR-0013).

const REASON: Record<string, string> = {
  CREATE: "생성",
  INPUT_CHANGE: "값 저장",
  ITEM_CHANGE: "Item 변경",
  VERSION_APPLY: "버전 적용",
  LINK_CHANGE: "연결 값 변경",
  PRED_DEACTIVATE: "선행 비활성",
  PRED_REACTIVATE: "선행 해제",
  PRED_DELETE: "선행 삭제",
  PRA_CHANGE: "PRA Date 변경",
  // Before P9n the Revision MTO was the default end; old history keeps these (ADR-0028).
  MTO_CHANGE: "MTO 변경",
  REVISION_ADD: "Revision 추가",
  REVISION_DELETE: "Revision 삭제",
  SUPPORT_PERIOD: "지원 기간",
  MANUAL: "수동",
  DATE: "날짜",
};

const SOURCE: Record<string, string> = {
  COPY: "불러오기",
  DEFAULT: "기본값",
  LINK: "연결",
  PREFILL: "선행 값 복사",
};

const ORIGIN: Record<string, string> = {
  MANUAL: "직접 추가",
  DEFAULT_SYS: "기본 System",
  PREDECESSOR: "선행으로 함께 추가",
};

/** One line describing the entry. */
function describeEntry(e: HistoryEntry): string {
  if (e.kind === "VALUE") {
    const where = e.item ? `${e.label} · ${e.item}` : e.label;
    const source = e.source && SOURCE[e.source] ? ` (${SOURCE[e.source]})` : "";
    return `${where}: ${e.oldValue ?? "(없음)"} → ${e.newValue ?? "(없음)"}${source}`;
  }
  const reason = e.reason && REASON[e.reason] ? ` (${REASON[e.reason]})` : "";
  switch (e.eventType) {
    case "CREATE":
      return `추가 방식: ${ORIGIN[e.toValue ?? ""] ?? e.toValue}`;
    case "STATUS":
      return `상태: ${e.fromValue ? statusText(e.fromValue) : "(없음)"} → ${statusText(e.toValue ?? "")}${reason}`;
    case "ITEM":
      return e.toValue ? `Item 추가: ${e.toValue}` : `Item 삭제: ${e.fromValue}`;
    case "DEACTIVATE":
      return e.toValue === "Y" ? "비활성화" : "비활성 해제";
    case "SUPPORT_PERIOD":
      return `지원 기간: ${e.fromValue || "~"} → ${e.toValue || "~"}`;
    case "VERSION":
      return `버전: ${e.fromValue} → ${e.toValue}`;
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
  if (entries.length === 0) return <Empty description="이력이 없습니다" />;
  return (
    <>
      <Table
        size="small"
        pagination={false}
        rowKey={(e) => `${e.kind}-${e.at}-${entries.indexOf(e)}`}
        dataSource={entries}
        columns={[
          { title: "시각", key: "at", width: 170, render: (_, e) => time(e.at) },
          { title: "사용자", key: "by", width: 140, render: (_, e) => e.byName },
          { title: "내용", key: "what", render: (_, e) => describeEntry(e) },
        ]}
      />
      {history.hasNextPage && (
        <div style={{ textAlign: "center", marginTop: 8 }}>
          <Button loading={history.isFetchingNextPage} onClick={() => history.fetchNextPage()}>
            더 보기
          </Button>
        </div>
      )}
      {history.isError && <Typography.Text type="danger">{history.error.message}</Typography.Text>}
    </>
  );
}
