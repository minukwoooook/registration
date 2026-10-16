import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { Button, Space, Tag, Typography } from "antd";
import type { CSSProperties, ReactNode } from "react";
import type { EditorState, ESection } from "./definitionModel";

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

// Left pane of the S8 input-definition editor: Sections and their Inputs. Until an Item group
// (Sub Category Section) exists, only the common Inputs are listed (screens.md → 입력 정의 트리).
export function DefinitionTree(props: Props) {
  const { state, readOnly } = props;
  const addGroup = !readOnly && (
    <Button
      block
      icon={<PlusOutlined />}
      aria-label="Item별 입력 그룹 추가"
      onClick={props.onAddSection}
    >
      Item별 입력 그룹 추가
    </Button>
  );
  const common = state.find((s) => !s.subcatType);
  if (common && !state.some((s) => s.subcatType)) {
    return (
      <Space orientation="vertical" style={{ width: "100%" }}>
        <Inputs section={common} props={props} />
        {!readOnly && (
          <Button
            block
            type="dashed"
            icon={<PlusOutlined />}
            aria-label="Input 추가"
            onClick={() => props.onAddInput(common.uid)}
          >
            Input 추가
          </Button>
        )}
        {addGroup}
      </Space>
    );
  }
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      {state.map((s) => (
        <div key={s.uid}>
          <Node
            uid={s.uid}
            nodeKey={s.sectionKey}
            props={props}
            removable={!!s.subcatType}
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
            <Typography.Text strong title={s.name} style={CUT}>
              {s.name}
            </Typography.Text>
            <Tag style={KEEP}>{s.subcatType ?? "공통 Section"}</Tag>
          </Node>
          <div style={{ paddingLeft: 16 }}>
            <Inputs section={s} props={props} />
          </div>
        </div>
      ))}
      {addGroup}
    </Space>
  );
}

function Inputs({ section, props }: { section: ESection; props: Props }) {
  return section.inputs.map((i) => (
    <Node key={i.uid} uid={i.uid} nodeKey={i.inputKey} props={props}>
      <Typography.Text title={i.label} style={CUT}>
        {i.label}
      </Typography.Text>
      <Typography.Text
        type="secondary"
        title={i.inputKey}
        style={{ ...CUT, fontSize: 12, flexShrink: 4 }}
      >
        {i.inputKey}
      </Typography.Text>
      <Tag variant="filled" style={KEEP}>
        {i.type}
      </Tag>
    </Node>
  ));
}

// One line per node: names give way first and end in …; tags and buttons keep their size.
const CUT: CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};
const KEEP: CSSProperties = { flexShrink: 0, whiteSpace: "nowrap", marginInlineEnd: 0 };

function Node({
  uid,
  nodeKey,
  props,
  removable = true,
  extra,
  children,
}: {
  uid: string;
  nodeKey: string;
  props: Props;
  removable?: boolean;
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
      <div style={{ display: "flex", alignItems: "center", gap: 4, flex: 1, minWidth: 0 }}>
        {children}
        {props.errorKeys.has(nodeKey) && (
          <Tag color="error" style={KEEP}>
            오류
          </Tag>
        )}
      </div>
      {!props.readOnly && (
        <span style={KEEP} onClick={(e) => e.stopPropagation()}>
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
          {removable && (
            <Button
              size="small"
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label={`${nodeKey} 삭제`}
              onClick={() => props.onRemove(uid)}
            />
          )}
        </span>
      )}
    </div>
  );
}
