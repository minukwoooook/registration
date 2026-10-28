import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  DownOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { Button, Space, Tag } from "antd";
import { useRef, type CSSProperties } from "react";
import type { SubcatType } from "../../api/types";
import { C } from "../../app/theme";
import { SourceBadge } from "../../components/SourceBadge";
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

// S8 form-shaped definition selection. Shapes are spans, not editable PM controls, so selection
// is a native button and never nests an interactive control or the move/delete buttons.
export function FormCanvas(props: Props) {
  const zoneNodes = useRef(new Map<string, HTMLDivElement>());
  const { state, readOnly } = props;
  const common = state.find((s) => !s.subcatType);
  const zones = zonesOf<EInput, ESection>(state, { keepEmpty: true, groupOrder: common?.groups });
  const empty = state.every((s) => s.inputs.length === 0);
  const emptyNotice = empty && <div style={{ color: C.muted }}>아직 Input이 없습니다</div>;
  const addButtons = !readOnly && (
    <Space orientation="vertical" style={{ width: "100%" }} size={10}>
      <AddButton
        label="Input Group 추가"
        help="Input을 Group으로 묶어서 보여주고 싶을 때 추가하세요"
        onClick={props.onAddGroup}
      />
      <AddButton
        label="Item별 Input Group 추가"
        help="사전 정의된 Item마다 같은 Input들을 입력받도록 할 때 추가하세요"
        onClick={props.onAddSection}
      />
    </Space>
  );
  if (!zones) {
    return (
      <Space orientation="vertical" style={{ width: "100%" }}>
        {emptyNotice}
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
    <div>
      <nav aria-label="Group 바로가기" className="reg-canvas-shortcuts">
        {zones.map((z) => {
          const id = zoneId(z);
          return (
            <Button
              key={id}
              size="small"
              aria-label={`${z.name} Input ${z.inputs.length}개`}
              aria-pressed={props.selected === id || z.inputs.some((i) => i.uid === props.selected)}
              onClick={() => {
                zoneNodes.current.get(id)?.scrollIntoView({ block: "start", behavior: "smooth" });
                props.onSelect(id);
              }}
            >
              {z.name} <span style={{ color: C.muted }}>Input {z.inputs.length}개</span>
            </Button>
          );
        })}
      </nav>
      <Space orientation="vertical" style={{ width: "100%" }}>
        {emptyNotice}
        {empty && !readOnly && common && (
          <Button
            aria-label="Input 추가"
            icon={<PlusOutlined />}
            onClick={() => props.onAddInput(common.uid, undefined)}
          >
            Input 추가
          </Button>
        )}
        {zones.map((z) => (
          <div
            key={zoneId(z)}
            data-zone-uid={zoneId(z)}
            ref={(node) => {
              if (node) zoneNodes.current.set(zoneId(z), node);
              else zoneNodes.current.delete(zoneId(z));
            }}
          >
            <ZoneNode
              zone={z}
              props={props}
              first={(z.kind === "group" ? groups : items)[0] === z}
              last={(z.kind === "group" ? groups : items).at(-1) === z}
            />
          </div>
        ))}
        {addButtons}
      </Space>
    </div>
  );
}

const zoneId = (z: Zone<ESection, EInput>) =>
  z.kind === "group" ? groupNodeId(z.name) : z.section.uid;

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
      description={
        kind === "item"
          ? `Item마다 입력 · ${props.subcatTypes.find((t) => t.typeCode === section.subcatType)?.typeName ?? section.subcatType}`
          : "한 번 입력"
      }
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

/** ↑↓ stay inside the list it is given (its zone). */
function Inputs({ inputs, props }: { inputs: EInput[]; props: Props }) {
  return inputs.map((i, n) => (
    <div key={i.uid} data-node className="reg-canvas-input">
      <button
        type="button"
        className="reg-canvas-select"
        data-select-uid={i.uid}
        aria-label={i.label}
        aria-pressed={props.selected === i.uid}
        onClick={() => props.onSelect(i.uid)}
      >
        <span className="reg-canvas-label">
          <span title={i.label} style={{ ...CUT, fontSize: 12, fontWeight: 600 }}>
            {i.label}
          </span>
          {i.required && <span style={{ color: C.required }}>*</span>}
          <span style={{ color: C.muted, fontSize: 11, marginLeft: "auto" }}>{i.type}</span>
          {props.errorKeys.has(i.inputKey) && (
            <Tag color="error" style={KEEP}>
              오류
            </Tag>
          )}
        </span>
        <span data-input-type={i.type} className="reg-canvas-control" aria-hidden="true">
          {i.type === "DROPDOWN" ? (
            <>
              선택
              <DownOutlined />
            </>
          ) : i.type === "BUTTON" ? (
            "목록에서 선택"
          ) : i.type === "CHECKBOX" ? (
            <>
              <span className="reg-canvas-checkbox" />
              확인
            </>
          ) : (
            "\u00a0"
          )}
        </span>
        {i.description && <span style={{ color: C.muted, fontSize: 12 }}>{i.description}</span>}
        {i.reuse?.mode === "LINK" && (
          <SourceBadge kind="link" from={i.reuse.systemName ?? i.reuse.systemCode} />
        )}
      </button>
      {!props.readOnly && (
        <span style={KEEP}>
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
