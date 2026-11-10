import { Button, Form, Input, Modal, Radio, Select, Space, Tag, Typography } from "antd";
import { FolderAddOutlined, FormOutlined } from "@ant-design/icons";
import { useId, useState } from "react";
import { Link } from "react-router";
import type { InputType, Lookups, Scope, SubcatType } from "../../api/types";
import { COMMON, zonesOf } from "../registrations/zones";
import { KeyHelp } from "./KeyHelp";
import { keyFromName } from "./keyGen";
import {
  groupNodeId,
  takenKeys,
  zoneNameError,
  type EditorState,
  type EInput,
  type ESection,
  type InputTarget,
} from "./definitionModel";

export type NewInput = {
  inputKey: string;
  type: InputType;
  label: string;
  keyFollowsName: boolean;
};
export type NewSection = {
  sectionKey: string;
  name: string;
  subcatType: string;
  keyFollowsName: boolean;
};

type Props = {
  state: EditorState;
  lookups: Lookups;
  scope: Scope;
  selected: string | null;
  initial?: InputTarget;
  onCancel: () => void;
  onAddInput: (target: InputTarget, input: NewInput) => void;
  onAddGroup: (name: string) => void;
  onAddSection: (section: NewSection) => void;
};

/** Back changes the form inside one Modal; its fields stay mounted in this state. */
export function AddDialog(p: Props) {
  const choiceId = useId();
  const common = p.state.find((s) => !s.subcatType);
  const zones =
    zonesOf<EInput, ESection>(p.state, { keepEmpty: true, groupOrder: common?.groups }) ??
    (common
      ? [{ kind: "common" as const, name: COMMON, section: common, inputs: common.inputs }]
      : []);
  const idOf = (z: (typeof zones)[number]) =>
    z.kind === "group" ? groupNodeId(z.name) : z.section.uid;
  const keys = takenKeys(p.state);
  const [step, setStep] = useState<"choose" | "input" | "group">(p.initial ? "input" : "choose");
  const [zone, setZone] = useState(
    () =>
      p.initial?.zone ??
      idOf(
        zones.find((z) => idOf(z) === p.selected || z.inputs.some((i) => i.uid === p.selected)) ??
          zones[0],
      ),
  );
  const input = useSuggestedKey((name) => keyFromName(name, "in_", keys.inputs));
  const section = useSuggestedKey((name) => keyFromName(name, "sec_", keys.sections));
  const [inputType, setInputType] = useState<InputType>("TEXT");
  const [kind, setKind] = useState("once");
  const [groupName, setGroupName] = useState("");
  const [typeCode, setTypeCode] = useState<string>();
  const type = p.lookups.subcatTypes.find((t) => t.typeCode === typeCode);
  const used = new Set(p.state.map((s) => s.subcatType));
  const whyNot = (t: SubcatType) =>
    p.scope === "P" && t.needRevision
      ? "P System에서 쓸 수 없음"
      : !t.userDefined && used.has(t.typeCode)
        ? "이미 있음"
        : null;
  const inputKeyError = keyError(input.key, keys.inputs, !!input.name);
  const sectionKeyError = keyError(section.key, keys.sections, !!section.name);
  const groupError = groupName ? zoneNameError(p.state, groupName, { kind: "group" }) : null;
  const itemName = type?.userDefined ? section.name.trim() : (type?.typeName ?? "");
  const itemError = itemName ? zoneNameError(p.state, itemName, { kind: "item" }) : null;
  const ready =
    step === "input"
      ? !!input.name.trim() && !inputKeyError && !!input.key && zones.some((z) => idOf(z) === zone)
      : kind === "once"
        ? !!groupName && !groupError
        : !!type &&
          !whyNot(type) &&
          !!itemName &&
          !itemError &&
          (!type.userDefined || (!!section.key && !sectionKeyError));

  const add = () => {
    if (!ready) return;
    if (step === "input")
      p.onAddInput(
        { zone },
        {
          label: input.name.trim(),
          inputKey: input.key,
          type: inputType,
          keyFollowsName: !input.edited,
        },
      );
    else if (kind === "once") p.onAddGroup(groupName);
    else if (type)
      p.onAddSection({
        name: itemName,
        sectionKey: type.userDefined
          ? section.key
          : keyFromName(type.typeCode, "sec_", keys.sections),
        subcatType: type.typeCode,
        keyFollowsName: type.userDefined && !section.edited,
      });
  };

  return (
    <Modal
      open
      title={
        step === "choose" ? "무엇을 추가할까요?" : step === "input" ? "Input 추가" : "Group 추가"
      }
      width={640}
      onCancel={p.onCancel}
      footer={
        step === "choose" ? null : (
          <Space>
            <Button onClick={() => setStep("choose")}>뒤로</Button>
            <Button onClick={p.onCancel}>취소</Button>
            <Button type="primary" disabled={!ready} onClick={add}>
              추가
            </Button>
          </Space>
        )
      }
    >
      {step === "choose" ? (
        <>
          <Typography.Paragraph type="secondary">
            현재 위치: {zones.find((z) => idOf(z) === zone)?.name ?? COMMON}
          </Typography.Paragraph>
          <div className="reg-add-choices">
            <Button
              className="reg-add-choice"
              aria-label="Input 추가"
              aria-describedby={`${choiceId}-input`}
              onClick={() => setStep("input")}
            >
              <FormOutlined aria-hidden />
              <strong>Input 추가</strong>
              <span id={`${choiceId}-input`}>
                텍스트, 목록 선택, 조회 후 선택, 체크로 받을 정보를 만듭니다.
              </span>
            </Button>
            <Button
              className="reg-add-choice"
              aria-label="Group 추가"
              aria-describedby={`${choiceId}-group`}
              onClick={() => setStep("group")}
            >
              <FolderAddOutlined aria-hidden />
              <strong>Group 추가</strong>
              <span id={`${choiceId}-group`}>
                공통 Input을 묶거나, Item마다 같은 Input을 받습니다.
              </span>
            </Button>
          </div>
        </>
      ) : step === "input" ? (
        <Form layout="vertical">
          <Form.Item
            label="라벨"
            htmlFor="new-in-label"
            validateStatus={input.name && !input.name.trim() ? "error" : undefined}
            help={input.name && !input.name.trim() ? "라벨을 입력하세요" : undefined}
          >
            <Input
              id="new-in-label"
              autoFocus
              value={input.name}
              onChange={(e) => input.setName(e.target.value)}
            />
          </Form.Item>
          <Form.Item label="타입" htmlFor="new-in-type">
            <Select
              id="new-in-type"
              value={inputType}
              onChange={setInputType}
              options={(p.lookups.codes.INPUT_TYPE ?? []).map((c) => ({
                value: c.code,
                label: c.name,
                title: c.name,
              }))}
            />
          </Form.Item>
          <Form.Item label="추가할 위치" htmlFor="new-in-zone">
            <Select
              id="new-in-zone"
              value={zone}
              onChange={setZone}
              options={zones.map((z) => ({
                value: idOf(z),
                label: z.name + (z.kind === "item" ? " · Item마다 입력" : ""),
                title: z.name,
              }))}
            />
          </Form.Item>
          <Form.Item
            label="Input Key"
            htmlFor="new-in-key"
            validateStatus={inputKeyError ? "error" : undefined}
            help={inputKeyError}
            extra={<KeyHelp kind="input" value={input.key} />}
          >
            <Input
              id="new-in-key"
              value={input.key}
              onChange={(e) => input.setKey(e.target.value)}
            />
          </Form.Item>
        </Form>
      ) : (
        <Form layout="vertical">
          <Form.Item label="이 정보는 몇 번 입력받나요?">
            <Radio.Group
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="reg-add-group-kind"
            >
              <Radio value="once">
                <strong>한 번 입력받기</strong>
                <div className="reg-add-kind-name">Input Group</div>
                <div className="reg-add-kind-description">한 번만 입력할 정보를 묶습니다.</div>
                <div className="reg-add-example" aria-hidden="true">
                  <div className="reg-add-example-box">
                    Environment
                    <div className="reg-add-example-input">Workspace Path</div>
                  </div>
                </div>
              </Radio>
              <Radio value="item">
                <strong>Item마다 입력받기</strong>
                <div className="reg-add-kind-name">Item별 Input Group</div>
                <div className="reg-add-kind-description">
                  Item마다 같은 정보를 반복해서 받습니다.
                </div>
                <div className="reg-add-example" aria-hidden="true">
                  {["CPU", "GPU"].map((name) => (
                    <div className="reg-add-example-box" key={name}>
                      {name}
                      <div className="reg-add-example-input">Config Path</div>
                    </div>
                  ))}
                </div>
              </Radio>
            </Radio.Group>
          </Form.Item>
          {kind === "once" ? (
            <Form.Item
              label="이름"
              htmlFor="new-ig-name"
              validateStatus={groupError ? "error" : undefined}
              help={groupError}
            >
              <Input
                id="new-ig-name"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
            </Form.Item>
          ) : (
            <>
              <Form.Item
                label="Item Type"
                htmlFor="new-grp-subcat"
                extra={
                  <>
                    원하는 Item Type이 없으면 <Link to="/admin/settings?tab=subcat">기준 정보</Link>
                    에서 추가하세요.
                  </>
                }
              >
                <Select
                  id="new-grp-subcat"
                  value={typeCode}
                  onChange={setTypeCode}
                  placeholder="Item을 무엇으로 나눌지 고르세요"
                  options={p.lookups.subcatTypes.map((t) => ({
                    value: t.typeCode,
                    title: t.typeName,
                    disabled: !!whyNot(t),
                    label: (
                      <Space size={4}>
                        {t.typeName}
                        {whyNot(t) && <Tag>{whyNot(t)}</Tag>}
                      </Space>
                    ),
                  }))}
                />
              </Form.Item>
              {type?.userDefined && (
                <>
                  <Form.Item
                    label="이름"
                    htmlFor="new-grp-name"
                    validateStatus={itemError ? "error" : undefined}
                    help={itemError}
                  >
                    <Input
                      id="new-grp-name"
                      value={section.name}
                      onChange={(e) => section.setName(e.target.value)}
                    />
                  </Form.Item>
                  <Form.Item
                    label="Section Key"
                    htmlFor="new-grp-key"
                    validateStatus={sectionKeyError ? "error" : undefined}
                    help={sectionKeyError}
                    extra={<KeyHelp kind="section" value={section.key} />}
                  >
                    <Input
                      id="new-grp-key"
                      value={section.key}
                      onChange={(e) => section.setKey(e.target.value)}
                    />
                  </Form.Item>
                </>
              )}
              {!type?.userDefined && itemError && (
                <Typography.Text type="danger">{itemError}</Typography.Text>
              )}
            </>
          )}
        </Form>
      )}
    </Modal>
  );
}

function keyError(key: string, taken: Set<string>, named: boolean) {
  if (!key) return named ? "Key를 만들 수 없습니다. Input Key를 직접 입력하세요" : null;
  if (!/^[a-z][a-z0-9_]{0,29}$/.test(key))
    return "영문 소문자로 시작하는 소문자·숫자·밑줄 30자 이내로 입력하세요";
  return taken.has(key) ? "이미 쓰는 Key입니다" : null;
}

function useSuggestedKey(suggest: (name: string) => string) {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [edited, setEdited] = useState(false);
  return {
    name,
    key,
    edited,
    setName: (value: string) => {
      setName(value);
      if (!edited) setKey(suggest(value));
    },
    setKey: (value: string) => {
      setKey(value);
      setEdited(value !== "");
    },
  };
}
