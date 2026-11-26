import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Form, Input, Modal, Radio, Space } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { Revision, RevisionCandidate } from "../../api/types";
import { C } from "../../app/theme";

// Offered in every Project, ERP or not: most Projects have them.
const FIXED = ["EVT0", "EVT1"];
// The server's rule: upper case, no spaces.
const normalize = (name: string) => name.toUpperCase().replace(/\s/g, "");
const HINT = "대문자로 바꾸고 공백을 없애 저장합니다 (evt 2 → EVT2)";

type Props = {
  projectId: number;
  projectCode: string;
  /** An ERP Project: offer its Revisions too. */
  fromErp: boolean;
  /** Names of the Revisions this Project already has. */
  added: string[];
  onDone: (created: Revision) => void;
  onCancel: () => void;
};

// One Revision to add: EVT0, EVT1 and the ERP Revisions as a list, or a name typed in the field
// below it (stored upper case, without spaces). Shared by the dialog and the S4 row.
function useRevisionAdd({ projectId, projectCode, fromErp, added, onDone }: Props) {
  const candidates = useQuery({
    queryKey: ["erp", "revisions", projectCode],
    queryFn: () =>
      apiFetch<RevisionCandidate[]>(`/erp/projects/${encodeURIComponent(projectCode)}/revisions`),
    enabled: fromErp,
  });
  const erp = candidates.data ?? [];
  const taken = new Set(added.map(normalize));
  const options = [
    ...FIXED.map((name) => erp.find((c) => c.name === name) ?? { name, erpName: name }),
    ...erp.filter((c) => !FIXED.includes(c.name)),
  ];
  const [choice, setChoice] = useState("");
  const [name, setName] = useState("");
  const add = useMutation({
    mutationFn: () =>
      apiFetch<Revision>(`/projects/${projectId}/revisions`, {
        method: "POST",
        body: { name: choice || name },
      }),
    onSuccess: (created) => onDone(created),
  });
  const ready = choice.length > 0 || name.trim().length > 0;
  return { options, taken, choice, setChoice, name, setName, add, ready };
}

function Choices({ s, inline }: { s: ReturnType<typeof useRevisionAdd>; inline?: boolean }) {
  return (
    <Radio.Group
      aria-label={inline ? "추가할 Revision" : undefined}
      value={s.choice}
      onChange={(e) => {
        s.setChoice(e.target.value);
        s.setName("");
      }}
    >
      <Space orientation={inline ? "horizontal" : "vertical"} wrap={inline}>
        {s.options.map((c) => {
          const done = s.taken.has(c.name);
          return (
            <Radio key={c.name} value={c.name} disabled={done}>
              {c.name}
              {c.erpName !== c.name && ` (전사 ${c.erpName})`}
              {done && " · 추가됨"}
            </Radio>
          );
        })}
      </Space>
    </Radio.Group>
  );
}

// [+ Revision 추가] on the S3 hub.
export function RevisionAddDialog(props: Props) {
  const s = useRevisionAdd(props);
  return (
    <Modal
      open
      title="Revision 추가"
      okText="추가"
      cancelText="취소"
      okButtonProps={{ disabled: !s.ready, loading: s.add.isPending }}
      onOk={() => s.add.mutate()}
      onCancel={props.onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="Revision">
          <Choices s={s} />
        </Form.Item>
        <Form.Item label="목록에 없으면 입력" htmlFor="rev-name" extra={HINT}>
          <Input
            id="rev-name"
            value={s.name}
            onChange={(e) => {
              s.setName(e.target.value);
              s.setChoice("");
            }}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

// [+ Revision 추가] inside the picked S4 row (screens.md → S4 행 안 추가 설정): the same list and
// field, [추가하고 선택] adds it on the server; Escape or [취소] closes it.
export function RevisionAddInline(props: Props) {
  const s = useRevisionAdd(props);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (s.ready && !s.add.isPending) s.add.mutate();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          props.onCancel();
        }
      }}
      style={{ marginTop: 14, maxWidth: 560 }}
    >
      <Choices s={s} inline />
      <label
        htmlFor="rev-name-inline"
        style={{ display: "block", fontSize: 12, fontWeight: 600, margin: "12px 0 6px" }}
      >
        목록에 없으면 입력
      </label>
      <Space wrap size={8}>
        <Input
          id="rev-name-inline"
          autoFocus
          placeholder="예: EVT2"
          autoComplete="off"
          style={{ width: 240 }}
          value={s.name}
          onChange={(e) => {
            s.setName(e.target.value);
            s.setChoice("");
          }}
        />
        <Button htmlType="submit" disabled={!s.ready} loading={s.add.isPending}>
          추가하고 선택
        </Button>
        <Button type="text" style={{ color: C.primary }} onClick={props.onCancel}>
          취소
        </Button>
      </Space>
      <div style={{ marginTop: 5, color: C.muted, fontSize: 11 }}>{HINT}</div>
    </form>
  );
}
