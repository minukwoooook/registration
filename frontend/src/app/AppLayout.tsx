import { useQuery } from "@tanstack/react-query";
import { Layout, Menu, Result, Spin, Typography, type MenuProps } from "antd";
import { Outlet, useLocation, useNavigate } from "react-router";
import { apiFetch } from "../api/client";
import type { Me } from "../api/types";
import { useRouteNotifier } from "./useRouteNotifier";

const PM_MENU: MenuProps["items"] = [
  { key: "/overview", label: "등록 현황" },
  { key: "/health", label: "시스템 현황" },
  { key: "/projects/new", label: "Project 추가" },
];

const ADMIN_MENU: NonNullable<MenuProps["items"]>[number] = {
  key: "admin",
  label: "ADMIN",
  children: [
    { key: "/admin/systems", label: "System 목록" },
    { key: "/admin/graph", label: "의존 그래프" },
    { key: "/admin/defaults", label: "기본 구성" },
    { key: "/admin/settings", label: "기준 정보" },
  ],
};

// Global layout inside the portal iframe: a top horizontal menu only (screens.md → 전역 레이아웃).
export function AppLayout() {
  useRouteNotifier();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => apiFetch<Me>("/me"),
    staleTime: Infinity,
    meta: { silent: true }, // the notice screen below handles the error
  });

  if (me.isPending) return <Spin fullscreen />;
  if (me.isError) {
    return (
      <Result
        status="403"
        title="사용자 정보를 확인할 수 없습니다"
        subTitle="포털에서 다시 열어 주세요."
      />
    );
  }

  const user = me.data;
  const items = user.isAdmin ? [...PM_MENU!, ADMIN_MENU] : PM_MENU;
  const selected = pathname.startsWith("/admin/")
    ? pathname.split("/").slice(0, 3).join("/")
    : pathname;

  return (
    <Layout style={{ height: "100vh" }}>
      <Layout.Header style={{ display: "flex", alignItems: "center", gap: 16, background: "#fff" }}>
        <Menu
          mode="horizontal"
          items={items}
          selectedKeys={[selected]}
          onClick={({ key }) => navigate(key)}
          style={{ flex: 1, minWidth: 0, borderBottom: "none" }}
        />
        <Typography.Text strong>{user.name}</Typography.Text>
        <Typography.Text type="secondary">{user.teamName}</Typography.Text>
      </Layout.Header>
      <Layout.Content style={{ overflow: "auto", padding: 24 }}>
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
