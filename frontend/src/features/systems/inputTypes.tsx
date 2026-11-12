import {
  AppstoreOutlined,
  CheckSquareOutlined,
  DownSquareOutlined,
  FontSizeOutlined,
} from "@ant-design/icons";
import type { ReactNode } from "react";
import type { InputType } from "../../api/types";

// How S8 names each Input type to a first-time ADMIN (screens.md → S8 → 폼 구성 영역).
export const TYPE_ICON: Record<InputType, ReactNode> = {
  TEXT: <FontSizeOutlined />,
  DROPDOWN: <DownSquareOutlined />,
  BUTTON: <AppstoreOutlined />,
  CHECKBOX: <CheckSquareOutlined />,
};

export const TYPE_DESCRIPTION: Record<InputType, string> = {
  TEXT: "직접 적는 짧은 텍스트",
  DROPDOWN: "목록에서 하나 선택",
  BUTTON: "선택지를 버튼으로 표시",
  CHECKBOX: "확인 여부를 체크",
};
