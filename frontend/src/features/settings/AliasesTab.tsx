import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, Modal, Select, Space, Table, Tag, message } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import { useLookups } from "../../api/lookups";
import type { AliasItem, Lookups, ProjectTeams } from "../../api/types";

const KEY = ["admin", "aliases"];

// S11 → 팀별 과제명 · 관련 팀: many Projects at once. Edits stay local until [변경 저장].
export function AliasesTab() {
  const qc = useQueryClient();
  const lookups = useLookups();
  const rows = useQuery({
    queryKey: KEY,
    queryFn: () => apiFetch<ProjectTeams[]>("/admin/aliases"),
  });
  const [edits, setEdits] = useState<Record<number, ProjectTeams>>({});
  const [aliasFor, setAliasFor] = useState<ProjectTeams | null>(null);

  const current = (r: ProjectTeams) => edits[r.projectId] ?? r;
  const edit = (r: ProjectTeams) => setEdits((e) => ({ ...e, [r.projectId]: r }));
  const teamName = (code: string) => lookups.data?.teams.find((t) => t.code === code)?.name ?? code;

  const save = useMutation({
    mutationFn: () =>
      apiFetch("/admin/aliases", {
        method: "PUT",
        body: {
          projects: Object.values(edits).map((r) => ({
            projectId: r.projectId,
            teams: r.teams,
            aliases: r.aliases,
          })),
        },
      }),
    onSuccess: () => {
      setEdits({});
      message.success("저장했습니다");
      qc.invalidateQueries({ queryKey: KEY });
    },
  });
  const changed = Object.keys(edits).length;

  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Button
        type="primary"
        disabled={changed === 0}
        loading={save.isPending}
        onClick={() => save.mutate()}
      >
        변경 저장 ({changed}건)
      </Button>
      <Table
        rowKey="projectId"
        size="small"
        loading={rows.isPending}
        dataSource={rows.data?.map(current)}
        pagination={false}
        columns={[
          { title: "Code", dataIndex: "code" },
          { title: "Project", dataIndex: "name" },
          {
            title: "관련 팀",
            render: (_, r) => (
              <Select
                mode="multiple"
                aria-label={`${r.code} 관련 팀`}
                style={{ minWidth: 220 }}
                value={r.teams}
                onChange={(teams) => edit({ ...r, teams })}
                options={(lookups.data?.teams ?? []).map((t) => ({ value: t.code, label: t.name }))}
              />
            ),
          },
          {
            title: "팀별 과제명",
            render: (_, r) => (
              <Space wrap size={4}>
                {r.aliases.map((a) => (
                  <Tag key={a.teamCode}>{`${teamName(a.teamCode)}: ${a.alias}`}</Tag>
                ))}
                <Button
                  size="small"
                  aria-label={`${r.code} 과제명 편집`}
                  onClick={() => setAliasFor(r)}
                >
                  편집
                </Button>
              </Space>
            ),
          },
        ]}
      />
      {aliasFor && lookups.data && (
        <AliasEditor
          row={aliasFor}
          lookups={lookups.data}
          onCancel={() => setAliasFor(null)}
          onDone={(aliases) => {
            edit({ ...aliasFor, aliases });
            setAliasFor(null);
          }}
        />
      )}
    </Space>
  );
}

function AliasEditor({
  row,
  lookups,
  onDone,
  onCancel,
}: {
  row: ProjectTeams;
  lookups: Lookups;
  onDone: (aliases: AliasItem[]) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(row.aliases.map((a) => [a.teamCode, a.alias])),
  );
  const [extra, setExtra] = useState<string[]>([]);
  const teams = [...new Set([...row.teams, ...row.aliases.map((a) => a.teamCode), ...extra])];
  const name = (code: string) => lookups.teams.find((t) => t.code === code)?.name ?? code;
  return (
    <Modal
      open
      title={`${row.name} 팀별 과제명`}
      okText="확인"
      cancelText="취소"
      onCancel={onCancel}
      onOk={() =>
        onDone(
          teams
            .map((teamCode) => ({ teamCode, alias: (values[teamCode] ?? "").trim() }))
            .filter((a) => a.alias),
        )
      }
    >
      <Space orientation="vertical" style={{ width: "100%" }}>
        {teams.map((code) => (
          <Input
            key={code}
            addonBefore={name(code)}
            aria-label={`${name(code)} 과제명`}
            value={values[code] ?? ""}
            onChange={(e) => setValues((v) => ({ ...v, [code]: e.target.value }))}
          />
        ))}
        <Select
          aria-label="다른 팀 과제명 추가"
          placeholder="다른 팀 과제명 추가"
          value={null}
          showSearch
          optionFilterProp="label"
          style={{ width: "100%" }}
          onChange={(code: string) => setExtra((x) => [...x, code])}
          options={lookups.teams
            .filter((t) => !teams.includes(t.code))
            .map((t) => ({ value: t.code, label: t.name }))}
        />
      </Space>
    </Modal>
  );
}
