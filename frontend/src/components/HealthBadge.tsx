import type { CSSProperties } from "react";
import type { HeatState } from "../api/types";
import { C } from "../app/theme";
import { HEAT_LABEL } from "./heatText";

const SQUARE: Record<HeatState, CSSProperties> = {
  ERROR: { background: C.heatError },
  WARNING: { background: C.heatWarn },
  INCOMPLETE: { background: "#fff", border: `2px solid ${C.heatInc}` },
  OK: { background: C.heatOk },
  DONE: { background: C.heatDone },
  DEACTIVATED: { background: C.heatOff },
};

/** The small square of a heatmap cell (canvas S6 `.q`); null = unregistered (a dot). */
export function HeatSquare({ state }: { state: HeatState | null }) {
  const style: CSSProperties = state
    ? { width: 14, height: 14, borderRadius: 3, ...SQUARE[state] }
    : { width: 4, height: 4, borderRadius: 2, background: C.heatNone };
  return (
    <span
      role="img"
      aria-label={state ? HEAT_LABEL[state] : "미등록"}
      style={{
        display: "inline-block",
        boxSizing: "border-box",
        verticalAlign: "middle",
        ...style,
      }}
    />
  );
}

const BADGE: Record<string, CSSProperties> = {
  OK: { background: C.heatOk, color: "#fff" },
  WARN: { background: C.heatWarn, color: C.text },
  FAIL: { background: C.heatError, color: "#fff" },
};

/** A Health Check result (OK / WARN / FAIL). */
export function HealthBadge({ status }: { status: string }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 20,
        padding: "0 8px",
        borderRadius: 10,
        fontSize: 12,
        fontWeight: 600,
        ...BADGE[status],
      }}
    >
      {status}
    </span>
  );
}
