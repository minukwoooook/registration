import { useMutation, useQuery } from "@tanstack/react-query";
import { Form, Input, Modal, Radio, Space } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { Revision, RevisionCandidate } from "../../api/types";

// [+ Revision 추가] (S3 hub, and the S4 선택한 System panel): an ERP Revision not added yet, or a
// name typed by hand (stored upper case, without spaces), and an optional MTO.
export function RevisionAddDialog({
  projectId,
  projectCode,
  fromErp,
  onDone,
  onCancel,
}: {
  projectId: number;
  projectCode: string;
  /** An ERP Project: offer its Revisions first. */
  fromErp: boolean;
  onDone: (created: Revision) => void;
  onCancel: () => void;
}) {
  const candidates = useQuery({
    queryKey: ["erp", "revisions", projectCode],
    queryFn: () =>
      apiFetch<RevisionCandidate[]>(`/erp/projects/${encodeURIComponent(projectCode)}/revisions`),
    enabled: fromErp,
  });
  const MANUAL = "__manual__";
  const [choice, setChoice] = useState<string>(fromErp ? "" : MANUAL);
  const [name, setName] = useState("");
  const [mto, setMto] = useState("");
  const add = useMutation({
    mutationFn: () =>
      apiFetch<Revision>(`/projects/${projectId}/revisions`, {
        method: "POST",
        body: { name: choice === MANUAL ? name : choice, mto: mto || null },
      }),
    onSuccess: (created) => onDone(created),
  });
  const ready = choice === MANUAL ? name.trim().length > 0 : choice.length > 0;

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
        {fromErp && (
          <Form.Item label="전사 Revision">
            <Radio.Group value={choice} onChange={(e) => setChoice(e.target.value)}>
              <Space orientation="vertical">
                {(candidates.data ?? []).map((c) => (
                  <Radio key={c.name} value={c.name} disabled={c.added}>
                    {c.name}
                    {c.erpName !== c.name && ` (전사 ${c.erpName})`}
                    {c.added && " · 추가됨"}
                  </Radio>
                ))}
                <Radio value={MANUAL}>직접 입력</Radio>
              </Space>
            </Radio.Group>
          </Form.Item>
        )}
        {choice === MANUAL && (
          <Form.Item
            label="Revision 이름"
            htmlFor="rev-name"
            extra="대문자로 바꾸고 공백을 없애 저장합니다 (evt 1 → EVT1)"
          >
            <Input id="rev-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Form.Item>
        )}
        <Form.Item label="MTO" htmlFor="rev-mto" extra="비워 두면 MTO 미정">
          <Input id="rev-mto" type="date" value={mto} onChange={(e) => setMto(e.target.value)} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
