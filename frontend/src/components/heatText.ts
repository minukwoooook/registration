import type { HeatState } from "../api/types";

// Heatmap states in priority order (spec → 칸 우선순위) with their legend names.
export const HEAT_LABEL: Record<HeatState, string> = {
  ERROR: "Error",
  WARNING: "Warning",
  INCOMPLETE: "Needs input",
  OK: "Healthy",
  DONE: "Support ended",
  DEACTIVATED: "Deactivated",
};

/** A check time as "MM-DD HH:MM". */
export const shortTime = (at: string) => `${at.slice(5, 10)} ${at.slice(11, 16)}`;
