import { Space, Tag } from "antd";
import type { CSSProperties } from "react";
import type { RegStatus } from "../api/types";

// Registration Status badge (screens.md → 공통 표시 규칙). Shape and text, not colour alone.
const LOOK: Record<RegStatus, { text: string; style: CSSProperties; color?: string }> = {
  IN_PROGRESS: { text: "지원 중", color: "blue", style: {} },
  INCOMPLETE: { text: "입력 필요", color: "orange", style: {} },
  DONE: { text: "완료", style: { background: "#f0f0f0", color: "#595959" } },
  DEACTIVATED: {
    text: "비활성",
    style: { borderStyle: "dashed", textDecoration: "line-through", color: "#8c8c8c" },
  },
};

type Props = { status: string; missingCount?: number };

export function StatusBadge({ status, missingCount = 0 }: Props) {
  const look = LOOK[status as RegStatus] ?? { text: status, style: {} };
  const text =
    status === "INCOMPLETE" && missingCount > 0 ? `${look.text} ${missingCount}` : look.text;
  return (
    <Space size={2}>
      <Tag color={look.color} style={look.style}>
        {text}
      </Tag>
      {status === "DONE" && missingCount > 0 && <Tag color="volcano">미완료 종료</Tag>}
    </Space>
  );
}
