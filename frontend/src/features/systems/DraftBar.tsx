import { Alert, Button, Modal, Popconfirm, Space, Typography } from "antd";
import { useState } from "react";
import type { Change, DraftWarning } from "../../api/types";
import { C } from "../../app/theme";
import { changeLabel, warningLabel } from "./labels";

type Props = {
  /** readonly: a published version is shown (no Draft) · draft: the Draft is being edited */
  mode: "readonly" | "draft";
  versionNo: number | null;
  /** Unsaved edits (Draft), or unsaved label/description edits (published version). */
  dirty: boolean;
  /** Saved Draft against the latest published version. */
  changes: Change[];
  /** Saved Draft notices that do not block publishing (LINK_SOURCE_OPTIONAL). */
  warnings?: DraftWarning[];
  /** Why the last save or publish failed; `go` takes the ADMIN to the place to fix it. */
  errors: { text: string; go?: () => void }[];
  busy: boolean;
  onStartEdit: () => void;
  onSaveDisplay: () => void;
  onSave: () => void;
  onDiscard: () => void;
  onPublish: () => void;
};

/** Draft warnings under the changes (변경 요약 and the publish result). */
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

// The Draft bar on top of S8 (screens.md → S8 System 편집).
export function DraftBar(p: Props) {
  const [showChanges, setShowChanges] = useState(false);
  const warnings = p.warnings ?? [];

  if (p.mode === "readonly") {
    return (
      <Space wrap>
        <Typography.Text>
          {p.versionNo != null ? `v${p.versionNo} · 읽기 전용` : "읽기 전용"}
        </Typography.Text>
        <Typography.Text type="secondary">
          라벨·설명·이름·Item 입력 안내는 바로 고칠 수 있고, 그 밖의 변경은 Draft에서 합니다.
        </Typography.Text>
        {p.dirty && (
          <Button type="primary" loading={p.busy} onClick={p.onSaveDisplay}>
            표시 정보 저장
          </Button>
        )}
        <Button onClick={p.onStartEdit} loading={p.busy}>
          편집 시작
        </Button>
      </Space>
    );
  }

  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          padding: "10px 14px",
          background: C.draftBg,
          border: `1px solid ${C.incLine}`,
          borderRadius: 8,
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            height: 22,
            padding: "0 8px",
            borderRadius: 11,
            fontSize: 12,
            fontWeight: 500,
            background: C.incBg,
            color: C.incText,
            border: `1px solid ${C.incLine}`,
          }}
        >
          Draft
        </span>
        <span>{p.versionNo != null ? `발행된 v${p.versionNo} 기준으로 편집 중` : "편집 중"}</span>
        {p.dirty ? <b style={{ color: C.incText }}>저장 안 됨</b> : <span>저장됨</span>}
        <span>변경 {p.changes.length}건</span>
        {warnings.length > 0 && <b style={{ color: C.incText }}>{`경고 ${warnings.length}건`}</b>}
        <span style={{ flexGrow: 1 }} />
        <Button size="small" type="primary" loading={p.busy} onClick={p.onSave}>
          저장
        </Button>
        <Button size="small" onClick={() => setShowChanges(true)}>
          변경 요약
        </Button>
        <Popconfirm
          title="Draft를 폐기할까요?"
          description="Draft에서 새로 만든 Section·Input도 함께 지워집니다."
          okText="폐기"
          cancelText="취소"
          onConfirm={p.onDiscard}
        >
          <Button size="small" danger>
            Draft 폐기
          </Button>
        </Popconfirm>
        <Button size="small" onClick={p.onPublish} loading={p.busy}>
          버전 발행
        </Button>
      </div>
      {p.errors.length > 0 && (
        <Alert
          type="error"
          showIcon
          message="저장하지 못했습니다"
          description={
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {p.errors.map((e) => (
                <li key={e.text}>
                  {e.go ? (
                    <Button type="link" size="small" style={{ padding: 0 }} onClick={e.go}>
                      {e.text}
                    </Button>
                  ) : (
                    e.text
                  )}
                </li>
              ))}
            </ul>
          }
        />
      )}
      <Modal
        open={showChanges}
        title="변경 요약 (최신 발행 버전 대비, 저장된 Draft 기준)"
        footer={null}
        onCancel={() => setShowChanges(false)}
      >
        {p.changes.length === 0 ? (
          <Typography.Text type="secondary">변경 없음</Typography.Text>
        ) : (
          <ul>
            {p.changes.map((c) => (
              <li key={changeLabel(c)}>{changeLabel(c)}</li>
            ))}
          </ul>
        )}
        <WarningList warnings={warnings} />
      </Modal>
    </Space>
  );
}
