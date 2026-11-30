import { Checkbox, Modal, Space, Typography } from "antd";
import { useState } from "react";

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
      title="Choose Systems to add too"
      okText="Enter details →"
      cancelText="Cancel"
      onOk={() => onConfirm(left)}
      onCancel={onCancel}
    >
      <Space orientation="vertical" size={10} style={{ width: "100%" }}>
        <Typography.Text>
          {`For ${target.name} to work, these Systems must also be added to ${projectName}.`}
        </Typography.Text>
        <div>
          {predecessors.map((p) => (
            <Checkbox
              key={p.key}
              style={{ display: "flex", marginTop: 6 }}
              checked={!left.has(p.key)}
              onChange={() => toggle(p.key)}
            >
              <b>{p.label}</b> <Typography.Text type="secondary">Not added</Typography.Text>
            </Checkbox>
          ))}
          <Checkbox style={{ display: "flex", marginTop: 6 }} checked disabled>
            <b>{target.label}</b> <Typography.Text type="secondary">Your selection</Typography.Text>
          </Checkbox>
          {unavailable.map((u) => (
            <Typography.Text
              key={u.name}
              type="secondary"
              style={{ display: "block", marginTop: 6, fontSize: 12 }}
            >
              {`${u.name}: can't add (${u.reason})`}
            </Typography.Text>
          ))}
        </div>
        {leftNames.length > 0 && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {`Without ${leftNames.join("/")}, ${target.name} may not work properly. You can add it later.`}
          </Typography.Text>
        )}
      </Space>
    </Modal>
  );
}
