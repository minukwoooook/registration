import { Result, Segmented, Space, Spin } from "antd";
import { Outlet, useLocation, useNavigate } from "react-router";
import { useMe } from "../api/me";

const SCREENS = [
  { value: "/admin/systems", label: "System 목록" },
  { value: "/admin/graph", label: "의존 그래프" },
  { value: "/admin/defaults", label: "기본 구성" },
  { value: "/admin/settings", label: "기준 정보" },
];

// Route guard for /admin/* plus the switch-button row shared by the ADMIN screens.
// The server enforces the same rule (403); this only decides what to show.
export function AdminLayout() {
  const me = useMe();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  if (me.isPending) return <Spin />;
  if (!me.data?.isAdmin) {
    return (
      <Result status="403" title="권한이 없습니다" subTitle="ADMIN만 쓸 수 있는 화면입니다." />
    );
  }

  const current = SCREENS.find((s) => pathname.startsWith(s.value))?.value;
  return (
    <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
      <Segmented options={SCREENS} value={current} onChange={(v) => navigate(v)} />
      <Outlet />
    </Space>
  );
}
