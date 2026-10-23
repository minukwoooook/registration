import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { Reason } from "../api/types";
import { C, STATE } from "../app/theme";
import { dueText, reasonText } from "./recommendText";

const BASE: CSSProperties = {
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
  background: "#fff",
};

type Props = {
  /** The System name (hub chips); without it the chip says "추가" (a matrix cell). */
  name?: string;
  reasons: Reason[];
  daysLeft?: number | null;
  to: string;
  /** A target chip (S3 추천 카드): its accessible name. The chip then shows only `name` (with
   * `!` when due); the reasons are shown beside it, and `tip` on hover. */
  label?: string;
  tip?: string;
};

// A 추가 필요 cell of S1 (ui/style.md → 상태 표시): a missing predecessor is an orange outline with
// the reason, a due alarm "추가 필요 D-N" (bold orange) / "기한 지남 D+N" (bold red).
export function RecommendChip({ name, reasons, daysLeft, to, label, tip }: Props) {
  const alarm = reasons.find((r) => r.kind === "ALARM_DUE");
  const due = daysLeft == null ? "none" : daysLeft < 0 ? "overdue" : "soon";
  const look: CSSProperties =
    due === "none"
      ? { border: `1px solid ${STATE.need.fg}`, color: STATE.need.fg }
      : {
          border: `1.5px solid ${due === "overdue" ? C.required : STATE.need.fg}`,
          color: due === "overdue" ? C.required : STATE.need.fg,
          fontWeight: 700,
        };
  const text = label
    ? name
    : due !== "none" && alarm
      ? `${name ?? "추가"} ${alarm.milestone} ${dueText(daysLeft!)}`
      : `${name ?? "추가"}${reasons[0] ? ` ${reasonText(reasons[0])}` : ""}`;
  const all = reasons.map(reasonText).join(", ");
  return (
    <Link
      to={to}
      data-due={due}
      aria-label={label ?? `${name ? `${name} ` : ""}추천: ${all}`}
      title={tip ?? all}
      style={{ ...BASE, ...look }}
    >
      <i aria-hidden style={{ fontStyle: "normal", fontSize: 11 }}>
        {due === "none" ? "+" : "!"}
      </i>
      {text}
    </Link>
  );
}
