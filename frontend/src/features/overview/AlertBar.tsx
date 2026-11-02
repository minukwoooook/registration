import { ClockCircleOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { useState, type CSSProperties } from "react";
import { Link } from "react-router";
import type { OverviewAlert } from "../../api/types";
import { C, STATE } from "../../app/theme";
import { Notice } from "../../components/Page";
import { dueText } from "../../components/recommendText";

const SHOWN = 5;

const chip = (look: CSSProperties): CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  height: 22,
  padding: "0 8px",
  borderRadius: 5,
  fontSize: 11,
  fontWeight: 500,
  whiteSpace: "nowrap",
  boxSizing: "border-box",
  border: "1px solid transparent",
  ...look,
});
const DUE = chip({
  background: "#fff",
  border: `1px solid ${STATE.need.fg}`,
  color: STATE.need.fg,
  fontWeight: 600,
});
const OVERDUE = chip({
  background: "#fff",
  border: `1px solid ${STATE.error.fg}`,
  color: STATE.error.fg,
  fontWeight: 600,
});
const INCOMPLETE = chip({ background: STATE.need.bg, color: STATE.need.fg });

function target(a: OverviewAlert): string {
  if (a.kind === "INCOMPLETE") return `/registrations/${a.registrationId}`;
  const revision = a.revisionId != null ? `revision=${a.revisionId}&` : "";
  return `/projects/${a.projectId}/systems/new?${revision}system=${a.systemId}`;
}

function text(a: OverviewAlert): string {
  if (a.kind === "DUE_SOON") return `${a.label} ${dueText(a.daysLeft ?? 0)}`;
  if (a.kind === "MISSING_PREDECESSOR")
    return `${a.label} · ${a.successors.join(", ")}의 선행 시스템`;
  const due = a.daysLeft != null ? ` · ${dueText(a.daysLeft)}` : "";
  return `${a.label} 입력 필요 ${a.missingCount}${due}`;
}

// The alert bar follows the team, group and System filters; `scope` names the ones set, in grey
// after "Project 알림" (spec.md → Project System 현황 페이지, ADR-0030). Only what the table cannot show: dated items (alarm due) first, then missing
// predecessors, in the server's order. 입력 필요 → S5, 추가 필요 → S4 with the System and Revision
// picked. One case never shows as both; the counts live in the summary panel.
export function AlertBar({ alerts, scope }: { alerts: OverviewAlert[]; scope: string[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? alerts : alerts.slice(0, SHOWN);
  return (
    <Notice tone="warn" icon={<ClockCircleOutlined />}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span>
          <b>Project 알림</b>
          {scope.length > 0 && (
            <span style={{ color: C.muted, marginLeft: 6 }}>{`· ${scope.join(" · ")}`}</span>
          )}
        </span>
        {alerts.length === 0 && <span>처리할 알림이 없습니다</span>}
        {shown.map((a) => (
          <Link
            key={`${a.kind}-${a.projectId}-${a.revisionId}-${a.systemId}`}
            to={target(a)}
            style={a.kind === "INCOMPLETE" ? INCOMPLETE : (a.daysLeft ?? 0) < 0 ? OVERDUE : DUE}
          >
            {text(a)}
          </Link>
        ))}
        {alerts.length > SHOWN && (
          <Button
            type="link"
            size="small"
            style={{ color: "inherit", fontSize: 12 }}
            onClick={() => setAll(!all)}
          >
            {all ? "접기" : `모두 보기 (${alerts.length})`}
          </Button>
        )}
      </div>
    </Notice>
  );
}
