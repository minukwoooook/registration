import { Popover } from "antd";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { FormPredecessor } from "../api/types";
import { C, STATE } from "../app/theme";
import { StatusBadge } from "./StatusBadge";

const CHIP: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  height: 22,
  padding: "0 8px",
  borderRadius: 11,
  fontSize: 12,
  background: "#fff",
  whiteSpace: "nowrap",
};

const UNAVAILABLE: Record<string, string> = { NOT_PUBLISHED: "미발행", NOT_IN_USE: "사용 중지" };

const addPath = (projectId: number, systemId: number, revisionId: number | null) =>
  `/projects/${projectId}/systems/new?${revisionId != null ? `revision=${revisionId}&` : ""}system=${systemId}`;

// "선행 시스템: TraceX [입력 완료] DVFS [+ 추가]" in the S5 header and the S4 input step
// (screens.md → S5 선행 배지). A registered predecessor links to its input screen; a missing one
// to S4 with it picked (only `addable`: not in the S4 input step); "값 필요 N" marks one whose
// status looks fine while this Registration still waits on its values. A PR predecessor of a P
// System is counted over the Project's Revisions (spec.md → PR 선행 → P 후행).
export function PredecessorBadges({
  predecessors,
  waiting = {},
  projectId,
  revisionId,
  addable = true,
}: {
  predecessors: FormPredecessor[];
  waiting?: Record<number, number>;
  projectId: number;
  revisionId: number | null;
  addable?: boolean;
}) {
  if (predecessors.length === 0) return null;
  const add = (systemId: number, rev: number | null) =>
    addable ? (
      <Link
        to={addPath(projectId, systemId, rev)}
        style={{ ...CHIP, color: C.primary, border: `1px dashed ${C.primaryDashed}` }}
      >
        + 추가
      </Link>
    ) : (
      <span style={{ ...CHIP, background: STATE.off.bg, color: STATE.off.fg }}>추가 전</span>
    );
  const name = (p: FormPredecessor) => <span title={p.description ?? undefined}>{p.name}</span>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <span style={{ color: C.muted }}>선행 시스템:</span>
      {predecessors.map((p) => {
        if (!p.available)
          return (
            <span key={p.systemId} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              {name(p)}
              <span style={{ ...CHIP, color: C.muted, border: `1px solid ${C.line}` }}>
                {`등록할 수 없음(${UNAVAILABLE[p.unavailableReason ?? ""] ?? "사용 중지"})`}
              </span>
            </span>
          );
        if (p.revisions) {
          const done = p.revisions.filter((r) => r.registrationId != null).length;
          const list = (
            <div style={{ display: "grid", gridTemplateColumns: "auto auto", gap: "6px 12px" }}>
              {p.revisions.map((r) =>
                r.registrationId != null ? (
                  <Link
                    key={r.revisionId}
                    to={`/registrations/${r.registrationId}`}
                    style={{ display: "contents", color: C.text }}
                  >
                    <span>{r.revisionName}</span>
                    <StatusBadge status={r.status!} />
                  </Link>
                ) : (
                  <span key={r.revisionId} style={{ display: "contents" }}>
                    <span>{r.revisionName}</span>
                    {add(p.systemId, r.revisionId)}
                  </span>
                ),
              )}
            </div>
          );
          return (
            <span key={p.systemId} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              {name(p)}
              <Popover content={list} title={`${p.name} (Revision별)`} trigger="click">
                <button
                  type="button"
                  style={{
                    ...CHIP,
                    cursor: "pointer",
                    color: done < p.revisions.length ? C.incText : C.text,
                    border: `1px solid ${done < p.revisions.length ? C.warn : C.line}`,
                  }}
                >
                  {`${done}/${p.revisions.length} 등록 ▾`}
                </button>
              </Popover>
            </span>
          );
        }
        if (p.registrationId == null)
          return (
            <span key={p.systemId} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              {name(p)}
              {add(p.systemId, p.scope === "PR" ? revisionId : null)}
            </span>
          );
        return (
          <Link
            key={p.systemId}
            to={`/registrations/${p.registrationId}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 4, color: C.text }}
          >
            {name(p)}
            <StatusBadge status={p.status!} />
            {waiting[p.systemId] > 0 && (
              <span
                title={`이 등록이 기다리는 값 ${waiting[p.systemId]}칸`}
                style={{ ...CHIP, color: C.incText, border: `1.5px dashed ${C.warn}` }}
              >
                {`값 필요 ${waiting[p.systemId]}`}
              </span>
            )}
          </Link>
        );
      })}
    </span>
  );
}
