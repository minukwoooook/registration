import { useMutation } from "@tanstack/react-query";
import { Form, Input, Modal, Select, Space, Typography } from "antd";
import { useState } from "react";
import { apiFetch } from "../../api/client";
import type { Lookups, ProjectCard } from "../../api/types";

type Props = {
  card: ProjectCard;
  lookups: Lookups;
  onSaved: () => void;
  onCancel: () => void;
};

// Related Teams (the "내 팀 Project" filter) and Team Aliases of one Project.
export function TeamsAliasesDialog({ card, lookups, onSaved, onCancel }: Props) {
  const [teams, setTeams] = useState<string[]>(card.teams);
  const [aliases, setAliases] = useState<Record<string, string>>(
    Object.fromEntries(card.aliases.map((a) => [a.teamCode, a.alias])),
  );
  const [extra, setExtra] = useState<string[]>([]);
  const teamName = (code: string) => lookups.teams.find((t) => t.code === code)?.name ?? code;
  // Alias rows: Related Teams, teams that already have an alias, and teams added here.
  const rows = [...new Set([...teams, ...card.aliases.map((a) => a.teamCode), ...extra])];

  const save = useMutation({
    mutationFn: async () => {
      await apiFetch(`/projects/${card.id}/teams`, { method: "PUT", body: { teamCodes: teams } });
      const items = rows
        .map((teamCode) => ({ teamCode, alias: (aliases[teamCode] ?? "").trim() }))
        .filter((a) => a.alias);
      await apiFetch(`/projects/${card.id}/aliases`, { method: "PUT", body: { aliases: items } });
    },
    onSuccess: onSaved,
  });

  const teamOptions = lookups.teams.map((t) => ({ value: t.code, label: t.name, title: t.name }));
  return (
    <Modal
      open
      title="관련 팀 · 팀별 과제명"
      okText="저장"
      cancelText="취소"
      okButtonProps={{ loading: save.isPending }}
      onOk={() => save.mutate()}
      onCancel={onCancel}
    >
      <Form layout="vertical">
        <Form.Item label="관련 팀" htmlFor="rel-teams">
          <Select
            id="rel-teams"
            mode="multiple"
            value={teams}
            onChange={setTeams}
            options={teamOptions}
          />
        </Form.Item>
        <Typography.Text strong>팀별 과제명</Typography.Text>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
          비워 두면 그 팀에게는 공통명({card.name})으로 보입니다.
        </Typography.Paragraph>
        <Space orientation="vertical" style={{ width: "100%" }}>
          {rows.map((code) => (
            <Input
              key={code}
              addonBefore={teamName(code)}
              aria-label={`${teamName(code)} 과제명`}
              value={aliases[code] ?? ""}
              onChange={(e) => setAliases((a) => ({ ...a, [code]: e.target.value }))}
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
            options={teamOptions.filter((t) => !rows.includes(t.value))}
          />
        </Space>
      </Form>
    </Modal>
  );
}
