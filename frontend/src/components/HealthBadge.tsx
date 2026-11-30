import type { CSSProperties } from "react";
import type { HeatState } from "../api/types";
import { STATE } from "../app/theme";
import { HEAT_LABEL } from "./heatText";

/** Heatmap state → its look (screens.md → 공통 표시 규칙); null = unregistered. */
const HEAT_LOOK: Record<HeatState, { bg: string; fg: string }> = {
  ERROR: STATE.error,
  WARNING: STATE.warn,
  INCOMPLETE: STATE.need,
  OK: STATE.ok,
  DONE: STATE.end,
  DEACTIVATED: STATE.off,
};
const look = (state: HeatState | null) => (state ? HEAT_LOOK[state] : STATE.off);
const label = (state: HeatState | null) => (state ? HEAT_LABEL[state] : "Not added");

/** The coloured dot of a heatmap state (legend, summary). */
export function HeatSquare({ state }: { state: HeatState | null }) {
  return (
    <span
      role="img"
      aria-label={label(state)}
      style={{
        display: "inline-block",
        width: 6,
        height: 6,
        borderRadius: "50%",
        verticalAlign: "middle",
        background: look(state).fg,
      }}
    />
  );
}

const badgeBase: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 5,
  padding: "5px 8px",
  borderRadius: 5,
  fontSize: 10,
  lineHeight: "12px",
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

/** A heatmap state as dot + name on its pale background (ui/style.md → 히트맵). */
export function HeatBadge({ state, style }: { state: HeatState | null; style?: CSSProperties }) {
  const { bg, fg } = look(state);
  return (
    <span data-heat={state ?? "NONE"} style={{ ...badgeBase, background: bg, color: fg, ...style }}>
      <i aria-hidden style={dot} />
      {label(state)}
    </span>
  );
}

const RESULT: Record<string, { bg: string; fg: string }> = {
  OK: STATE.ok,
  WARN: STATE.warn,
  FAIL: STATE.error,
};

/** A Health Check result (OK / WARN / FAIL). */
export function HealthBadge({ status }: { status: string }) {
  const { bg, fg } = RESULT[status] ?? STATE.off;
  return (
    <span style={{ ...badgeBase, fontSize: 11, fontWeight: 600, background: bg, color: fg }}>
      <i aria-hidden style={dot} />
      {status}
    </span>
  );
}
