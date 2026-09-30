import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { Button, Space, Tag, Typography } from "antd";
import type { CSSProperties, ReactNode } from "react";
import type { EditorState } from "./definitionModel";

type Props = {
  state: EditorState;
  selected: string | null;
  onSelect: (uid: string) => void;
  readOnly: boolean;
  /** Section/Input keys the last save rejected. */
  errorKeys: Set<string>;
  onAddSection: () => void;
  onAddInput: (sectionUid: string) => void;
  onMove: (uid: string, dir: -1 | 1) => void;
  onRemove: (uid: string) => void;
};

// Left pane of the S8 input-definition editor: Sections and their Inputs.
export function DefinitionTree(props: Props) {
  const { state, readOnly } = props;
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      {state.map((s) => (
        <div key={s.uid}>
          <Node
            uid={s.uid}
            nodeKey={s.sectionKey}
            props={props}
            extra={
              !readOnly && (
                <Button
                  size="small"
                  type="text"
                  icon={<PlusOutlined />}
                  aria-label={`${s.sectionKey}에 Input 추가`}
                  onClick={() => props.onAddInput(s.uid)}
                />
              )
            }
          >
            <Typography.Text strong>{s.name}</Typography.Text>
            <Tag>{s.subcatType ?? "공통 Section"}</Tag>
          </Node>
          <div style={{ paddingLeft: 16 }}>
            {s.inputs.map((i) => (
              <Node key={i.uid} uid={i.uid} nodeKey={i.inputKey} props={props}>
                <Typography.Text>{i.label}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                  {i.inputKey}
                </Typography.Text>
                <Tag variant="filled">{i.type}</Tag>
              </Node>
            ))}
          </div>
        </div>
      ))}
      {!readOnly && (
        <Button
          block
          icon={<PlusOutlined />}
          aria-label="Section 추가"
          onClick={props.onAddSection}
        >
          Section 추가
        </Button>
      )}
    </Space>
  );
}

function Node({
  uid,
  nodeKey,
  props,
  extra,
  children,
}: {
  uid: string;
  nodeKey: string;
  props: Props;
  extra?: ReactNode;
  children: ReactNode;
}) {
  const style: CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 4,
    padding: "2px 6px",
    borderRadius: 4,
    cursor: "pointer",
    background: props.selected === uid ? "#e6f4ff" : undefined,
  };
  return (
    <div data-node style={style} onClick={() => props.onSelect(uid)}>
      <Space size={4} style={{ flex: 1, minWidth: 0 }}>
        {children}
        {props.errorKeys.has(nodeKey) && <Tag color="error">오류</Tag>}
      </Space>
      {!props.readOnly && (
        <span onClick={(e) => e.stopPropagation()}>
          {extra}
          <Button
            size="small"
            type="text"
            icon={<ArrowUpOutlined />}
            aria-label={`${nodeKey} 위로`}
            onClick={() => props.onMove(uid, -1)}
          />
          <Button
            size="small"
            type="text"
            icon={<ArrowDownOutlined />}
            aria-label={`${nodeKey} 아래로`}
            onClick={() => props.onMove(uid, 1)}
          />
          <Button
            size="small"
            type="text"
            danger
            icon={<DeleteOutlined />}
            aria-label={`${nodeKey} 삭제`}
            onClick={() => props.onRemove(uid)}
          />
        </span>
      )}
    </div>
  );
}
