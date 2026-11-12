// 발행 전 검토 (screens.md → 입력 정의 편집기 → 발행 전 검토 대화상자, style.md → S8 Draft 줄 ·
// 안내 상자 · 검토 대화상자). Opening it neither saves nor publishes; it shows the current
// edits. [vN 발행하기] is the existing save → publish.
import { Alert, Button, Modal, Tag } from "antd";
import type { ReactNode } from "react";
import type { Scope, SystemInfo } from "../../api/types";
import { C, STATE } from "../../app/theme";

export type ReviewInput = {
  uid: string;
  name: string;
  required: boolean;
  /** `<타입> · <Group 이름 또는 별도 Group 없음>` */
  kind: string;
  summary?: string;
};

export type PublishReviewProps = {
  open: boolean;
  /** The version this publish makes. */
  versionNo: number;
  /** No version published yet. */
  first: boolean;
  system: Pick<SystemInfo, "systemName" | "systemCode" | "scope" | "owners">;
  inputs: ReviewInput[];
  problems: { uid: string; name: string; text: string }[];
  emptyGroups: string[];
  basicDirty: boolean;
  draftDirty: boolean;
  /** Changes and warnings of the last save, in words. */
  changes: string[];
  warnings: string[];
  queries: number;
  actions: number;
  publishing: boolean;
  onClose: () => void;
  onPublish: () => void;
  onEditBasic: () => void;
  onEditInput: (uid: string) => void;
  onEditForm: () => void;
};

const SCOPE: Record<Scope, string> = { P: "Project마다 한 번 · P", PR: "Revision마다 각각 · PR" };

function Box({
  tone,
  title,
  children,
}: {
  tone: "need" | "ok";
  title: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        padding: "10px 14px",
        borderRadius: 7,
        background: STATE[tone].bg,
        color: STATE[tone].fg,
        fontSize: 12,
      }}
    >
      <div style={{ fontWeight: 600 }}>{title}</div>
      <div>{children}</div>
    </div>
  );
}

function Part({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      style={{ border: `1px solid ${C.line}`, borderRadius: 8, background: "#fff" }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          padding: "8px 12px",
          borderBottom: `1px solid ${C.line}`,
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 600, flexGrow: 1 }}>{title}</span>
        {action}
      </div>
      <div style={{ padding: "4px 12px" }}>{children}</div>
    </section>
  );
}

const ROW: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "8px 0",
  borderBottom: `1px solid ${C.line}`,
};
const SUB: React.CSSProperties = { fontSize: 11, color: C.muted };

export function PublishReview(p: PublishReviewProps) {
  const v = `v${p.versionNo}`;
  const required = p.inputs.filter((i) => i.required).length;
  return (
    <Modal
      open={p.open}
      title="발행 전 검토"
      width={880}
      onCancel={p.onClose}
      footer={[
        <Button key="close" onClick={p.onClose}>
          계속 작성
        </Button>,
        <Button key="publish" type="primary" loading={p.publishing} onClick={p.onPublish}>
          {`${v} 발행하기`}
        </Button>,
      ]}
    >
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>이 내용으로 폼을 발행할까요?</div>
        <div style={SUB}>
          {p.first
            ? "현재 작성한 내용을 기준으로 검토합니다. 발행하면 사용자가 이 System을 사용할 수 있어요."
            : "현재 작성한 내용을 기준으로 검토합니다. 발행하면 새 Registration부터 이 버전을 따릅니다. 기존 Registration은 버전 · 일괄 적용 탭에서 옮길 수 있습니다."}
        </div>
      </div>
      <div className="reg-review-body">
        <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ flexGrow: 1 }}>
              {p.problems.length > 0 ? (
                <Box tone="need" title={`${p.problems.length}가지 설정을 먼저 확인해 주세요`}>
                  아래 &apos;수정하기&apos;를 누르면 필요한 설정으로 이동합니다.
                </Box>
              ) : (
                <Box
                  tone="ok"
                  title={p.first ? "첫 버전으로 발행할 수 있어요" : `${v}으로 발행할 수 있어요`}
                >
                  Input 이름과 선택지, 필수 입력 여부를 마지막으로 확인하세요.
                </Box>
              )}
            </div>
            <Tag variant="filled">{v}</Tag>
          </div>
          {p.problems.length > 0 && (
            <div>
              {p.problems.map((x, n) => (
                <div key={`${x.uid}-${n}`} style={ROW}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{x.name}</span>
                  <span style={{ fontSize: 12, flexGrow: 1 }}>{x.text}</span>
                  <Button type="link" size="small" onClick={() => p.onEditInput(x.uid)}>
                    수정하기 ›
                  </Button>
                </div>
              ))}
            </div>
          )}
          {p.basicDirty && (
            <Alert
              type="info"
              showIcon
              message="기본 정보 탭의 변경은 따로 저장합니다. 발행에는 포함되지 않습니다."
            />
          )}
          {p.emptyGroups.length > 0 && (
            <Alert
              type="warning"
              showIcon
              message={`Input이 없는 Group ${p.emptyGroups.length}개`}
              description={`${p.emptyGroups.join(", ")} · 저장되지 않으며 발행한 폼에 나타나지 않습니다.`}
            />
          )}
          <Part
            title="System 기본 정보"
            action={
              <Button type="link" size="small" onClick={p.onEditBasic}>
                수정
              </Button>
            }
          >
            <div style={ROW}>
              <span style={{ ...SUB, width: 70 }}>이름/Code</span>
              <span>{`${p.system.systemName} / ${p.system.systemCode}`}</span>
            </div>
            <div style={ROW}>
              <span style={{ ...SUB, width: 70 }}>사용 단위</span>
              <span>{SCOPE[p.system.scope]}</span>
            </div>
            <div style={{ ...ROW, borderBottom: "none" }}>
              <span style={{ ...SUB, width: 70 }}>담당자</span>
              <span>{p.system.owners.map((o) => o.name).join(", ") || "없음"}</span>
            </div>
          </Part>
          <Part title={`Input ${p.inputs.length}개 · 필수 입력 ${required}개`}>
            {p.inputs.length === 0 ? (
              <div style={{ ...ROW, borderBottom: "none" }}>
                <span style={{ fontSize: 12, flexGrow: 1 }}>
                  Input 없이 사용 · 사용자에게 추가 정보를 받지 않습니다.
                </span>
                <Button type="link" size="small" onClick={p.onEditForm}>
                  구성 수정
                </Button>
              </div>
            ) : (
              p.inputs.map((i) => (
                <div key={i.uid} style={ROW}>
                  <div style={{ flexGrow: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{i.name}</span>
                    {i.required && (
                      <Tag variant="filled" style={{ marginInlineStart: 6 }}>
                        필수 입력
                      </Tag>
                    )}
                    <div style={SUB}>{i.kind}</div>
                    {i.summary && <div style={{ fontSize: 12 }}>{i.summary}</div>}
                  </div>
                  <Button type="link" size="small" onClick={() => p.onEditInput(i.uid)}>
                    설정 ›
                  </Button>
                </div>
              ))
            )}
          </Part>
          {!p.first && (
            <Part title="변경 내용">
              <div style={SUB}>{`v${p.versionNo - 1} 대비 · 마지막 저장 기준`}</div>
              {p.changes.length === 0 ? (
                <div style={{ fontSize: 12, padding: "6px 0" }}>변경 없음</div>
              ) : (
                <ul style={{ margin: "6px 0", paddingLeft: 20, fontSize: 12 }}>
                  {p.changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              )}
              {p.warnings.length > 0 && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 8 }}
                  message={`경고 ${p.warnings.length}건 · 발행은 막지 않습니다`}
                  description={
                    <ul style={{ margin: 0, paddingLeft: 20 }}>
                      {p.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  }
                />
              )}
              {p.draftDirty && (
                <div style={{ ...SUB, paddingBottom: 6 }}>
                  저장하지 않은 변경은 발행할 때 저장된 뒤 반영됩니다
                </div>
              )}
            </Part>
          )}
          {p.queries + p.actions > 0 && (
            <Alert
              type="warning"
              showIcon
              message="실제 연결 결과는 확인하지 않았습니다"
              description={`조회 쿼리 ${p.queries}개 · 외부 Action ${p.actions}개.`}
            />
          )}
        </div>
        <aside
          aria-label="발행하면 달라지는 점"
          style={{ padding: "12px 14px", borderRadius: 8, background: C.headBg, fontSize: 12 }}
        >
          <div style={{ fontWeight: 600, marginBottom: 6 }}>발행하면 달라지는 점</div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>사용자가 System을 추가하고 정보를 입력할 수 있습니다.</li>
            <li>{`현재의 Input 정의가 System Version ${v}으로 만들어집니다.`}</li>
            <li>발행한 Input의 Key·타입·소속 Section은 바꿀 수 없습니다.</li>
          </ul>
          <div style={{ ...SUB, marginTop: 8 }}>
            Sync와 상태 체크는 필수 발행 조건이 아닙니다. 발행 후 해당 탭에서 설정할 수 있습니다.
          </div>
        </aside>
      </div>
    </Modal>
  );
}
