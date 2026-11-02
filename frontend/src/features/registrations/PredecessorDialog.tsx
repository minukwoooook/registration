import { Checkbox, Modal, Space, Typography } from "antd";
import { useState } from "react";
import { josa } from "../../components/josa";

/** One System in one Revision (P: none) of the plan; `label` carries the Revision: `POM (EVT1)`. */
export type DialogStep = { key: string; name: string; label: string };

// [정보 입력으로 →] on S4 with predecessors not added yet (screens.md → S4): why they come up and
// which of them to add together. A predecessor is not a condition for adding the System, so each
// can be left out; the picked System is always in.
export function PredecessorDialog({
  projectName,
  target,
  predecessors,
  unavailable,
  onConfirm,
  onCancel,
}: {
  projectName: string;
  target: DialogStep;
  predecessors: DialogStep[];
  /** Predecessors that cannot be added (no published version, out of use): shown, not chosen. */
  unavailable: { name: string; reason: string }[];
  /** `left`: the keys of the predecessors the PM unchecked. */
  onConfirm: (left: Set<string>) => void;
  onCancel: () => void;
}) {
  const [left, setLeft] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setLeft((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const leftNames = [...new Set(predecessors.filter((p) => left.has(p.key)).map((p) => p.name))];

  return (
    <Modal
      open
      title="함께 추가할 System을 선택하세요"
      okText="정보 입력으로 →"
      cancelText="취소"
      onOk={() => onConfirm(left)}
      onCancel={onCancel}
    >
      <Space orientation="vertical" size={10} style={{ width: "100%" }}>
        <Typography.Text>
          {`${josa(target.name, "이/가")} 정상적으로 동작하려면 아래 System도 ${projectName}에 추가되어 있어야 합니다.`}
        </Typography.Text>
        <div>
          {predecessors.map((p) => (
            <Checkbox
              key={p.key}
              style={{ display: "flex", marginTop: 6 }}
              checked={!left.has(p.key)}
              onChange={() => toggle(p.key)}
            >
              <b>{p.label}</b>{" "}
              <Typography.Text type="secondary">추가되어 있지 않음</Typography.Text>
            </Checkbox>
          ))}
          <Checkbox style={{ display: "flex", marginTop: 6 }} checked disabled>
            <b>{target.label}</b> <Typography.Text type="secondary">선택한 System</Typography.Text>
          </Checkbox>
          {unavailable.map((u) => (
            <Typography.Text
              key={u.name}
              type="secondary"
              style={{ display: "block", marginTop: 6, fontSize: 12 }}
            >
              {`${u.name}: 추가할 수 없음 (${u.reason})`}
            </Typography.Text>
          ))}
        </div>
        {leftNames.length > 0 && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {`${josa(leftNames.join("/"), "을/를")} 추가하지 않으면 ${josa(target.name, "이/가")} 정상 동작하지 않을 수 있습니다. 해당 System은 나중에 추가할 수도 있습니다.`}
          </Typography.Text>
        )}
      </Space>
    </Modal>
  );
}
