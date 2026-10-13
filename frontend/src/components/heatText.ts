import type { HeatState } from "../api/types";

// Heatmap states in priority order (spec → 칸 우선순위) with their legend names.
export const HEAT_LABEL: Record<HeatState, string> = {
  ERROR: "오류",
  WARNING: "경고",
  INCOMPLETE: "입력 필요",
  OK: "정상",
  DONE: "지원 종료",
  DEACTIVATED: "비활성",
};

/** A check time as "MM-DD HH:MM". */
export const shortTime = (at: string) => `${at.slice(5, 10)} ${at.slice(11, 16)}`;
