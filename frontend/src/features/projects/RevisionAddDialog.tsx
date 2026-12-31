import { useMutation } from "@tanstack/react-query";
import { Form, Input, Modal, Radio, Space } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { Revision } from "../../api/types";
import { HINT, useRevisionCandidates } from "./revisionCandidates";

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

// One Revision to add: the candidates as a list, or a name typed in the field below it (stored
// upper case, without spaces).
function useRevisionAdd(props: Props) {
  const { projectId, onDone } = props;
  const { options, taken } = useRevisionCandidates(props);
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

function Choices({ s }: { s: ReturnType<typeof useRevisionAdd> }) {
  return (
    <Radio.Group
      value={s.choice}
      onChange={(e) => {
        s.setChoice(e.target.value);
        s.setName("");
      }}
    >
      <Space orientation="vertical">
        {s.options.map((c) => {
          const done = s.taken.has(c.name);
          return (
            <Radio key={c.name} value={c.name} disabled={done}>
              {c.name}
              {c.erpName !== c.name && ` (PLM ${c.erpName})`}
              {done && " · already added"}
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
      title="Add Revision"
      okText="Add"
      cancelText="Cancel"
      okButtonProps={{ disabled: !s.ready, loading: s.add.isPending }}
      onOk={() => s.add.mutate()}
      onCancel={props.onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="Revision">
          <Choices s={s} />
        </Form.Item>
        <Form.Item label="Not listed? Type it" htmlFor="rev-name" extra={HINT}>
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
