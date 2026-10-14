import { Link } from "react-router";
import type { FormPredecessor } from "../api/types";
import { C } from "../app/theme";
import { StatusBadge } from "./StatusBadge";

// "선행 TraceX [입력 완료] DVFS [추가 전]" in the S5 header and the S4 input step (spec.md → 선행
// System 순차 등록 4). A registered predecessor links to its input screen; "값 필요 N" marks one
// whose status looks fine while this Registration still waits on its values.
export function PredecessorBadges({
  predecessors,
  waiting = {},
}: {
  predecessors: FormPredecessor[];
  waiting?: Record<number, number>;
}) {
  if (predecessors.length === 0) return null;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <span style={{ color: C.muted }}>선행</span>
      {predecessors.map((p) =>
        p.registrationId != null ? (
          <Link
            key={p.systemId}
            to={`/registrations/${p.registrationId}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 4, color: C.text }}
          >
            {p.name}
            <StatusBadge status={p.status!} />
            {waiting[p.systemId] > 0 && (
              <span
                title={`이 등록이 기다리는 값 ${waiting[p.systemId]}칸`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  height: 22,
                  padding: "0 8px",
                  borderRadius: 11,
                  fontSize: 12,
                  background: "#fff",
                  color: C.incText,
                  border: `1.5px dashed ${C.warn}`,
                }}
              >
                {`값 필요 ${waiting[p.systemId]}`}
              </span>
            )}
          </Link>
        ) : (
          <span key={p.systemId} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {p.name}
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                height: 22,
                padding: "0 8px",
                borderRadius: 11,
                fontSize: 12,
                background: "#fff",
                color: C.primary,
                border: `1px dashed ${C.primaryDashed}`,
              }}
            >
              추가 전
            </span>
          </span>
        ),
      )}
    </span>
  );
}
