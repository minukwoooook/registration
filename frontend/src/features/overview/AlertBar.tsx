import { Button, Card, Typography } from "antd";
import { useState, type CSSProperties } from "react";
import { Link } from "react-router";
import type { OverviewAlert } from "../../api/types";
import { C } from "../../app/theme";
import { dueText } from "../../components/recommendText";

const SHOWN = 5;

const chip = (look: CSSProperties): CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  height: 24,
  padding: "0 8px",
  borderRadius: 5,
  fontSize: 12,
  fontWeight: 500,
  whiteSpace: "nowrap",
  boxSizing: "border-box",
  ...look,
});
const DUE = chip({
  background: "#fff",
  border: `1.5px solid ${C.warn}`,
  color: C.incText,
  fontWeight: 700,
});
const OVERDUE = chip({
  background: "#fff",
  border: `1.5px solid ${C.required}`,
  color: C.required,
  fontWeight: 700,
});
const INCOMPLETE = chip({
  background: C.incBg,
  border: `1px solid ${C.incLine}`,
  color: C.incText,
});
const pill = (look: CSSProperties) => ({ ...chip(look), height: 22, borderRadius: 11 });

function target(a: OverviewAlert): string {
  if (a.kind === "INCOMPLETE") return `/registrations/${a.registrationId}`;
  const revision = a.revisionId != null ? `revision=${a.revisionId}&` : "";
  return `/projects/${a.projectId}/systems/new?${revision}system=${a.systemId}`;
}

function text(a: OverviewAlert): string {
  if (a.kind === "DUE_SOON") return `${a.label} ${dueText(a.daysLeft ?? 0)}`;
  const due = a.daysLeft != null ? ` · ${dueText(a.daysLeft)}` : "";
  return `${a.label} 입력 필요 ${a.missingCount}${due}`;
}

// The alert bar follows the team filter: "Project 알림" or "내 팀 Project 알림" (spec.md → 등록 현황
// 페이지, canvas F1). 입력 필요 → S5, 곧 등록 필요 → S4 with the System and Revision picked.
// One case never shows as both.
export function AlertBar({ alerts, team }: { alerts: OverviewAlert[]; team: "mine" | "all" }) {
  const [all, setAll] = useState(false);
  const count = (kind: string) => alerts.filter((a) => a.kind === kind).length;
  const shown = all ? alerts : alerts.slice(0, SHOWN);
  return (
    <Card size="small" styles={{ body: { padding: "10px 16px" } }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <b>{team === "mine" ? "내 팀 Project 알림" : "Project 알림"}</b>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <span style={pill({ background: C.incBg, border: `1px solid ${C.incLine}` })}>
            입력 필요
          </span>
          <b style={{ fontSize: 14 }}>{count("INCOMPLETE")}</b>
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <span style={pill({ border: `1.5px solid ${C.warn}`, color: C.incText })}>
            곧 등록 필요
          </span>
          <b style={{ fontSize: 14 }}>{count("DUE_SOON")}</b>
        </span>
        <Typography.Text type="secondary">|</Typography.Text>
        {alerts.length === 0 && (
          <Typography.Text type="secondary">처리할 알림이 없습니다</Typography.Text>
        )}
        {shown.map((a) => (
          <Link
            key={`${a.kind}-${a.projectId}-${a.revisionId}-${a.systemId}`}
            to={target(a)}
            style={a.kind === "INCOMPLETE" ? INCOMPLETE : (a.daysLeft ?? 0) < 0 ? OVERDUE : DUE}
          >
            <i aria-hidden style={{ fontStyle: "normal", fontSize: 11 }}>
              {a.kind === "INCOMPLETE" ? "◐" : "!"}
            </i>
            {text(a)}
          </Link>
        ))}
        {alerts.length > SHOWN && (
          <Button type="link" size="small" onClick={() => setAll(!all)}>
            {all ? "접기" : `모두 보기 (${alerts.length})`}
          </Button>
        )}
      </div>
    </Card>
  );
}
