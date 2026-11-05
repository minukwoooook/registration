import { DownOutlined, HolderOutlined, MoreOutlined, PlusOutlined } from "@ant-design/icons";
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
import { C } from "../../app/theme";
import { SourceBadge } from "../../components/SourceBadge";
import { ItemAdder } from "../registrations/InputForm";
import { ZoneBox } from "../registrations/ZoneBox";
import { COMMON, zonesOf, type Zone } from "../registrations/zones";
import {
  canMoveInput,
  groupNodeId,
  moveGroupTo,
  moveInputTo,
  moveSectionTo,
  type EditorState,
  type EInput,
  type ESection,
} from "./definitionModel";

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
  /** Type codes of User Defined Item Types: their zones show the PM's add area (P9zq). */
  userDefinedTypes?: string[];
};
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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [dragging, setDragging] = useState<Node | null>(null);
  const [dropRejected, setDropRejected] = useState(false);
  const canvasProps = { ...props, dragNode: dragging ?? undefined, dropRejected };
  const [notice, setNotice] = useState("");
  const position = ({ active, over }: { active: Active; over: Over | null }) => {
    const result = drop(state, active, over);
    if (result.reason) return `놓을 수 없는 위치입니다. ${result.reason}`;
    const source = active.data.current?.node as Node;
    const target = over?.data.current?.node as Node;
    if (source.kind !== "input") {
      const peers =
        source.kind === "group"
          ? (result.next.find((s) => !s.subcatType)?.groups ?? [])
          : result.next.filter((s) => s.subcatType).map((s) => s.uid);
      const at = peers.indexOf(source.kind === "group" ? source.label : source.uid) + 1;
      return `${source.kind === "group" ? "Input Group" : "Item별 Input Group"}의 ${at}번째 위치`;
    }
    const z = shown.find((z) => zoneId(z) === target.zone)!;
    const inputs = result.next
      .find((s) => s.uid === z.section.uid)!
      .inputs.filter(
        (i) => z.kind === "item" || (i.inputGroup ?? null) === (z.kind === "group" ? z.name : null),
      );
    return `${z.name}의 ${inputs.findIndex((i) => i.uid === source.uid) + 1}번째 위치`;
  };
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
      onDragEnd={({ active, over }) => {
        const result = drop(state, active, over);
        if (result.next !== state) props.onReorder(result.next);
        setDragging(null);
        setNotice(result.reason ?? "");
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
      <div className="reg-form-sheet">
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
  return (
    <div
      className={`reg-canvas-zone ${props.selected === id ? "reg-canvas-selected" : ""} ${className}`}
    >
      <ZoneBox
        name={z.name}
        selected={props.selected === id}
        onSelect={() => props.onSelect(id)}
        headRef={ref}
        leading={handle}
        extra={
          <>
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
          </>
        }
      >
        <Inputs zone={z} props={props} />
      </ZoneBox>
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
      {!z.inputs.length && <div style={{ color: C.muted }}>아직 Input이 없습니다</div>}
      {!z.inputs.length && !props.readOnly && (
        <Button
          aria-label="첫 Input 추가"
          type="dashed"
          icon={<PlusOutlined />}
          onClick={() => props.onAddInput(z.section.uid, z.kind === "group" ? z.name : undefined)}
        >
          첫 Input 추가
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
        <span className="reg-canvas-label">
          <span
            title={i.label}
            style={{
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {i.label}
          </span>
          {i.required && <span style={{ color: C.required }}>*</span>}
          <span style={{ color: C.muted, fontSize: 11, marginLeft: "auto" }}>{i.type}</span>
          {props.errorKeys.has(i.inputKey) && <Tag color="error">오류</Tag>}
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
