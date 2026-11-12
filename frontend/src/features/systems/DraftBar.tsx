import { CheckCircleOutlined, ClockCircleOutlined } from "@ant-design/icons";
import { Alert, Button, Popconfirm, Space } from "antd";
import type { DraftWarning } from "../../api/types";
import { C } from "../../app/theme";
import { warningLabel } from "./labels";

type Props = {
  /** readonly: a published version is shown (no Draft) · draft: the Draft is being edited */
  mode: "readonly" | "draft";
  versionNo: number | null;
  /** Unsaved edits (Draft), or unsaved label/description edits (published version). */
  dirty: boolean;
  /** HH:mm of the last Draft save made on this screen (the API keeps no save time). */
  savedAt?: string | null;
  /** Saved Draft notices that do not block publishing (LINK_SOURCE_OPTIONAL). */
  warnings?: DraftWarning[];
  /** Why the last save or publish failed; `go` takes the ADMIN to the place to fix it and
   * `title` is the tooltip with the Key and attribute. */
  errors: { text: string; title?: string; go?: () => void }[];
  errorTitle?: string;
  busy: boolean;
  onStartEdit: () => void;
  onSaveDisplay: () => void;
  onSave: () => void;
  onDiscard: () => void;
  onReview: () => void;
};

/** Draft warnings under the changes (the review dialog and the publish result). */
export function WarningList({ warnings }: { warnings: DraftWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <Alert
      type="warning"
      showIcon
      message={`경고 ${warnings.length}건 · 발행은 막지 않습니다`}
      description={
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {warnings.map((w) => (
            <li key={warningLabel(w)}>{warningLabel(w)}</li>
          ))}
        </ul>
      }
    />
  );
}

const BOX: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  flexWrap: "wrap",
  padding: "10px 14px",
  borderRadius: 8,
  fontSize: 12,
};

const tag = (style: React.CSSProperties): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  height: 22,
  padding: "0 8px",
  borderRadius: 11,
  fontSize: 12,
  fontWeight: 500,
  whiteSpace: "nowrap",
  ...style,
});

// The Draft bar on top of S8 → 입력 정의 (screens.md → 입력 정의 편집기 → Draft 줄).
export function DraftBar(p: Props) {
  const warnings = p.warnings ?? [];

  if (p.mode === "readonly") {
    return (
      <div style={{ ...BOX, background: C.headBg, border: `1px solid ${C.line}` }}>
        <span style={tag({ background: "#fff", border: `1px solid ${C.line}`, color: C.text })}>
          {p.versionNo != null ? `v${p.versionNo} · 발행됨` : "발행됨"}
        </span>
        <span style={{ color: C.muted }}>
          라벨·설명·이름·Item 입력 안내는 바로 고칠 수 있고, 그 밖의 변경은 Draft에서 합니다.
        </span>
        <span style={{ flexGrow: 1 }} />
        {p.dirty && (
          <Button type="primary" loading={p.busy} onClick={p.onSaveDisplay}>
            표시 정보 저장
          </Button>
        )}
        <Button onClick={p.onStartEdit} loading={p.busy}>
          편집 시작
        </Button>
      </div>
    );
  }

  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <div style={{ ...BOX, background: C.draftBg, border: `1px solid ${C.incLine}` }}>
        <span
          style={tag({
            background: C.incBg,
            color: C.incText,
            border: `1px solid ${C.incLine}`,
          })}
        >
          Draft
        </span>
        {p.versionNo != null && <span style={{ color: C.muted }}>{`v${p.versionNo} 기준`}</span>}
        <span>저장해도 사용자에게 공개되지 않습니다</span>
        {p.dirty ? (
          <span style={{ color: C.incText }}>
            <ClockCircleOutlined /> 저장하지 않은 변경
          </span>
        ) : (
          <span style={{ color: C.muted }}>
            <CheckCircleOutlined /> {p.savedAt ? `Draft 저장됨 · ${p.savedAt}` : "Draft 저장됨"}
          </span>
        )}
        {warnings.length > 0 && <b style={{ color: C.incText }}>{`경고 ${warnings.length}건`}</b>}
        <span style={{ flexGrow: 1 }} />
        <Popconfirm
          title="Draft를 폐기할까요?"
          description="Draft에서 새로 만든 Section·Input도 함께 지워집니다."
          okText="폐기"
          cancelText="취소"
          onConfirm={p.onDiscard}
        >
          <Button type="text">Draft 폐기</Button>
        </Popconfirm>
        <Button loading={p.busy} onClick={p.onSave}>
          Draft 저장
        </Button>
        <Button type="primary" onClick={p.onReview} disabled={p.busy}>
          발행 전 검토 →
        </Button>
      </div>
      {p.errors.length > 0 && (
        <Alert
          type="error"
          showIcon
          message={p.errorTitle ?? "저장하지 못했습니다"}
          description={
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {p.errors.map((e) => (
                <li key={e.text}>
                  {e.go ? (
                    <Button
                      type="link"
                      size="small"
                      style={{ padding: 0 }}
                      title={e.title}
                      onClick={e.go}
                    >
                      {e.text}
                    </Button>
                  ) : (
                    <span title={e.title}>{e.text}</span>
                  )}
                </li>
              ))}
            </ul>
          }
        />
      )}
    </Space>
  );
}
