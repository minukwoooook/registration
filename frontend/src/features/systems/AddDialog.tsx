import { Button, Form, Input, Modal, Radio, Select, Space, Tag, Typography } from "antd";
import { ArrowRightOutlined } from "@ant-design/icons";
import { useState } from "react";
import { Link } from "react-router";
import type { InputType, Lookups, Scope, SubcatType } from "../../api/types";
import { COMMON, zonesOf } from "../registrations/zones";
import { KeyHelp } from "./KeyHelp";
import { keyFromName } from "./keyGen";
import { TYPE_DESCRIPTION, TYPE_ICON } from "./inputTypes";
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
  /** Which dialog: the head row has one button for each (screens.md → S8 → 추가). */
  kind: "input" | "group";
  state: EditorState;
  lookups: Lookups;
  scope: Scope;
  selected: string | null;
  /** Started from a Group: the Input goes there, without asking. */
  initial?: InputTarget;
  onCancel: () => void;
  onAddInput: (target: InputTarget, input: NewInput) => void;
  onAddGroup: (name: string) => void;
  onAddSection: (section: NewSection) => void;
};

export function AddDialog(p: Props) {
  return p.kind === "input" ? <InputDialog {...p} /> : <GroupDialog {...p} />;
}

function InputDialog(p: Props) {
  const common = p.state.find((s) => !s.subcatType);
  const zones =
    zonesOf<EInput, ESection>(p.state, { keepEmpty: true, groupOrder: common?.groups }) ??
    (common
      ? [{ kind: "common" as const, name: COMMON, section: common, inputs: common.inputs }]
      : []);
  const idOf = (z: (typeof zones)[number]) =>
    z.kind === "group" ? groupNodeId(z.name) : z.section.uid;
  const keys = takenKeys(p.state);
  const fixed = zones.find((z) => z.kind !== "common" && idOf(z) === p.initial?.zone);
  const [zone, setZone] = useState(
    () =>
      p.initial?.zone ??
      idOf(
        zones.find((z) => idOf(z) === p.selected || z.inputs.some((i) => i.uid === p.selected)) ??
          zones[0],
      ),
  );
  const input = useSuggestedKey((name) => keyFromName(name, "in_", keys.inputs));
  const [inputType, setInputType] = useState<InputType>("TEXT");
  const inputKeyError = keyError(input.key, keys.inputs, !!input.name);
  // The Key is made from the name; its field shows only once it cannot be, and then stays.
  const [showKey, setShowKey] = useState(false);
  if (!showKey && !!input.name.trim() && !!inputKeyError) setShowKey(true);
  const ready =
    !!input.name.trim() && !inputKeyError && !!input.key && zones.some((z) => idOf(z) === zone);
  const add = () => {
    if (!ready) return;
    p.onAddInput(
      { zone },
      {
        label: input.name.trim(),
        inputKey: input.key,
        type: inputType,
        keyFollowsName: !input.edited,
      },
    );
  };
  const types = p.lookups.codes.INPUT_TYPE ?? [];
  return (
    <Modal
      open
      title="Input 추가"
      width={640}
      onCancel={p.onCancel}
      footer={
        <Space>
          <Button onClick={p.onCancel}>취소</Button>
          <Button
            type="primary"
            disabled={!ready}
            onClick={add}
            aria-label="추가하고 설정하기"
            icon={<ArrowRightOutlined />}
            iconPlacement="end"
          >
            추가하고 설정하기
          </Button>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary">
        사용자에게 받을 정보 한 가지를 만듭니다.
      </Typography.Paragraph>
      <Form layout="vertical">
        <Form.Item
          label="Input 이름"
          required
          htmlFor="new-in-label"
          validateStatus={input.name && !input.name.trim() ? "error" : undefined}
          help={input.name && !input.name.trim() ? "Input 이름을 입력하세요" : undefined}
        >
          <Input
            id="new-in-label"
            autoFocus
            placeholder="예: 실행 환경, Jira Project Key"
            value={input.name}
            onChange={(e) => input.setName(e.target.value)}
          />
        </Form.Item>
        <Form.Item label="어떤 방식으로 받을까요?">
          <Radio.Group
            value={inputType}
            onChange={(e) => setInputType(e.target.value)}
            className="reg-add-type-cards"
          >
            {types.map((c) => (
              <Radio key={c.code} value={c.code}>
                <span className="reg-add-type-icon" aria-hidden="true">
                  {TYPE_ICON[c.code as InputType]}
                </span>
                <strong>{c.name}</strong>
                <div className="reg-add-kind-description">
                  {TYPE_DESCRIPTION[c.code as InputType]}
                </div>
              </Radio>
            ))}
          </Radio.Group>
        </Form.Item>
        {fixed ? (
          <div className="reg-add-fixed-zone">
            <strong>{fixed.name}</strong>
            <div>이 Group의 Input으로 추가합니다.</div>
          </div>
        ) : (
          zones.length > 1 && (
            <Form.Item label="추가할 위치" htmlFor="new-in-zone">
              <Select
                id="new-in-zone"
                value={zone}
                onChange={setZone}
                options={zones.map((z) => {
                  const label =
                    z.kind === "common"
                      ? `${COMMON} · 별도 Group 없음`
                      : z.name + (z.kind === "item" ? " · Item마다 입력" : "");
                  return { value: idOf(z), label, title: label };
                })}
              />
            </Form.Item>
          )
        )}
        {showKey && (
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
        )}
      </Form>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        추가한 뒤 오른쪽에서 이름과 필요한 값 규칙을 정할 수 있어요.
      </Typography.Text>
    </Modal>
  );
}

function GroupDialog(p: Props) {
  const keys = takenKeys(p.state);
  const section = useSuggestedKey((name) => keyFromName(name, "sec_", keys.sections));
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
  const sectionKeyError = keyError(section.key, keys.sections, !!section.name);
  const groupError = groupName ? zoneNameError(p.state, groupName, { kind: "group" }) : null;
  const itemName = type?.userDefined ? section.name.trim() : (type?.typeName ?? "");
  const itemError = itemName ? zoneNameError(p.state, itemName, { kind: "item" }) : null;
  const ready =
    kind === "once"
      ? !!groupName && !groupError
      : !!type &&
        !whyNot(type) &&
        !!itemName &&
        !itemError &&
        (!type.userDefined || (!!section.key && !sectionKeyError));
  const add = () => {
    if (!ready) return;
    if (kind === "once") p.onAddGroup(groupName);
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
      title="Input을 Group으로 묶기"
      width={640}
      onCancel={p.onCancel}
      footer={
        <Space>
          <Button onClick={p.onCancel}>취소</Button>
          <Button type="primary" disabled={!ready} onClick={add}>
            Group 만들기
          </Button>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary">
        Group은 관련된 Input을 묶는 영역입니다. 실제로 받을 정보는 Group 안의 Input으로 만듭니다.
      </Typography.Paragraph>
      <Form layout="vertical">
        <Form.Item label="어떻게 묶을까요?">
          <Radio.Group
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="reg-add-group-kind"
          >
            <Radio value="once">
              <strong>관련된 Input을 한곳에 모으기</strong>
              <div className="reg-add-kind-description">
                Input Group · 실행 환경과 실행 모드를 &apos;실행 설정&apos;으로 묶습니다. 값은 한 번
                입력합니다.
              </div>
            </Radio>
            <Radio value="item">
              <strong>Item마다 같은 Input 받기</strong>
              <div className="reg-add-kind-description">
                Item별 Input Group · 사용자가 이름 붙인 각 Item에 같은 정보를 받습니다.
              </div>
            </Radio>
          </Radio.Group>
        </Form.Item>
        {kind === "once" ? (
          <Form.Item
            label="Group 이름"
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
                  label="Group 이름"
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
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Group만 먼저 만들 수 있습니다. 기존 Input은 나중에 끌어 놓으세요.
      </Typography.Text>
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
