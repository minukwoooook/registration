import { Result, Segmented, Space, Spin, Typography } from "antd";
import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Outlet, useLocation, useNavigate } from "react-router";
import { useMe } from "../api/me";
import { TITLE } from "./theme";

const SCREENS = [
  { value: "/admin/systems", label: "System 목록" },
  { value: "/admin/graph", label: "의존 그래프" },
  { value: "/admin/defaults", label: "기본 구성" },
  { value: "/admin/settings", label: "기준 정보" },
];

// Where a page's actions (search, [+ System]) go: the right end of the title row.
const ToolbarSlot = createContext<HTMLElement | null>(null);

/** Page actions shown in the ADMIN title row; inline when there is no row (tests, S8). */
export function AdminToolbar({ children }: { children: ReactNode }) {
  const slot = useContext(ToolbarSlot);
  if (slot) return createPortal(children, slot);
  return <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>{children}</div>;
}

// Route guard for /admin/* plus the title row shared by the ADMIN screens: "System 관리",
// the switch buttons and the page's actions (canvas "S7 System 목록"). Inside a System (S8) the
// page draws its own header. The server enforces the same rule (403); this only decides what to
// show.
export function AdminLayout() {
  const me = useMe();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  if (me.isPending) return <Spin />;
  if (!me.data?.isAdmin) {
    return (
      <Result status="403" title="권한이 없습니다" subTitle="ADMIN만 쓸 수 있는 화면입니다." />
    );
  }

  // S8 and S13 (not System management) draw their own header.
  const ownHeader = /^\/admin\/(systems\/[^/]+|api-tokens)/.test(pathname);
  if (ownHeader) return <Outlet />;
  const current = SCREENS.find((s) => pathname.startsWith(s.value))?.value;
  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <div data-admin-header className="reg-card-head" style={{ gap: 12 }}>
        <Typography.Title level={1} style={TITLE}>
          System 관리
        </Typography.Title>
        <Segmented options={SCREENS} value={current} onChange={(v) => navigate(v)} />
        <span style={{ flexGrow: 1 }} />
        <div ref={setSlot} className="reg-card-head" />
      </div>
      <ToolbarSlot.Provider value={slot}>
        <Outlet />
      </ToolbarSlot.Provider>
    </Space>
  );
}
