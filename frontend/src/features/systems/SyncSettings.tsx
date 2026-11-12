import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined } from "@ant-design/icons";
import { useMutation } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Collapse,
  Input,
  Modal,
  Radio,
  Select,
  Space,
  Typography,
} from "antd";
import { useEffect, useState } from "react";
import { apiFetch } from "../../api/client";
import type { Scope, SyncQuery } from "../../api/types";
import { C, MONO } from "../../app/theme";
import { indentOnTab } from "../../components/sqlIndent";
import {
  type ItemSection,
  problemLines,
  replaceExample,
  type Statement,
  statementErrors,
  statementKind,
  unitLabel,
} from "./syncModel";
import { SyncTestPanel } from "./SyncTestPanel";
import { SavedUseTag } from "./TabIntro";

type Row = Statement & { uid: number };

let nextUid = 1;
const rows = (list: Statement[]): Row[] =>
  list.map((s) => ({ uid: nextUid++, sqlText: s.sqlText, sectionKey: s.sectionKey }));
const plain = (list: Row[]): Statement[] =>
  list.map(({ sqlText, sectionKey }) => ({ sqlText, sectionKey }));
const savedAt = (at: string) => at.slice(5, 16).replace("T", " ");
const small = { fontSize: 12 } as const;

type Props = {
  systemId: number;
  scope: Scope;
  data: SyncQuery;
  /** Item Sections of the latest definition (the Draft before the first publish). */
  sections: ItemSection[];
  onSaved: (next: SyncQuery) => void;
  onDirtyChange?: (dirty: boolean) => void;
};

// S8 Sync → 문제 상태 안내 + Sync 설정 카드 (ui/screens.md → S8 Sync). Saved at once, not
// versioned; the parent remounts it on each save.
export function SyncSettings({ systemId, scope, data, sections, onSaved, onDirtyChange }: Props) {
  const [initial] = useState(() => rows(data.statements));
  const [list, setList] = useState<Row[]>(initial);
  const [use, setUse] = useState(data.use);
  const [picked, setPicked] = useState<number | null>(initial[0]?.uid ?? null);
  const pickedIndex = list.findIndex((r) => r.uid === picked);
  const dirty =
    use !== data.use ||
    JSON.stringify(plain(list)) !==
      JSON.stringify(
        data.statements.map((s) => ({ sqlText: s.sqlText, sectionKey: s.sectionKey })),
      );
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  const save = useMutation({
    meta: { silent: true },
    mutationFn: () =>
      apiFetch<SyncQuery>(`/admin/systems/${systemId}/sync-query`, {
        method: "PUT",
        body: { use, statements: plain(list) },
      }),
    onSuccess: onSaved,
  });
  const refused = statementErrors(save.error);
  // A problem names a saved statement's seq; it stays with that statement while editing.
  const problemsOf = (uid: number) =>
    data.problems
      .filter((p) => initial[p.seq - 1]?.uid === uid)
      .map((p) => problemLines([p], sections)[0].replace(/^문장 \d+ /, ""));

  const edit = (next: Row[]) => {
    save.reset();
    setList(next);
  };
  const patch = (uid: number, change: Partial<Statement>) =>
    edit(list.map((r) => (r.uid === uid ? { ...r, ...change } : r)));
  const move = (i: number, by: number) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    edit(next);
  };
  const remove = (r: Row, n: number) =>
    Modal.confirm({
      title: `문장 ${n}을 삭제할까요?`,
      content: "저장하기 전까지는 적용되지 않습니다.",
      okText: "삭제",
      okButtonProps: { danger: true },
      cancelText: "취소",
      onOk: () => edit(list.filter((x) => x.uid !== r.uid)),
    });
  const add = () => {
    const [r] = rows([{ sqlText: "", sectionKey: null }]);
    edit([...list, r]);
    setPicked(r.uid);
  };
  const submit = () => {
    if (use || !data.use) return save.mutate();
    Modal.confirm({
      title: "Sync 사용을 중지할까요?",
      content:
        "이후 변경을 운영 테이블에 반영하지 않습니다. 대기 중인 요청은 실행 직전 확인에서 건너뜁니다.",
      okText: "사용 중지",
      cancelText: "취소",
      onOk: () => save.mutate(),
    });
  };
  const undo = () =>
    Modal.confirm({
      title: "변경을 취소할까요?",
      content: "마지막으로 저장한 Sync 설정으로 되돌립니다.",
      okText: "되돌리기",
      cancelText: "계속 편집",
      onOk: () => {
        save.reset();
        setList(initial);
        setUse(data.use);
        setPicked(initial[0]?.uid ?? null);
      },
    });
  const example = sections[0] && replaceExample(scope, sections[0]);
  const useExample = () =>
    Modal.confirm({
      title: "문장 목록을 전체 교체 예시로 바꿀까요?",
      content: "지금 문장은 사라집니다. 저장하기 전까지는 적용되지 않습니다.",
      okText: "예시로 바꾸기",
      cancelText: "취소",
      onOk: () => {
        const next = rows(example!);
        edit(next);
        setPicked(next[0].uid);
      },
    });

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      {data.problems.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={`Sync Query가 참조하는 항목이 최신 버전에 없습니다: ${problemLines(
            data.problems,
            sections,
          ).join(", ")}`}
          description="실행은 계속됩니다. 빠진 Input은 저장된 값이 없으면 NULL로, 빠진 Section은 남은 Item으로 실행합니다."
          action={
            <Button
              size="small"
              onClick={() => setPicked(initial[data.problems[0].seq - 1]?.uid ?? null)}
            >
              문장 확인
            </Button>
          }
        />
      )}
      <Card styles={{ body: { padding: 0 } }}>
        <div
          className="reg-card-head"
          style={{ padding: "12px 16px", borderBottom: `1px solid ${C.line}` }}
        >
          <Typography.Text strong className="reg-nowrap">
            Sync 설정
          </Typography.Text>
          <Typography.Text type="secondary" style={small}>
            System 단위 설정 · 버전 발행 없이 저장
          </Typography.Text>
          <Radio.Group
            className="reg-nowrap"
            style={{ marginLeft: "auto" }}
            optionType="button"
            buttonStyle="solid"
            value={use}
            onChange={(e) => {
              save.reset();
              setUse(e.target.value);
            }}
            options={[
              { value: true, label: "사용" },
              { value: false, label: "사용 안 함" },
            ]}
          />
          <SavedUseTag use={data.use} />
        </div>
        <div className="reg-side-layout" style={{ padding: 16 }}>
          <Space orientation="vertical" size={10} style={{ width: "100%" }}>
            <div className="reg-card-head" style={{ justifyContent: "space-between" }}>
              <Typography.Text strong>실행할 문장 {list.length}개</Typography.Text>
              <Typography.Text type="secondary" style={small}>
                위에서 아래 순서로 실행
              </Typography.Text>
            </div>
            <Typography.Text type="secondary" style={small}>
              등록 완료가 되거나 등록 완료 상태에서 값이 바뀌면 저장 후 실행합니다. 여러 번
              실행되어도 결과가 같도록 작성하세요.
            </Typography.Text>
            <Typography.Text style={small}>
              문장 순서대로 실행 → 모두 성공하면 함께 반영 · 실패하면 전체 롤백
            </Typography.Text>
            {list.length === 0 && (
              <Typography.Text type="secondary">
                아직 Sync Query가 없습니다. 문장을 추가하거나 아래 전체 교체 예시로 시작하세요.
              </Typography.Text>
            )}
            {list.map((r, i) => (
              <StatementCard
                key={r.uid}
                n={i + 1}
                row={r}
                open={r.uid === picked}
                sections={sections}
                reasons={[
                  ...(refused.bySeq[i + 1] ?? []),
                  ...problemsOf(r.uid).map((p) => `최신 버전에 없음: ${p}`),
                ]}
                onPick={() => setPicked(r.uid)}
                onChange={(change) => patch(r.uid, change)}
                onUp={i > 0 ? () => move(i, -1) : undefined}
                onDown={i < list.length - 1 ? () => move(i, 1) : undefined}
                onRemove={() => remove(r, i + 1)}
              />
            ))}
            <Button onClick={add} style={{ alignSelf: "flex-start" }}>
              + 문장 추가
            </Button>
            <Typography.Text type="secondary" style={small}>
              INSERT INTO · UPDATE · MERGE INTO · DELETE FROM을 한 문장씩 작성하세요. 대상은
              테이블만 가능합니다(View·DB link 불가). 끝의 ; 는 빼세요.
            </Typography.Text>
            {example && (
              <Collapse
                size="small"
                items={[
                  {
                    key: "example",
                    label: "Item 삭제·이름 변경까지 반영하는 전체 교체 예시",
                    children: <Example example={example} onUse={useExample} />,
                  },
                ]}
              />
            )}
          </Space>
          <SyncTestPanel
            systemId={systemId}
            scope={scope}
            statements={plain(list)}
            selected={pickedIndex < 0 ? null : pickedIndex}
            sections={sections}
            disabled={!use}
            onPick={(i) => setPicked(list[i]?.uid ?? picked)}
          />
        </div>
        <div
          className="reg-card-head"
          style={{ padding: "12px 16px", borderTop: `1px solid ${C.line}` }}
        >
          <Typography.Text type="secondary" style={small}>
            저장하면 다음 실행부터 적용됩니다. 처음 켜거나 쿼리를 바꿔도 기존 건을 일괄 실행하지
            않습니다.
          </Typography.Text>
          <Space wrap style={{ marginLeft: "auto" }}>
            <Typography.Text type="secondary" style={small}>
              {dirty ? "저장 안 됨" : data.updatedAt ? `저장됨 · ${savedAt(data.updatedAt)}` : ""}
            </Typography.Text>
            <Button onClick={undo} disabled={!dirty}>
              변경 취소
            </Button>
            <Button type="primary" onClick={submit} disabled={!dirty} loading={save.isPending}>
              Sync 설정 저장
            </Button>
          </Space>
        </div>
        {refused.other.length > 0 && (
          <Alert type="error" showIcon title={refused.other.join(" · ")} />
        )}
      </Card>
    </Space>
  );
}

function StatementCard({
  n,
  row,
  open,
  sections,
  reasons,
  onPick,
  onChange,
  onUp,
  onDown,
  onRemove,
}: {
  n: number;
  row: Row;
  open: boolean;
  sections: ItemSection[];
  reasons: string[];
  onPick: () => void;
  onChange: (change: Partial<Statement>) => void;
  onUp?: () => void;
  onDown?: () => void;
  onRemove: () => void;
}) {
  const kind = statementKind(row.sqlText);
  return (
    <div
      data-testid={`sync-stmt-${n}`}
      style={{
        border: `1px solid ${open ? C.primary : C.line}`,
        background: open ? C.primarySoft : "#fff",
        borderRadius: 8,
        padding: "8px 12px",
      }}
    >
      <div className="reg-card-head">
        <button
          type="button"
          onClick={onPick}
          aria-expanded={open}
          style={{
            all: "unset",
            cursor: "pointer",
            display: "flex",
            gap: 8,
            alignItems: "center",
            flex: 1,
          }}
        >
          <span className="mono" style={{ color: C.muted }}>
            {n}
          </span>
          <Typography.Text strong className="reg-nowrap">
            문장 {n}
          </Typography.Text>
          <Typography.Text type="secondary" style={small}>
            {`${kind ?? "문장"} · ${unitLabel(row.sectionKey, sections)}`}
          </Typography.Text>
        </button>
        <Button
          size="small"
          type="text"
          icon={<ArrowUpOutlined />}
          aria-label={`문장 ${n} 위로`}
          disabled={!onUp}
          onClick={onUp}
        />
        <Button
          size="small"
          type="text"
          icon={<ArrowDownOutlined />}
          aria-label={`문장 ${n} 아래로`}
          disabled={!onDown}
          onClick={onDown}
        />
        <Button
          size="small"
          type="text"
          icon={<DeleteOutlined />}
          aria-label={`문장 ${n} 삭제`}
          onClick={onRemove}
        />
      </div>
      {open && (
        <Space orientation="vertical" size={8} style={{ width: "100%", marginTop: 8 }}>
          <Space wrap>
            {sections.length > 0 && (
              <Select
                aria-label="실행 단위"
                size="small"
                style={{ minWidth: 200 }}
                value={row.sectionKey ?? ""}
                onChange={(v: string) => onChange({ sectionKey: v || null })}
                options={[
                  { value: "", label: "Registration당 1번", title: "Registration당 1번" },
                  ...sections.map((s) => ({
                    value: s.sectionKey,
                    label: unitLabel(s.sectionKey, sections),
                    title: unitLabel(s.sectionKey, sections),
                  })),
                ]}
              />
            )}
            <Typography.Text type="secondary" style={small}>
              {row.sectionKey ? "선택한 Section의 Item마다 실행" : "이 건에 한 번 실행"}
            </Typography.Text>
          </Space>
          <Input.TextArea
            aria-label={`문장 ${n} SQL`}
            value={row.sqlText}
            onChange={(e) => onChange({ sqlText: e.target.value })}
            onKeyDown={indentOnTab((sqlText) => onChange({ sqlText }))}
            autoSize={{ minRows: 3, maxRows: 14 }}
            style={{ fontFamily: MONO, fontSize: 12 }}
          />
          <Button
            size="small"
            style={{ alignSelf: "flex-start" }}
            onClick={() => navigator.clipboard?.writeText(row.sqlText)}
          >
            복사
          </Button>
        </Space>
      )}
      {reasons.map((r) => (
        <Typography.Text key={r} type="danger" style={{ ...small, display: "block", marginTop: 4 }}>
          {r}
        </Typography.Text>
      ))}
    </div>
  );
}

function Example({ example, onUse }: { example: Statement[]; onUse: () => void }) {
  return (
    <Space orientation="vertical" size={8} style={{ width: "100%" }}>
      <Typography.Text style={small}>
        먼저 해당 Project·Revision의 행을 지우고, 현재 Item을 다시 넣습니다. Item이 0개라면 첫 번째
        문장만 실행합니다.
      </Typography.Text>
      {example.map((s, i) => (
        <div key={i}>
          <Space>
            <Typography.Text strong style={small}>
              문장 {i + 1}
            </Typography.Text>
            <Typography.Text type="secondary" style={small}>
              {s.sectionKey ? "Item마다" : "Registration당 1번"}
            </Typography.Text>
            <Button size="small" onClick={() => navigator.clipboard?.writeText(s.sqlText)}>
              복사
            </Button>
          </Space>
          <pre
            style={{
              margin: "4px 0 0",
              padding: "8px 10px",
              background: C.bg,
              border: `1px solid ${C.line}`,
              borderRadius: 6,
              fontFamily: MONO,
              fontSize: 12,
              whiteSpace: "pre-wrap",
            }}
          >
            {s.sqlText}
          </pre>
        </div>
      ))}
      <Typography.Text type="secondary" style={small}>
        매번 지우고 다시 넣으므로 트리거가 실행되고 행 ID가 바뀔 수 있습니다. 대상 테이블과 컬럼은
        실제 환경에 맞게 바꾸세요.
      </Typography.Text>
      <Button onClick={onUse} style={{ alignSelf: "flex-start" }}>
        이 예시로 작성
      </Button>
    </Space>
  );
}
