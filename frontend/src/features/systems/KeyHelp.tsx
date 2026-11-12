import { Typography } from "antd";

const { Text } = Typography;

// What a key is for, shown under the Key fields (screens.md → Key 칸 안내).
export function KeyHelp({ kind, value }: { kind: "input" | "section"; value: string }) {
  const key = value || "<key>";
  if (kind === "section") {
    return (
      <Text type="secondary" style={{ fontSize: 12 }}>
        담당자 View(<Text code>R_V_REG_VALUE</Text>)에서{" "}
        <Text code>{`SECTION_KEY = '${key}'`}</Text>로 이 그룹의 값만 골라낼 때 씁니다. 발행 후에는
        바꿀 수 없습니다.
      </Text>
    );
  }
  return (
    <Text type="secondary" style={{ fontSize: 12 }}>
      자동으로 부여한 내부 식별자입니다. 영문 소문자로 시작하며 발행 후에는 바꿀 수 없습니다.
      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        <li>
          쿼리(옵션·기본값·Action): <Text code>{`:in_${key}`}</Text>
        </li>
        <li>
          Action 템플릿: <Text code>{`{{in.${key}}}`}</Text>
        </li>
        <li>
          담당자 View: <Text code>{`INPUT_KEY = '${key}'`}</Text>
        </li>
      </ul>
    </Text>
  );
}
