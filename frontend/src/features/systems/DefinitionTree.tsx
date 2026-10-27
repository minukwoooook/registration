import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { Button, Space, Tag, Typography } from "antd";
import type { CSSProperties } from "react";
import type { SubcatType } from "../../api/types";
import { C } from "../../app/theme";
import { ZoneBox } from "../registrations/ZoneBox";
import { zonesOf, type Zone } from "../registrations/zones";
import { groupNodeId, type EditorState, type EInput, type ESection } from "./definitionModel";

type Props = {
  state: EditorState;
  selected: string | null;
  onSelect: (uid: string) => void;
  readOnly: boolean;
  /** Section/Input keys the last save rejected. */
  errorKeys: Set<string>;
  subcatTypes: SubcatType[];
  onAddSection: () => void;
  onAddGroup: () => void;
  /** `inputGroup`: the Input Group zone the Input goes into. */
  onAddInput: (sectionUid: string, inputGroup?: string) => void;
  onMove: (uid: string, dir: -1 | 1) => void;
  onMoveGroup: (name: string, dir: -1 | 1) => void;
  onRemove: (uid: string) => void;
  onRemoveGroup: (name: string) => void;
};

// Left pane of the S8 input-definition editor (screens.md → 입력 정의 트리). Without Input Groups
// and Item groups it lists the common Inputs; otherwise Common → Input Groups → Item groups, each
// a zone that looks like the PM screen's.
export function DefinitionTree(props: Props) {
  const { state, readOnly } = props;
  const common = state.find((s) => !s.subcatType);
  const zones = zonesOf<EInput, ESection>(state, { keepEmpty: true, groupOrder: common?.groups });
  const addButtons = !readOnly && (
    <Space orientation="vertical" style={{ width: "100%" }} size={10}>
      <AddButton
        label="Input Group 추가"
        help="여러 Input을 이름으로 묶어 한 번 입력받습니다. 예: Regression, Environment"
        onClick={props.onAddGroup}
      />
      <AddButton
        label="Item별 Input Group 추가"
        help="Block·Label 같은 Item마다 같은 Input을 반복해서 받습니다"
        onClick={props.onAddSection}
      />
    </Space>
  );
  if (!zones) {
    return (
      <Space orientation="vertical" style={{ width: "100%" }}>
        {common && <Inputs inputs={common.inputs} props={props} />}
        {!readOnly && common && (
          <Button
            block
            type="dashed"
            icon={<PlusOutlined />}
            aria-label="Input 추가"
            onClick={() => props.onAddInput(common.uid, undefined)}
          >
            Input 추가
          </Button>
        )}
        {addButtons}
      </Space>
    );
  }
  const groups = zones.filter((z) => z.kind === "group");
  const items = zones.filter((z) => z.kind === "item");
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      {zones.map((z) => (
        <ZoneNode
          key={z.kind === "group" ? groupNodeId(z.name) : z.section.uid}
          zone={z}
          props={props}
          first={(z.kind === "group" ? groups : items)[0] === z}
          last={(z.kind === "group" ? groups : items).at(-1) === z}
        />
      ))}
      {addButtons}
    </Space>
  );
}

function AddButton({ label, help, onClick }: { label: string; help: string; onClick: () => void }) {
  return (
    <div>
      <Button block icon={<PlusOutlined />} aria-label={label} onClick={onClick}>
        {label}
      </Button>
      <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>{help}</div>
    </div>
  );
}

function ZoneNode({
  zone,
  props,
  first,
  last,
}: {
  zone: Zone<ESection, EInput>;
  props: Props;
  first: boolean;
  last: boolean;
}) {
  const { section, name, kind } = zone;
  // Buttons are named by what ADMINs see: the Input Group name, else the Section Key.
  const label = kind === "item" ? section.sectionKey : name;
  const id = kind === "group" ? groupNodeId(name) : section.uid;
  const typeName =
    props.subcatTypes.find((t) => t.typeCode === section.subcatType)?.typeName ??
    section.subcatType;
  const extra = !props.readOnly && (
    <span style={KEEP}>
      <Button
        size="small"
        type="text"
        icon={<PlusOutlined />}
        aria-label={`${label}에 Input 추가`}
        onClick={() => props.onAddInput(section.uid, kind === "group" ? name : undefined)}
      />
      {kind !== "common" && (
        <MoveRemove
          label={label}
          first={first}
          last={last}
          onMove={(dir) =>
            kind === "group" ? props.onMoveGroup(name, dir) : props.onMove(id, dir)
          }
          onRemove={() => (kind === "group" ? props.onRemoveGroup(name) : props.onRemove(id))}
        />
      )}
    </span>
  );
  return (
    <ZoneBox
      name={name}
      description={kind === "item" ? `${typeName} Item마다 반복 입력` : "한 번 입력"}
      selected={props.selected === id}
      onSelect={() => props.onSelect(id)}
      extra={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          {props.errorKeys.has(section.sectionKey) && kind !== "group" && (
            <Tag color="error" style={KEEP}>
              오류
            </Tag>
          )}
          {extra}
        </span>
      }
    >
      <Inputs inputs={zone.inputs} props={props} />
    </ZoneBox>
  );
}

/** One line per Input; ↑↓ stay inside the list it is given (its zone). */
function Inputs({ inputs, props }: { inputs: EInput[]; props: Props }) {
  return inputs.map((i, n) => (
    <div
      key={i.uid}
      data-node
      style={{
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 6px",
        borderRadius: 4,
        cursor: "pointer",
        background: props.selected === i.uid ? "#e6f4ff" : undefined,
      }}
      onClick={() => props.onSelect(i.uid)}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 4, flex: 1, minWidth: 0 }}>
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
        {props.errorKeys.has(i.inputKey) && (
          <Tag color="error" style={KEEP}>
            오류
          </Tag>
        )}
      </div>
      {!props.readOnly && (
        <span style={KEEP} onClick={(e) => e.stopPropagation()}>
          <MoveRemove
            label={i.inputKey}
            first={n === 0}
            last={n === inputs.length - 1}
            onMove={(dir) => props.onMove(i.uid, dir)}
            onRemove={() => props.onRemove(i.uid)}
          />
        </span>
      )}
    </div>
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

function MoveRemove({
  label,
  first,
  last,
  onMove,
  onRemove,
}: {
  label: string;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <>
      <Button
        size="small"
        type="text"
        icon={<ArrowUpOutlined />}
        aria-label={`${label} 위로`}
        disabled={first}
        onClick={() => onMove(-1)}
      />
      <Button
        size="small"
        type="text"
        icon={<ArrowDownOutlined />}
        aria-label={`${label} 아래로`}
        disabled={last}
        onClick={() => onMove(1)}
      />
      <Button
        size="small"
        type="text"
        danger
        icon={<DeleteOutlined />}
        aria-label={`${label} 삭제`}
        onClick={onRemove}
      />
    </>
  );
}
