import type { CSSProperties } from "react";
import type { RegStatus } from "../api/types";
import { C } from "../app/theme";
import { STATUS_TEXT } from "./statusText";

// Registration Status badge (screens.md → 공통 표시 규칙). Shape and text, not colour alone.
const LOOK: Record<RegStatus, { text: string; mark: string; style: CSSProperties }> = {
  IN_PROGRESS: {
    text: STATUS_TEXT.IN_PROGRESS,
    mark: "●",
    style: { background: C.primary, borderColor: C.primary, color: "#fff" },
  },
  INCOMPLETE: {
    text: STATUS_TEXT.INCOMPLETE,
    mark: "◐",
    style: { background: C.incBg, borderColor: C.incLine, color: C.incText },
  },
  DONE: {
    text: STATUS_TEXT.DONE,
    mark: "■",
    style: { background: C.doneBg, borderColor: C.doneBg, color: C.doneText },
  },
  DEACTIVATED: {
    text: STATUS_TEXT.DEACTIVATED,
    mark: "○",
    style: {
      background: "#fff",
      border: `1px dashed ${C.offLine}`,
      color: C.muted,
      textDecoration: "line-through",
    },
  },
};

const BASE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  height: 22,
  padding: "0 8px",
  fontSize: 12,
  fontWeight: 500,
  whiteSpace: "nowrap",
  boxSizing: "border-box",
  border: "1px solid transparent",
};

type Props = {
  status: string;
  missingCount?: number;
  /** Hub chip: the System name with a shape mark (●/◐) in a squarer box. */
  name?: string;
  chip?: boolean;
};

export function StatusBadge({ status, missingCount = 0, name, chip = false }: Props) {
  const look = LOOK[status as RegStatus] ?? { text: status, mark: "", style: {} };
  const text =
    status === "INCOMPLETE" && missingCount > 0 ? `${look.text} ${missingCount}` : look.text;
  const shape: CSSProperties = chip ? { height: 24, borderRadius: 5 } : { borderRadius: 11 };
  return (
    <span style={{ display: "inline-flex", gap: 4 }}>
      <span data-status={status} style={{ ...BASE, ...shape, ...look.style }}>
        {chip && (
          <i aria-hidden style={{ fontStyle: "normal", fontSize: 11 }}>
            {look.mark}
          </i>
        )}
        {chip && <span>{name}</span>}
        {chip ? (status === "IN_PROGRESS" ? "" : ` ${text}`) : text}
      </span>
      {status === "DONE" && missingCount > 0 && (
        <span
          style={{
            ...BASE,
            ...shape,
            background: "#fff",
            border: `1.5px solid ${C.warn}`,
            color: C.incText,
            fontWeight: 700,
          }}
        >
          미완료 종료
        </span>
      )}
    </span>
  );
}
