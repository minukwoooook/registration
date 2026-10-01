import { Link } from "react-router";
import type { FormPredecessor } from "../api/types";
import { C } from "../app/theme";
import { StatusBadge } from "./StatusBadge";

// "선행 TraceX [지원 중] DVFS [미등록]" in the S5 header and the S4 input step (spec.md → 선행
// System 순차 등록 4). A registered predecessor links to its input screen.
export function PredecessorBadges({ predecessors }: { predecessors: FormPredecessor[] }) {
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
              미등록
            </span>
          </span>
        ),
      )}
    </span>
  );
}
