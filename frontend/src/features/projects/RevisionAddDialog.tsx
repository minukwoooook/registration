import { useMutation, useQuery } from "@tanstack/react-query";
import { Form, Input, Modal, Radio, Space } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { Revision, RevisionCandidate } from "../../api/types";

// Offered in every Project, ERP or not: most Projects have them.
const FIXED = ["EVT0", "EVT1"];
// The server's rule: upper case, no spaces.
const normalize = (name: string) => name.toUpperCase().replace(/\s/g, "");

// [+ Revision 추가] (S3 hub, and the S4 선택한 System panel): EVT0, EVT1 and the ERP Revisions
// as a list, or a name typed in the field below it (stored upper case, without spaces).
export function RevisionAddDialog({
  projectId,
  projectCode,
  fromErp,
  added,
  onDone,
  onCancel,
}: {
  projectId: number;
  projectCode: string;
  /** An ERP Project: offer its Revisions too. */
  fromErp: boolean;
  /** Names of the Revisions this Project already has. */
  added: string[];
  onDone: (created: Revision) => void;
  onCancel: () => void;
}) {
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

  return (
    <Modal
      open
      title="Revision 추가"
      okText="추가"
      cancelText="취소"
      okButtonProps={{ disabled: !ready, loading: add.isPending }}
      onOk={() => add.mutate()}
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="Revision">
          <Radio.Group
            value={choice}
            onChange={(e) => {
              setChoice(e.target.value);
              setName("");
            }}
          >
            <Space orientation="vertical">
              {options.map((c) => {
                const done = taken.has(c.name);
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
        </Form.Item>
        <Form.Item
          label="목록에 없으면 입력"
          htmlFor="rev-name"
          extra="대문자로 바꾸고 공백을 없애 저장합니다 (evt 2 → EVT2)"
        >
          <Input
            id="rev-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setChoice("");
            }}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
