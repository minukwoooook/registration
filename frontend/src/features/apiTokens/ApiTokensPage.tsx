import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Radio,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  message,
} from "antd";
import { useState, type ReactNode } from "react";
import { ApiError, apiFetch } from "../../api/client";
import type { ExtTokenIssued, ExtTokenRow, UserSummary } from "../../api/types";
import { PageHeader } from "../../components/Page";
import { C, MONO, STATE } from "../../app/theme";

// S13 API Token 관리 (screens.md → S13, ADR-0050): one table, one row per token. No call record
// or totals here: those are read from the DB.

const KEY = ["admin", "ext-tokens"];

type Kind = "SYSTEM" | "USER";
type Filter = "ALL" | Kind;

const KIND_LABEL: Record<string, string> = { LEGACY: "공유 키", SYSTEM: "시스템", USER: "사용자" };
const STATE_LOOK: Record<string, { label: string; bg: string; fg: string }> = {
  VALID: { label: "유효", ...STATE.ok },
  EXPIRED: { label: "만료", ...STATE.warn },
  REVOKED: { label: "폐기", ...STATE.end },
  OFF: { label: "사용 중지", ...STATE.off },
  USE: { label: "사용", ...STATE.progress },
};

const time = (at: string | null | undefined) => (at ? at.slice(0, 16).replace("T", " ") : "─");
const person = (id: string | null, name: string | null) =>
  id ? (name ? `${name} (${id})` : id) : "─";
const errorText = (e: unknown) => {
  if (e instanceof ApiError && e.fields.some((f) => f.reason === "TOKEN_KEY_MISSING")) {
    return "서버에 토큰 암호화 키(EXT_TOKEN_KEY)가 설정되지 않았습니다.";
  }
  return e instanceof ApiError ? e.message : "처리하지 못했습니다";
};
const rowKey = (r: ExtTokenRow) => `${r.clientId}-${r.token?.tokenId ?? "none"}`;

function StateTag({ look }: { look: keyof typeof STATE_LOOK }) {
  const s = STATE_LOOK[look];
  return (
    <span
      style={{ fontSize: 11, background: s.bg, color: s.fg, borderRadius: 5, padding: "3px 8px" }}
    >
      {s.label}
    </span>
  );
}

type Dialog =
  | { kind: "issue" }
  | { kind: "reissue"; row: ExtTokenRow }
  | { kind: "edit"; row: ExtTokenRow }
  | null;

export function ApiTokensPage() {
  const qc = useQueryClient();
  const rows = useQuery({
    queryKey: KEY,
    queryFn: () => apiFetch<ExtTokenRow[]>("/admin/ext-tokens"),
  });
  const [filter, setFilter] = useState<Filter>("ALL");
  const [shown, setShown] = useState<{ key: string; token: string } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });

  const all = rows.data ?? [];
  const visible = all.filter((r) => filter === "ALL" || r.type === "LEGACY" || r.type === filter);
  const tokenCount = visible.filter((r) => r.token).length;
  const tokensOf = (clientId: number) =>
    all.filter((r) => r.clientId === clientId && r.token).length;

  const reveal = useMutation({
    mutationFn: (r: ExtTokenRow) =>
      apiFetch<{ token: string }>(
        `/admin/ext-clients/${r.clientId}/tokens/${r.token!.tokenId}/reveal`,
        { method: "POST" },
      ),
    onSuccess: (out, r) => setShown({ key: rowKey(r), token: out.token }),
    onError: (e) => message.error(errorText(e)),
  });
  const revoke = useMutation({
    mutationFn: (r: ExtTokenRow) =>
      apiFetch(`/admin/ext-clients/${r.clientId}/tokens/${r.token!.tokenId}/revoke`, {
        method: "POST",
      }),
    onSuccess: (_out, r) => {
      if (shown?.key === rowKey(r)) setShown(null);
      return refresh();
    },
    onError: (e) => message.error(errorText(e)),
  });
  const confirmRevoke = (r: ExtTokenRow) =>
    Modal.confirm({
      title: "토큰을 폐기할까요?",
      content: "이 토큰으로 부르는 호출은 거부됩니다. 되돌릴 수 없습니다.",
      okText: "폐기",
      okButtonProps: { danger: true },
      cancelText: "취소",
      onOk: () => revoke.mutateAsync(r),
    });
  const tokenCell = (r: ExtTokenRow): ReactNode => {
    if (r.type === "LEGACY") {
      return <span style={{ color: C.muted }}>서버 설정 (EXTERNAL_API_TOKEN)</span>;
    }
    const t = r.token;
    if (!t) return "─";
    if (shown?.key === rowKey(r)) {
      return (
        <Space
          size={6}
          style={{
            background: C.primarySoft,
            border: `1px solid ${C.primaryDashed}`,
            borderRadius: 6,
            padding: "3px 6px 3px 10px",
          }}
        >
          <code style={{ fontFamily: MONO }}>{shown.token}</code>
          <Button size="small" onClick={() => copyToken(shown.token)}>
            복사
          </Button>
          <Button size="small" onClick={() => setShown(null)}>
            숨기기
          </Button>
        </Space>
      );
    }
    return (
      <Space size={8}>
        <code style={{ fontFamily: MONO, color: C.textStrong }}>{t.prefix}••••••••</code>
        {t.viewable && (
          <Button
            size="small"
            loading={reveal.isPending && reveal.variables === r}
            onClick={() => reveal.mutate(r)}
          >
            보기
          </Button>
        )}
      </Space>
    );
  };

  const stateOf = (r: ExtTokenRow): keyof typeof STATE_LOOK => {
    if (r.type === "LEGACY") return r.use ? "USE" : "OFF";
    if (r.token?.state === "REVOKED") return "REVOKED";
    if (!r.use) return "OFF";
    return (r.token?.state ?? "VALID") as keyof typeof STATE_LOOK;
  };

  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <PageHeader
        title="API Token 관리"
        description="외부 조회 API를 호출하는 시스템과 사용자에게 토큰을 발급합니다. 모든 호출은 토큰별로 기록됩니다."
        actions={
          <Button type="primary" onClick={() => setDialog({ kind: "issue" })}>
            + Token 발급
          </Button>
        }
      />
      <div className="reg-panel">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "16px 20px",
            flexWrap: "wrap",
          }}
        >
          <Segmented<Filter>
            size="small"
            aria-label="주체"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: "전체" },
              { value: "SYSTEM", label: "시스템" },
              { value: "USER", label: "사용자" },
            ]}
          />
          <span style={{ flexGrow: 1 }} />
          <span style={{ fontSize: 11, color: C.muted }}>토큰 {tokenCount}개</span>
        </div>
        <Table<ExtTokenRow>
          rowKey={rowKey}
          size="small"
          pagination={false}
          loading={rows.isPending}
          dataSource={visible}
          scroll={{ x: true }}
          style={{ whiteSpace: "nowrap" }}
          columns={[
            {
              title: "주체",
              render: (_, r) => (
                <span
                  className="reg-kind"
                  style={{
                    fontSize: 11,
                    color: C.textSub,
                    background: C.chipBg,
                    borderRadius: 4,
                    padding: "2px 7px",
                  }}
                >
                  {KIND_LABEL[r.type] ?? r.type}
                </span>
              ),
            },
            {
              title: "이름",
              render: (_, r) => (
                <span
                  style={{
                    fontWeight: 550,
                    color: r.token?.state === "REVOKED" ? C.doneText : C.text,
                  }}
                >
                  {r.name}
                </span>
              ),
            },
            {
              title: "사용자 · 담당자",
              render: (_, r) => (
                <span>
                  {r.type === "USER"
                    ? person(r.userId, r.userName)
                    : person(r.ownerId, r.ownerName)}
                  {r.userMissing && (
                    <Tooltip title="퇴사 등으로 사용자 정보가 없습니다. 필요하면 사용 중지하세요.">
                      <Tag color="warning" style={{ marginLeft: 6 }}>
                        HR 정보에 없음
                      </Tag>
                    </Tooltip>
                  )}
                </span>
              ),
            },
            { title: "토큰", render: (_, r) => tokenCell(r) },
            { title: "상태", render: (_, r) => <StateTag look={stateOf(r)} /> },
            {
              title: "만료일",
              render: (_, r) =>
                r.type === "LEGACY" || !r.token ? "─" : (r.token.expiresOn ?? "없음"),
            },
            {
              title: "마지막 호출",
              render: (_, r) => time(r.type === "LEGACY" ? r.lastCalledAt : r.token?.lastCalledAt),
            },
            {
              title: "동작",
              render: (_, r) => {
                const live = r.type !== "LEGACY" && r.token && r.token.state !== "REVOKED";
                return (
                  <Space size={6}>
                    {live && (
                      <Button size="small" onClick={() => setDialog({ kind: "reissue", row: r })}>
                        재발급
                      </Button>
                    )}
                    <Button size="small" onClick={() => setDialog({ kind: "edit", row: r })}>
                      수정
                    </Button>
                    {live && (
                      <Button size="small" danger onClick={() => confirmRevoke(r)}>
                        폐기
                      </Button>
                    )}
                  </Space>
                );
              },
            },
          ]}
        />
      </div>
      {dialog?.kind === "issue" && (
        <IssueDialog onClose={() => setDialog(null)} onIssued={refresh} />
      )}
      {dialog?.kind === "reissue" && (
        <ReissueDialog row={dialog.row} onClose={() => setDialog(null)} onIssued={refresh} />
      )}
      {dialog?.kind === "edit" && (
        <EditDialog
          row={dialog.row}
          tokens={tokensOf(dialog.row.clientId)}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            refresh();
          }}
        />
      )}
    </Space>
  );
}

/** "Token 발급 완료": the token text, shown in the dialog that issued it. */
function Issued({ issued, title }: { issued: ExtTokenIssued; title: string }) {
  const r = issued.row;
  return (
    <Space orientation="vertical" size={14} style={{ width: "100%" }}>
      <Alert
        type="success"
        message={`${r.name} · ${KIND_LABEL[r.type]}`}
        description={`${title}. 만료일 ${r.token?.expiresOn ?? "없음"}.`}
      />
      <Form layout="vertical">
        <Form.Item
          label="발급한 토큰"
          extra="호출할 때 Authorization: Bearer <토큰> 헤더로 보냅니다. 나중에 표의 [보기]에서 다시 볼 수 있습니다."
        >
          <Space.Compact style={{ width: "100%" }}>
            <Input
              aria-label="발급한 토큰"
              readOnly
              value={issued.token}
              style={{ fontFamily: MONO }}
            />
            <Button onClick={() => copyToken(issued.token)}>복사</Button>
          </Space.Compact>
        </Form.Item>
      </Form>
    </Space>
  );
}

/** The clipboard API is missing over plain HTTP, so a failed copy says so. */
async function copyToken(text: string) {
  try {
    if (!navigator.clipboard) throw new Error("no clipboard");
    await navigator.clipboard.writeText(text);
    message.success("복사했습니다");
  } catch {
    message.error("복사하지 못했습니다. 토큰을 직접 선택해 복사하세요.");
  }
}

const todayIso = () => new Date().toLocaleDateString("sv-SE");

function ExpiryField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Form.Item
      label="만료일 · 선택"
      htmlFor="ext-expiry"
      extra="비우면 만료되지 않습니다. 그 날까지 쓸 수 있습니다."
    >
      <Input
        id="ext-expiry"
        type="date"
        min={todayIso()}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: 200 }}
      />
    </Form.Item>
  );
}

function IssueDialog({ onClose, onIssued }: { onClose: () => void; onIssued: () => void }) {
  const [kind, setKind] = useState<Kind>("SYSTEM");
  const [name, setName] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [userId, setUserId] = useState<string | undefined>();
  const [description, setDescription] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [q, setQ] = useState("");
  const [issued, setIssued] = useState<ExtTokenIssued | null>(null);
  const users = useQuery({
    queryKey: ["users", q],
    queryFn: () => apiFetch<UserSummary[]>(`/users?q=${encodeURIComponent(q)}`),
    enabled: kind === "USER" && q.trim().length > 0,
  });
  const issue = useMutation({
    mutationFn: () =>
      apiFetch<ExtTokenIssued>("/admin/ext-tokens", {
        method: "POST",
        body: {
          type: kind,
          name,
          ...(kind === "SYSTEM" ? { ownerId: ownerId || null } : { userId }),
          description: description || null,
          expiresOn: expiresOn || null,
        },
      }),
    onSuccess: (out) => {
      setIssued(out);
      onIssued();
    },
    onError: (e) => message.error(errorText(e)),
  });
  const ready = name.trim() !== "" && (kind === "SYSTEM" || !!userId);
  const card = (value: Kind, label: string, help: string) => (
    <Radio
      value={value}
      style={{
        flex: 1,
        alignItems: "flex-start",
        margin: 0,
        border: `1px solid ${kind === value ? C.primary : C.line}`,
        background: kind === value ? C.primarySoft : "#fff",
        borderRadius: 8,
        padding: "12px 14px",
      }}
    >
      <span style={{ display: "block", fontWeight: 600 }}>{label}</span>
      <span style={{ fontSize: 12, color: C.muted }}>{help}</span>
    </Radio>
  );

  return (
    <Modal
      open
      title={issued ? "Token 발급 완료" : "Token 발급"}
      onCancel={onClose}
      mask={{ closable: false }}
      footer={
        issued ? (
          <Button type="primary" onClick={onClose}>
            닫기
          </Button>
        ) : (
          <Space>
            <Button onClick={onClose}>취소</Button>
            <Button
              type="primary"
              disabled={!ready}
              loading={issue.isPending}
              onClick={() => issue.mutate()}
            >
              발급
            </Button>
          </Space>
        )
      }
    >
      {issued ? (
        <Issued issued={issued} title="토큰을 발급했습니다" />
      ) : (
        <Form layout="vertical">
          <Form.Item label="토큰 사용 주체" required>
            <Radio.Group
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              style={{ display: "flex", gap: 10 }}
            >
              {card("SYSTEM", "시스템", "다른 부서 시스템이 서버에서 호출합니다")}
              {card("USER", "사용자", "개인이 스크립트 등에서 호출합니다")}
            </Radio.Group>
          </Form.Item>
          {kind === "SYSTEM" ? (
            <>
              <Form.Item label="시스템 이름" htmlFor="ext-name" required>
                <Input id="ext-name" value={name} onChange={(e) => setName(e.target.value)} />
              </Form.Item>
              <Form.Item label="담당자 · Knox ID" htmlFor="ext-owner">
                <Input
                  id="ext-owner"
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                />
              </Form.Item>
            </>
          ) : (
            <>
              <Form.Item label="이름 · 용도" htmlFor="ext-name" required>
                <Input id="ext-name" value={name} onChange={(e) => setName(e.target.value)} />
              </Form.Item>
              <Form.Item label="사용자" required>
                <Select
                  aria-label="사용자"
                  showSearch={{ filterOption: false, onSearch: setQ }}
                  placeholder="이름이나 Knox ID로 검색"
                  value={userId}
                  onChange={setUserId}
                  notFoundContent={q && !users.isFetching ? "맞는 사용자가 없습니다" : null}
                  options={(users.data ?? []).map((u) => ({
                    value: u.userId,
                    label: `${u.name} (${u.userId})`,
                  }))}
                />
              </Form.Item>
            </>
          )}
          <Form.Item label="설명 · 선택" htmlFor="ext-desc">
            <Input.TextArea
              id="ext-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Form.Item>
          <ExpiryField value={expiresOn} onChange={setExpiresOn} />
        </Form>
      )}
    </Modal>
  );
}

function ReissueDialog({
  row,
  onClose,
  onIssued,
}: {
  row: ExtTokenRow;
  onClose: () => void;
  onIssued: () => void;
}) {
  const [expiresOn, setExpiresOn] = useState("");
  const [issued, setIssued] = useState<ExtTokenIssued | null>(null);
  const issue = useMutation({
    mutationFn: () =>
      apiFetch<ExtTokenIssued>(`/admin/ext-clients/${row.clientId}/tokens`, {
        method: "POST",
        body: { expiresOn: expiresOn || null },
      }),
    onSuccess: (out) => {
      setIssued(out);
      onIssued();
    },
    onError: (e) => message.error(errorText(e)),
  });
  return (
    <Modal
      open
      title={issued ? "Token 발급 완료" : "토큰 재발급"}
      onCancel={onClose}
      mask={{ closable: false }}
      footer={
        issued ? (
          <Button type="primary" onClick={onClose}>
            닫기
          </Button>
        ) : (
          <Space>
            <Button onClick={onClose}>취소</Button>
            <Button type="primary" loading={issue.isPending} onClick={() => issue.mutate()}>
              재발급
            </Button>
          </Space>
        )
      }
    >
      {issued ? (
        <Issued issued={issued} title="새 토큰을 발급했습니다" />
      ) : (
        <Form layout="vertical">
          <p style={{ marginTop: 0, color: C.textSub }}>
            같은 주체(<b>{row.name}</b>)에 새 토큰을 발급합니다. 기존 토큰{" "}
            <code style={{ fontFamily: MONO }}>{row.token?.prefix}…</code>은 폐기할 때까지 그대로 쓸
            수 있으니, 호출하는 쪽이 새 토큰으로 옮긴 뒤 폐기하세요.
          </p>
          <ExpiryField value={expiresOn} onChange={setExpiresOn} />
        </Form>
      )}
    </Modal>
  );
}

function EditDialog({
  row,
  tokens,
  onClose,
  onSaved,
}: {
  row: ExtTokenRow;
  tokens: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const legacy = row.type === "LEGACY";
  const [name, setName] = useState(row.name);
  const [ownerId, setOwnerId] = useState(row.ownerId ?? "");
  const [description, setDescription] = useState(row.description ?? "");
  const [use, setUse] = useState(row.use);
  const changed = {
    ...(!legacy && name !== row.name ? { name } : {}),
    ...(row.type === "SYSTEM" && ownerId !== (row.ownerId ?? "") ? { ownerId } : {}),
    ...(!legacy && description !== (row.description ?? "") ? { description } : {}),
    ...(use !== row.use ? { use } : {}),
  };
  const dirty = Object.keys(changed).length > 0;
  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/ext-clients/${row.clientId}`, { method: "PATCH", body: changed }),
    onSuccess: () => {
      message.success("저장했습니다");
      onSaved();
    },
    onError: (e) => message.error(errorText(e)),
  });
  const onSave = () => {
    if (use || row.use === use) return save.mutate();
    Modal.confirm({
      title: "사용 중지할까요?",
      content: legacy
        ? "공유 키(EXTERNAL_API_TOKEN)로 부르는 호출이 모두 거부됩니다."
        : "이 주체의 모든 토큰으로 호출할 수 없게 됩니다.",
      okText: "사용 중지",
      cancelText: "취소",
      onOk: () => save.mutateAsync(),
    });
  };
  return (
    <Modal
      open
      title="수정"
      onCancel={onClose}
      footer={
        <Space>
          <Button onClick={onClose}>취소</Button>
          <Button
            type="primary"
            disabled={!dirty || !name.trim()}
            loading={save.isPending}
            onClick={onSave}
          >
            저장
          </Button>
        </Space>
      }
    >
      <Form layout="vertical">
        <p style={{ marginTop: 0, fontSize: 12, color: C.muted }}>
          <span
            className="reg-kind"
            style={{
              fontSize: 11,
              color: C.textSub,
              background: C.chipBg,
              borderRadius: 4,
              padding: "2px 7px",
              marginRight: 8,
            }}
          >
            {KIND_LABEL[row.type]}
          </span>
          {legacy
            ? "공유 키는 사용 여부만 바꿀 수 있습니다."
            : `주체 종류는 바꿀 수 없습니다. 이 주체의 토큰 ${tokens}개에 함께 적용됩니다.`}
        </p>
        {!legacy && (
          <Form.Item
            label={row.type === "SYSTEM" ? "시스템 이름" : "이름 · 용도"}
            htmlFor="ext-edit-name"
            required
          >
            <Input id="ext-edit-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Form.Item>
        )}
        {row.type === "SYSTEM" && (
          <Form.Item label="담당자 · Knox ID" htmlFor="ext-edit-owner">
            <Input
              id="ext-edit-owner"
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
            />
          </Form.Item>
        )}
        {row.type === "USER" && (
          <Form.Item label="사용자">
            <span>{person(row.userId, row.userName)}</span>
          </Form.Item>
        )}
        {!legacy && (
          <Form.Item label="설명 · 선택" htmlFor="ext-edit-desc">
            <Input.TextArea
              id="ext-edit-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Form.Item>
        )}
        <Form.Item
          label="사용 여부"
          extra={
            legacy
              ? "끄면 공유 키로 부르는 호출이 거부됩니다"
              : "끄면 이 주체의 모든 토큰으로 호출할 수 없습니다"
          }
        >
          <Switch aria-label="사용 여부" checked={use} onChange={setUse} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
