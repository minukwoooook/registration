import type { RegStatus } from "../api/types";

// The words each Registration Status shows as (screens.md → 공통 표시 규칙).
export const STATUS_TEXT: Record<RegStatus, string> = {
  IN_PROGRESS: "Registered",
  INCOMPLETE: "Needs input",
  DONE: "Support ended",
  DEACTIVATED: "Deactivated",
};

export const statusText = (status: string) => STATUS_TEXT[status as RegStatus] ?? status;
