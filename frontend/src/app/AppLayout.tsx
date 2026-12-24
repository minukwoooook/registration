import { Button, Layout, Menu, Result, Spin, type MenuProps } from "antd";
import { Outlet, useLocation, useNavigate } from "react-router";
import { useMe } from "../api/me";
import { isEmbedded } from "./session";
import { useRouteNotifier } from "./useRouteNotifier";

const PM_MENU: MenuProps["items"] = [
  { key: "/overview", label: "Project Systems" },
  { key: "/health", label: "System Health" },
  { key: "/projects/new", label: "Add Project" },
];

const ADMIN_MENU: NonNullable<MenuProps["items"]>[number] = {
  key: "admin",
  label: "ADMIN ▾",
  children: [
    { key: "/admin/systems", label: "System 목록" },
    { key: "/admin/graph", label: "의존 그래프" },
    { key: "/admin/defaults", label: "기본 구성" },
    { key: "/admin/settings", label: "기준 정보" },
    { key: "/admin/api-tokens", label: "API Token 관리" },
  ],
};

// What a System page popup may open (screens.md → S5-E): the entry, S5 and S12. Hiding the links
// that leave them is a convenience; this list is the boundary.
const EMBED_ROUTES = [/^\/embed\//, /^\/registrations\/\d+$/, /^\/systems\/\d+$/];

// Global layout inside the portal iframe: a top horizontal menu only (screens.md → 전역 레이아웃).
export function AppLayout() {
  useRouteNotifier();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const me = useMe();

  if (me.isPending) return <Spin fullscreen />;
  if (me.isError) {
    return (
      <Result
        status="403"
        title="We couldn't identify you"
        subTitle="Open this page again from the portal."
      />
    );
  }

  if (isEmbedded()) {
    const allowed = EMBED_ROUTES.some((r) => r.test(pathname));
    return (
      <Layout style={{ height: "100vh" }}>
        <Layout.Content data-scroll-root style={{ overflow: "auto" }}>
          <div className="reg-main">
            {allowed ? (
              <Outlet />
            ) : (
              <Result
                status="info"
                title="This page can't be opened in a pop-up"
                extra={<Button onClick={() => navigate(-1)}>← Back</Button>}
              />
            )}
          </div>
        </Layout.Content>
      </Layout>
    );
  }

  const user = me.data;
  const items = user.isAdmin ? [...PM_MENU!, ADMIN_MENU] : PM_MENU;
  const selected = pathname.startsWith("/admin/")
    ? pathname.split("/").slice(0, 3).join("/")
    : pathname;

  return (
    <Layout style={{ height: "100vh" }}>
      <Layout.Header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          borderBottom: "1px solid #e6e8ed",
        }}
      >
        <Menu
          mode="horizontal"
          items={items}
          selectedKeys={[selected]}
          onClick={({ key }) => navigate(key)}
          style={{ flex: 1, minWidth: 0, borderBottom: "none" }}
        />
        <div className="reg-user">
          <span className="reg-avatar" aria-hidden>
            {user.name.slice(0, 1)}
          </span>
          <span className="reg-user-name">
            <span>{user.name}</span>
            <span className="reg-user-team">{user.teamName}</span>
          </span>
        </div>
      </Layout.Header>
      {/* data-scroll-root: lists keep and restore their scroll position here (S1). */}
      <Layout.Content data-scroll-root style={{ overflow: "auto" }}>
        <div className="reg-main">
          <Outlet />
        </div>
      </Layout.Content>
    </Layout>
  );
}
