import type { RegStatus } from "../api/types";

// The words each Registration Status shows as (screens.md → 공통 표시 규칙).
export const STATUS_TEXT: Record<RegStatus, string> = {
  IN_PROGRESS: "등록 완료",
  INCOMPLETE: "입력 필요",
  DONE: "지원 종료",
  DEACTIVATED: "비활성",
};

export const statusText = (status: string) => STATUS_TEXT[status as RegStatus] ?? status;
