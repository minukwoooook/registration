// The head of an S8 operations tab: title, one-line description and a grey note on how it is
// saved (screens.md → S8 탭 표, P9zx).
import { Tag, Typography } from "antd";
import { C } from "../../app/theme";

export function TabIntro({ title, desc, note }: { title: string; desc: string; note?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div>
        <Typography.Title level={2} style={{ fontSize: 16, margin: 0 }}>
          {title}
        </Typography.Title>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {desc}
        </Typography.Text>
      </div>
      {note && (
        <div
          style={{
            padding: "8px 12px",
            borderRadius: 7,
            background: C.headBg,
            border: `1px solid ${C.line}`,
            fontSize: 12,
            color: C.muted,
          }}
        >
          {note}
        </div>
      )}
    </div>
  );
}

/** What is saved, apart from an unsaved choice beside it. */
export function SavedUseTag({ use }: { use: boolean }) {
  return (
    <Tag variant="filled" className="reg-nowrap">
      {`저장된 설정 · ${use ? "사용" : "사용 안 함"}`}
    </Tag>
  );
}
