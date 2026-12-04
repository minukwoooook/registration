import {
  FolderOutlined,
  FormOutlined,
  RetweetOutlined,
  HolderOutlined,
  MoreOutlined,
  PlusOutlined,
  RightOutlined,
} from "@ant-design/icons";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Active,
  type Over,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useCombinedRefs } from "@dnd-kit/utilities";
import { Button, Dropdown, Tag } from "antd";
import { useRef, useState } from "react";
import type { InputTypeAttrDef } from "../../api/types";
import { C, STATE } from "../../app/theme";
import { SourceBadge } from "../../components/SourceBadge";
import { ItemAdder } from "../registrations/InputForm";
import { COMMON, zonesOf, type Zone } from "../registrations/zones";
import {
  canMoveInput,
  isMulti,
  groupNodeId,
  moveGroupTo,
  moveInputTo,
  moveSectionTo,
  type EditorState,
  type EInput,
  type ESection,
} from "./definitionModel";
import { TYPE_DESCRIPTION, TYPE_ICON } from "./inputTypes";
import { cardSummary } from "./settingSummary";

type Props = {
  state: EditorState;
  selected: string | null;
  onSelect: (uid: string) => void;
  readOnly: boolean;
  errorKeys: Set<string>;
  onAddInput: (sectionUid: string, inputGroup?: string) => void;
  onMove: (uid: string, dir: -1 | 1) => void;
  onMoveGroup: (name: string, dir: -1 | 1) => void;
  onRemove: (uid: string) => void;
  onRemoveGroup: (name: string) => void;
  onReorder: (state: EditorState) => void;
  /** The empty form's [Group 먼저 만들기]. */
  onAddGroup?: () => void;
  /** Type codes of User Defined Item Types: their zones show the PM's add area (P9zq). */
  userDefinedTypes?: string[];
  /** Input type names by code (the INPUT_TYPE codes); a missing one shows the code. */
  typeNames?: Record<string, string>;
  attrDefs?: InputTypeAttrDef[];
  pluginLabel?: (pluginKey: string) => string | undefined;
  optionApiLabel?: (apiKey: string) => string | undefined;
  optionApiRequired?: (apiKey: string) => string[] | undefined;
};

const typeDescription = (i: EInput) =>
  isMulti(i)
    ? i.type === "DROPDOWN"
      ? "목록에서 여러 개 선택"
      : "여러 개 선택"
    : TYPE_DESCRIPTION[i.type];
type CanvasZone = Zone<ESection, EInput>;
type CanvasProps = Props & { dragNode?: Node; dropRejected?: boolean };
type Node = {
  kind: "input" | "common" | "group" | "item" | "end" | "groupEnd";
  uid: string;
  label: string;
  zone: string;
  zoneKind: CanvasZone["kind"];
  beforeUid?: string;
};
const zoneId = (z: CanvasZone) => (z.kind === "group" ? groupNodeId(z.name) : z.section.uid);

/** Only this function interprets drops. The pure editing model owns the resulting order. */
function drop(state: EditorState, active: Active, over: Over | null) {
  const source = active.data.current?.node as Node | undefined;
  const target = over?.data.current?.node as Node | undefined;
  if (!source || !target) return { next: state, reason: "놓을 위치를 고르세요" };
  if (source.kind === "input") {
    const destination = {
      zone: target.zone,
      beforeUid: target.kind === "input" ? target.uid : undefined,
    };
    const check = canMoveInput(state, source.uid, destination);
    if (!check.allowed) return { next: state, reason: check.reason };
    return { next: moveInputTo(state, source.uid, destination) };
  }
  if (
    (source.kind === "group" || source.kind === "item") &&
    (target.kind === source.kind ||
      (target.kind === "groupEnd" && target.zoneKind === source.zoneKind))
  ) {
    return {
      next:
        source.kind === "group"
          ? moveGroupTo(state, source.label, target.kind === "groupEnd" ? undefined : target.label)
          : moveSectionTo(state, source.uid, target.kind === "groupEnd" ? undefined : target.uid),
    };
  }
  return { next: state, reason: "Group은 같은 종류의 Group 사이에만 놓을 수 있습니다" };
}

export function FormCanvas(props: Props) {
  const zoneNodes = useRef(new Map<string, HTMLDivElement>());
  const { state } = props;
  const common = state.find((s) => !s.subcatType);
  const zones = zonesOf<EInput, ESection>(state, { keepEmpty: true, groupOrder: common?.groups });
  const shown: CanvasZone[] =
    zones ??
    (common ? [{ kind: "common", name: COMMON, section: common, inputs: common.inputs }] : []);
  const empty = !zones && !common?.inputs.length;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [dragging, setDragging] = useState<Node | null>(null);
  const [dropRejected, setDropRejected] = useState(false);
  const canvasProps = { ...props, dragNode: dragging ?? undefined, dropRejected };
  const [notice, setNotice] = useState("");
  /** "<구역>의 N번째" for an Input, or the Group's place among its peers. */
  const place = ({ active, over }: { active: Active; over: Over | null }, next: EditorState) => {
    const source = active.data.current?.node as Node;
    const target = over?.data.current?.node as Node;
    if (source.kind !== "input") {
      const peers =
        source.kind === "group"
          ? (next.find((s) => !s.subcatType)?.groups ?? [])
          : next.filter((s) => s.subcatType).map((s) => s.uid);
      const at = peers.indexOf(source.kind === "group" ? source.label : source.uid) + 1;
      return `${source.kind === "group" ? "Input Group" : "Item별 Input Group"}의 ${at}번째`;
    }
    const z = shown.find((z) => zoneId(z) === target.zone)!;
    const inputs = next
      .find((s) => s.uid === z.section.uid)!
      .inputs.filter(
        (i) => z.kind === "item" || (i.inputGroup ?? null) === (z.kind === "group" ? z.name : null),
      );
    return `${z.name}의 ${inputs.findIndex((i) => i.uid === source.uid) + 1}번째`;
  };
  const position = (event: { active: Active; over: Over | null }) => {
    const result = drop(state, event.active, event.over);
    return result.reason ?? `${place(event, result.next)} 위치`;
  };
  if (empty) return <EmptyForm {...props} />;
  return (
    <DndContext
      sensors={sensors}
      autoScroll={{ threshold: { x: 0.1, y: 0.05 } }}
      collisionDetection={(args) => {
        const hits = pointerWithin(args);
        return hits.length ? hits : args.pointerCoordinates ? [] : closestCenter(args);
      }}
      accessibility={{
        screenReaderInstructions: {
          draggable: "Space로 잡고 위아래 화살표로 옮기세요. Space로 놓고 Escape로 취소합니다.",
        },
        announcements: {
          onDragStart: ({ active }) => `${active.data.current?.node.label}를 잡았습니다`,
          onDragOver: position,
          onDragEnd: (event) =>
            drop(state, event.active, event.over).reason
              ? position(event)
              : `${event.active.data.current?.node.label}를 놓았습니다`,
          onDragCancel: () => "이동을 취소했습니다",
        },
      }}
      onDragStart={({ active }) => {
        setDragging(active.data.current?.node ?? null);
        setNotice("");
      }}
      onDragOver={(event) => {
        setNotice(position(event));
        setDropRejected(!!drop(state, event.active, event.over).reason);
      }}
      onDragCancel={() => {
        setDragging(null);
        setNotice("");
      }}
      onDragEnd={(event) => {
        const result = drop(state, event.active, event.over);
        if (result.next !== state) props.onReorder(result.next);
        setDragging(null);
        setNotice(
          result.reason ??
            (result.next !== state
              ? `${event.active.data.current?.node.label} · ${place(event, result.next)}로 이동했어요.`
              : ""),
        );
      }}
    >
      {zones && (
        <nav aria-label="Group 바로가기" className="reg-canvas-shortcuts">
          {zones.map((z) => (
            <Button
              key={zoneId(z)}
              size="small"
              aria-label={`${z.name} Input ${z.inputs.length}개`}
              aria-pressed={
                props.selected === zoneId(z) || z.inputs.some((i) => i.uid === props.selected)
              }
              onClick={() => {
                zoneNodes.current
                  .get(zoneId(z))
                  ?.scrollIntoView({ block: "start", behavior: "smooth" });
                props.onSelect(zoneId(z));
              }}
            >
              {z.name} <span style={{ color: C.muted }}>Input {z.inputs.length}개</span>
            </Button>
          ))}
        </nav>
      )}
      <div role="status" aria-label="이동 안내" className="reg-canvas-drag-status">
        {notice}
      </div>
      <div className="reg-canvas-zones">
        <div className="reg-zones">
          {shown.map((z) => {
            const peers = shown.filter((x) => x.kind === z.kind);
            return (
              <div
                key={zoneId(z)}
                className="reg-canvas-zone-wrapper"
                data-zone-uid={zoneId(z)}
                ref={(node) => {
                  if (node) zoneNodes.current.set(zoneId(z), node);
                  else zoneNodes.current.delete(zoneId(z));
                }}
              >
                {zones ? (
                  <ZoneNode
                    zone={z}
                    props={canvasProps}
                    first={peers[0] === z}
                    last={peers.at(-1) === z}
                  />
                ) : (
                  <Inputs zone={z} props={canvasProps} />
                )}
                {z.kind !== "common" && peers.at(-1) === z && (
                  <DropEnd
                    node={{
                      kind: "groupEnd",
                      uid: `group-end:${z.kind}`,
                      label: `${z.kind === "group" ? "Input Group" : "Item별 Input Group"} 끝`,
                      zone: zoneId(z),
                      zoneKind: z.kind,
                    }}
                    props={canvasProps}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging != null && <div className="reg-canvas-drag-overlay">{dragging.label}</div>}
      </DragOverlay>
    </DndContext>
  );
}

/** A handle owns the drag listeners; selection and menu buttons are its siblings. */
function useCanvasNode(node: Node, props: CanvasProps) {
  const id = node.uid;
  const {
    setNodeRef: setDragNode,
    setActivatorNodeRef,
    attributes,
    listeners,
    isDragging,
  } = useDraggable({
    id,
    data: { node },
    disabled:
      props.readOnly || node.kind === "common" || node.kind === "end" || node.kind === "groupEnd",
  });
  const { setNodeRef: setDropNode, isOver } = useDroppable({
    id,
    data: { node },
    disabled: props.readOnly,
  });
  const combinedRef = useCombinedRefs(setDragNode, setDropNode);
  const rejected = props.dropRejected;
  return {
    ref: (element: HTMLDivElement | null) => {
      combinedRef(element);
      if (element) element.dataset.dndId = id;
    },
    className: [
      "reg-canvas-drop",
      isOver ? (rejected ? "reg-canvas-drop-rejected" : "reg-canvas-drop-over") : "",
      isDragging ? "reg-canvas-dragging" : "",
    ].join(" "),
    handle: !props.readOnly && node.kind !== "common" && (
      <Button
        size="small"
        type="text"
        icon={<HolderOutlined />}
        className="reg-canvas-drag-handle"
        {...attributes}
        {...listeners}
        ref={setActivatorNodeRef}
        aria-label={`${node.label} 옮기기`}
      />
    ),
  };
}

function ZoneNode({
  zone: z,
  props,
  first,
  last,
}: {
  zone: CanvasZone;
  props: CanvasProps;
  first: boolean;
  last: boolean;
}) {
  const id = zoneId(z);
  const { ref, className, handle } = useCanvasNode(
    { kind: z.kind, uid: id, label: z.name, zone: id, zoneKind: z.kind },
    props,
  );
  const selected = props.selected === id;
  return (
    <div
      className={`reg-canvas-zone reg-canvas-zone-${z.kind} ${selected ? "reg-canvas-selected" : ""} ${className}`}
    >
      <div role="group" aria-label={z.name} className="reg-canvas-box">
        <div ref={ref} data-zone-head className="reg-canvas-box-head">
          {handle}
          {z.kind !== "common" && (
            <span className="reg-canvas-box-icon" aria-hidden="true">
              {z.kind === "group" ? <FolderOutlined /> : <RetweetOutlined />}
            </span>
          )}
          <button
            type="button"
            className="reg-canvas-box-title"
            aria-label={z.name}
            aria-pressed={selected}
            onClick={() => props.onSelect(id)}
          >
            <span className="reg-canvas-box-name">
              <span title={z.name} className="reg-canvas-card-name">
                {z.name}
              </span>
              {z.kind !== "common" && (
                <Tag className="reg-canvas-tag">{`${z.inputs.length}개`}</Tag>
              )}
            </span>
            <span className="reg-canvas-card-type">{ZONE_SUBTITLE[z.kind]}</span>
          </button>
          {props.errorKeys.has(z.section.sectionKey) && z.kind !== "group" && (
            <Tag color="error">오류</Tag>
          )}
          {!props.readOnly && z.kind !== "common" && (
            <MoveMenu
              label={z.name}
              first={first}
              last={last}
              onMove={(dir) =>
                z.kind === "group" ? props.onMoveGroup(z.name, dir) : props.onMove(id, dir)
              }
              onRemove={() =>
                z.kind === "group" ? props.onRemoveGroup(z.name) : props.onRemove(id)
              }
            />
          )}
        </div>
        <div className="reg-canvas-box-body">
          <Inputs zone={z} props={props} />
        </div>
      </div>
    </div>
  );
}

const ZONE_SUBTITLE: Record<CanvasZone["kind"], string> = {
  common: "별도 Group에 속하지 않은 Input",
  group: "Input Group · 아래 정보를 한 번 입력",
  item: "Item별 Input Group · 사용자가 이름 붙인 Item마다 입력",
};

/** No Input and no Group yet (screens.md → S8 → 폼 구성 영역 → 빈 폼). */
function EmptyForm(props: Props) {
  const common = props.state.find((s) => !s.subcatType);
  return (
    <div className="reg-canvas-empty-form">
      <FormOutlined className="reg-canvas-empty-form-icon" aria-hidden="true" />
      <div className="reg-canvas-empty-form-title">사용자에게 어떤 정보를 받을까요?</div>
      <div className="reg-canvas-card-type">
        Input을 추가하거나 Group을 먼저 만들어 보세요. Input은 나중에 드래그해서 Group으로 옮길 수
        있어요.
      </div>
      {!props.readOnly && common && (
        <div className="reg-canvas-empty-form-actions">
          <Button
            type="primary"
            icon={<PlusOutlined />}
            aria-label="첫 Input 추가"
            onClick={() => props.onAddInput(common.uid, undefined)}
          >
            첫 Input 추가
          </Button>
          <Button onClick={props.onAddGroup}>Group 먼저 만들기</Button>
        </div>
      )}
    </div>
  );
}

/** What an empty zone says (screens.md → S8 → 폼 구성 영역). */
function EmptyZone({ kind }: { kind: CanvasZone["kind"] }) {
  if (kind === "common")
    return <div className="reg-canvas-empty">Group에 속하지 않을 Input을 여기에 놓으세요.</div>;
  if (kind === "item")
    return (
      <div className="reg-canvas-empty">이 Group에서 Item마다 받을 Input을 새로 추가하세요.</div>
    );
  return (
    <div className="reg-canvas-empty">
      <div>아직 Input이 없습니다</div>
      <div>기존 Input을 여기에 끌어 놓거나, 아래에서 새로 추가하세요.</div>
      <div className="reg-canvas-empty-note">Input이 없는 Group은 저장되지 않습니다</div>
    </div>
  );
}

function Inputs({ zone: z, props }: { zone: CanvasZone; props: CanvasProps }) {
  const userDefined =
    z.kind === "item" && (props.userDefinedTypes ?? []).includes(z.section.subcatType ?? "");
  return (
    <>
      {/* Its look only, with the Item guidance being edited (screens.md → S8 폼 편집 영역). */}
      {userDefined && (
        <div style={{ paddingBottom: 12, marginBottom: 4, borderBottom: `1px solid ${C.line}` }}>
          <ItemAdder section={z.section} disabled />
        </div>
      )}
      {z.inputs.map((i, n) => (
        <InputNode
          key={i.uid}
          input={i}
          zone={z}
          props={props}
          first={n === 0}
          last={n === z.inputs.length - 1}
        />
      ))}
      {!z.inputs.length && <EmptyZone kind={z.kind} />}
      {!props.readOnly && z.kind !== "common" && (
        <Button
          className="reg-canvas-box-add"
          aria-label="이 Group에 Input 추가"
          type="link"
          size="small"
          icon={<PlusOutlined />}
          onClick={() => props.onAddInput(z.section.uid, z.kind === "group" ? z.name : undefined)}
        >
          이 Group에 Input 추가
        </Button>
      )}
      <DropEnd
        node={{
          kind: "end",
          uid: `end:${zoneId(z)}`,
          label: `${z.name} 끝`,
          zone: zoneId(z),
          zoneKind: z.kind,
        }}
        props={props}
      />
    </>
  );
}

function InputNode({
  input: i,
  zone: z,
  props,
  first,
  last,
}: {
  input: EInput;
  zone: CanvasZone;
  props: CanvasProps;
  first: boolean;
  last: boolean;
}) {
  const { ref, className, handle } = useCanvasNode(
    { kind: "input", uid: i.uid, label: i.label, zone: zoneId(z), zoneKind: z.kind },
    props,
  );
  const selected = props.selected === i.uid;
  const summary = cardSummary(i, {
    attrDefs: props.attrDefs ?? [],
    pluginLabel: props.pluginLabel ?? (() => undefined),
    optionApiLabel: props.optionApiLabel,
    optionApiRequired: props.optionApiRequired,
    rejected: props.errorKeys.has(i.inputKey),
  });
  return (
    <div
      ref={ref}
      data-node
      className={`reg-canvas-input ${props.selected === i.uid ? "reg-canvas-selected" : ""} ${className}`}
    >
      {handle}
      <button
        type="button"
        className="reg-canvas-select"
        data-select-uid={i.uid}
        aria-label={i.label}
        aria-pressed={props.selected === i.uid}
        onClick={() => props.onSelect(i.uid)}
        onKeyDown={(event) => {
          if (
            event.altKey &&
            !props.readOnly &&
            props.selected === i.uid &&
            (event.key === "ArrowUp" || event.key === "ArrowDown")
          ) {
            event.preventDefault();
            if (event.key === "ArrowUp" ? !first : !last)
              props.onMove(i.uid, event.key === "ArrowUp" ? -1 : 1);
          }
        }}
      >
        <span className="reg-canvas-card-icon" aria-hidden="true">
          {TYPE_ICON[i.type]}
        </span>
        <span className="reg-canvas-card-body">
          <span className="reg-canvas-label">
            <span title={i.label} className="reg-canvas-card-name">
              {i.label}
            </span>
            {i.required && <Tag className="reg-canvas-tag">필수 입력</Tag>}
          </span>
          <span className="reg-canvas-card-type">
            {`${props.typeNames?.[i.type] ?? i.type} · ${typeDescription(i)}`}
          </span>
          <span className="reg-canvas-card-summary">
            {summary.needs && (
              <Tag
                className="reg-canvas-tag"
                style={{
                  background: STATE.need.bg,
                  color: STATE.need.fg,
                  borderColor: "transparent",
                }}
              >
                {summary.needs}
              </Tag>
            )}
            {summary.query && <Tag className="reg-canvas-tag">조회 쿼리</Tag>}
            {summary.api && <Tag className="reg-canvas-tag">API</Tag>}
            {summary.text && <span>{summary.text}</span>}
            {summary.defaultName && (
              <Tag
                className="reg-canvas-tag"
                style={{
                  background: C.defaultBg,
                  color: C.defaultText,
                  borderColor: "transparent",
                }}
              >
                {`기본값 ${summary.defaultName}`}
              </Tag>
            )}
            {i.reuse?.mode === "LINK" && (
              <SourceBadge kind="link" from={i.reuse.systemName ?? i.reuse.systemCode} />
            )}
          </span>
        </span>
        <span className="reg-canvas-card-go">
          {selected ? (
            "설정 중"
          ) : (
            <>
              설정하기
              <RightOutlined />
            </>
          )}
        </span>
      </button>
      {!props.readOnly && (
        <MoveMenu
          label={i.label}
          first={first}
          last={last}
          onMove={(dir) => props.onMove(i.uid, dir)}
          onRemove={() => props.onRemove(i.uid)}
        />
      )}
    </div>
  );
}

function DropEnd({ node, props }: { node: Node; props: CanvasProps }) {
  const { setNodeRef, isOver } = useDroppable({
    id: node.uid,
    data: { node },
    disabled: props.readOnly,
  });
  const source = props.dragNode;
  const visible = source && (node.kind !== "groupEnd" || source.kind === node.zoneKind);
  const reason = props.dropRejected;
  return (
    <div
      ref={setNodeRef}
      data-dnd-id={node.uid}
      data-drop-end={node.zone}
      className={`reg-canvas-drop-end ${node.kind === "groupEnd" ? "reg-canvas-group-end" : ""} ${visible ? "reg-canvas-drop-end-active" : ""} ${isOver ? (reason ? "reg-canvas-drop-rejected" : "reg-canvas-drop-over") : ""}`}
      aria-hidden="true"
    >
      {visible && node.kind !== "groupEnd" ? node.label : "\u00a0"}
    </div>
  );
}

function MoveMenu({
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
    <Dropdown
      trigger={["click"]}
      menu={{
        items: [
          { key: "up", label: "위로", disabled: first },
          { key: "down", label: "아래로", disabled: last },
          { type: "divider" },
          { key: "remove", label: "삭제", danger: true },
        ],
        onClick: ({ key }) => (key === "remove" ? onRemove() : onMove(key === "up" ? -1 : 1)),
      }}
    >
      <Button
        className="reg-canvas-more"
        size="small"
        type="text"
        icon={<MoreOutlined />}
        aria-label={`${label} 더보기`}
      />
    </Dropdown>
  );
}
