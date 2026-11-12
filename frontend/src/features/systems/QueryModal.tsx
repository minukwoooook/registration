import { Button, Modal, Space, Typography } from "antd";
import { useState } from "react";
import type { QueryPurpose } from "../../api/types";
import { MONO } from "../../app/theme";
import { QueryEditor, type InputBinds } from "../../components/QueryEditor";

type Props = {
  /** "<Input 라벨> · 옵션 쿼리" and so on. */
  title: string;
  purpose: QueryPurpose;
  value: string;
  onChange: (sql: string) => void;
  readOnly: boolean;
  inputBinds: InputBinds;
  /** A new number opens the dialog (an error link points at this query). */
  openSeq?: number;
  /** The open button's name; the option query says 조회 쿼리 작성/편집 (P9zw). */
  buttonLabel?: string;
};

// A query attribute of an S8 Input: the SQL's first line in the panel, the editor in a wide
// dialog. Edits go straight into the editing state, so the dialog only closes (plan P9zk → SQL
// 편집 Modal).
export function QueryModal({
  title,
  purpose,
  value,
  onChange,
  readOnly,
  inputBinds,
  openSeq,
  buttonLabel = "SQL 편집 · 테스트",
}: Props) {
  const [open, setOpen] = useState(false);
  const [seenSeq, setSeenSeq] = useState<number>();
  if (openSeq !== undefined && openSeq !== seenSeq) {
    setSeenSeq(openSeq);
    setOpen(true);
  }
  const firstLine = value.split("\n").find((l) => l.trim()) ?? "";
  return (
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Typography.Text
        type={firstLine ? undefined : "secondary"}
        ellipsis
        style={{ fontFamily: firstLine ? MONO : undefined, fontSize: 12, maxWidth: "100%" }}
      >
        {firstLine || "쿼리를 입력하세요"}
      </Typography.Text>
      <Button size="small" onClick={() => setOpen(true)}>
        {buttonLabel}
      </Button>
      <Modal
        open={open}
        destroyOnHidden
        title={title}
        width="min(760px, calc(100vw - 32px))"
        onCancel={() => setOpen(false)}
        footer={<Button onClick={() => setOpen(false)}>닫기</Button>}
        styles={{ body: { maxHeight: "calc(100vh - 220px)", overflowY: "auto" } }}
      >
        <QueryEditor
          purpose={purpose}
          readOnly={readOnly}
          value={value}
          onChange={onChange}
          inputBinds={inputBinds}
        />
      </Modal>
    </Space>
  );
}
