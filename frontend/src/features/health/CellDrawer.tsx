import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Drawer, Space, Typography } from "antd";
import { useState } from "react";
import { Link } from "react-router";
import { apiFetch } from "../../api/client";
import type {
  CheckResult,
  Heatmap,
  HeatmapDetail,
  HeatmapRow,
  HealthHistory,
} from "../../api/types";
import { C, linkButton } from "../../app/theme";
import { HealthBadge } from "../../components/HealthBadge";
import { shortTime } from "../../components/heatText";
import { CellLines } from "./HeatTable";

type Props = { row: HeatmapRow; column: Heatmap["columns"][number]; onClose: () => void };

// A heatmap cell opened: each Registration's latest result, its check history, the input
// screen and a re-check (spec → 칸을 누르면 입력 화면이나 체크 이력으로).
export function CellDrawer({ row, column, onClose }: Props) {
  const cell = row.cells[String(column.systemId)];
  return (
    <Drawer open onClose={onClose} title={`${column.name} · ${row.displayName}`} width={460}>
      <Space orientation="vertical" size={16} style={{ width: "100%" }}>
        {cell?.detail.map((d) => (
          <Registration key={d.registrationId} detail={d} />
        ))}
      </Space>
    </Drawer>
  );
}

function Registration({ detail }: { detail: HeatmapDetail }) {
  const qc = useQueryClient();
  const [showHistory, setShowHistory] = useState(false);
  const rerun = useMutation({
    meta: { silent: true },
    mutationFn: () =>
      apiFetch<CheckResult>(`/health/${detail.registrationId}/run`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["heatmap"] });
      qc.invalidateQueries({ queryKey: ["health-history", detail.registrationId] });
    },
  });
  // Only a Registration under a check in use is checked (spec → 실행 대상).
  const checkable =
    !detail.noCheck && !["INCOMPLETE", "DONE", "DEACTIVATED"].includes(detail.state);

  return (
    <div
      data-testid="cell-reg"
      style={{ border: `1px solid ${C.line}`, borderRadius: 8, padding: "10px 12px" }}
    >
      <Space orientation="vertical" size={8} style={{ width: "100%" }}>
        <CellLines cell={{ state: detail.state, detail: [detail] }} />
        {detail.checkedAt && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            마지막 체크 {shortTime(detail.checkedAt)}
          </Typography.Text>
        )}
        <Space wrap>
          <Button size="small" onClick={() => setShowHistory((v) => !v)}>
            체크 이력
          </Button>
          <Link to={`/registrations/${detail.registrationId}`} style={linkButton()}>
            입력 화면
          </Link>
          <Button
            size="small"
            disabled={!checkable}
            loading={rerun.isPending}
            onClick={() => rerun.mutate()}
          >
            다시 체크
          </Button>
        </Space>
        {rerun.isSuccess && (
          <Typography.Text style={{ fontSize: 12 }}>
            다시 체크: {rerun.data.status} · {rerun.data.message}
          </Typography.Text>
        )}
        {rerun.isError && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            {rerun.error.message}
          </Typography.Text>
        )}
        {showHistory && <History regId={detail.registrationId} />}
      </Space>
    </div>
  );
}

function History({ regId }: { regId: number }) {
  const history = useQuery({
    queryKey: ["health-history", regId],
    queryFn: () => apiFetch<HealthHistory>(`/health/${regId}/history?limit=20`),
  });
  if (!history.data) return null;
  if (history.data.entries.length === 0) {
    return <Typography.Text type="secondary">체크 이력이 없습니다</Typography.Text>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
      {history.data.entries.map((e, i) => (
        <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="mono" style={{ color: C.muted }}>
            {shortTime(e.checkedAt)}
          </span>
          <HealthBadge status={e.status} />
          <span>{e.message}</span>
        </div>
      ))}
    </div>
  );
}
