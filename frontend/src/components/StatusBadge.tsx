import type { CSSProperties } from "react";
import type { RegStatus } from "../api/types";
import { STATE } from "../app/theme";
import { STATUS_TEXT } from "./statusText";

// Registration Status badge (screens.md → 공통 표시 규칙): pale background, dot and name.
const LOOK: Record<RegStatus, { bg: string; fg: string; extra?: CSSProperties }> = {
  IN_PROGRESS: STATE.progress,
  INCOMPLETE: STATE.need,
  DONE: STATE.end,
  DEACTIVATED: { ...STATE.off, extra: { textDecoration: "line-through" } },
};

const BASE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "4px 8px",
  borderRadius: 5,
  fontSize: 11,
  lineHeight: "14px",
  whiteSpace: "nowrap",
  border: "1px solid transparent",
};

const dot: CSSProperties = {
  width: 5,
  height: 5,
  borderRadius: "50%",
  background: "currentColor",
  flex: "none",
};

type Props = {
  status: string;
  missingCount?: number;
  /** Hub chip: the System name, then the status unless it is 등록 완료. */
  name?: string;
  chip?: boolean;
};

export function StatusBadge({ status, missingCount = 0, name, chip = false }: Props) {
  const look = LOOK[status as RegStatus];
  const text0 = STATUS_TEXT[status as RegStatus] ?? status;
  const text = status === "INCOMPLETE" && missingCount > 0 ? `${text0} ${missingCount}` : text0;
  const colours: CSSProperties = look
    ? { background: look.bg, color: look.fg, ...look.extra }
    : { background: STATE.off.bg, color: STATE.off.fg };
  return (
    <span style={{ display: "inline-flex", gap: 4 }}>
      <span data-status={status} style={{ ...BASE, ...colours }}>
        <i aria-hidden style={dot} />
        {chip ? (
          <span>
            {name}
            {status === "IN_PROGRESS" ? "" : ` ${text}`}
          </span>
        ) : (
          text
        )}
      </span>
      {status === "DONE" && missingCount > 0 && (
        <span
          style={{
            ...BASE,
            background: STATE.attention.bg,
            color: STATE.attention.fg,
            fontWeight: 600,
          }}
        >
          Ended incomplete
        </span>
      )}
    </span>
  );
}
