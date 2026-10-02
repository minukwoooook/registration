import { Empty } from "antd";
import { createBrowserRouter, Navigate } from "react-router";
import { DefaultsPage } from "../features/defaults/DefaultsPage";
import { GraphPage } from "../features/graph/GraphPage";
import { OverviewPage } from "../features/overview/OverviewPage";
import { ProjectHubPage } from "../features/projects/ProjectHubPage";
import { ProjectNewPage } from "../features/projects/ProjectNewPage";
import { RegistrationPage } from "../features/registrations/RegistrationPage";
import { SystemAddPage } from "../features/registrations/SystemAddPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { SystemEditPage } from "../features/systems/SystemEditPage";
import { SystemListPage } from "../features/systems/SystemListPage";
import { AdminLayout } from "./AdminLayout";
import { AppLayout } from "./AppLayout";

// Screens are added stage by stage (docs/screens.md). Until then a route shows a placeholder.
const soon = (title: string) => <Empty description={`${title} — 준비 중`} />;

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/overview" replace /> },
      { path: "/overview", element: <OverviewPage /> },
      { path: "/health", element: soon("시스템 현황") },
      { path: "/projects/new", element: <ProjectNewPage /> },
      { path: "/projects/:pid", element: <ProjectHubPage /> },
      { path: "/projects/:pid/systems/new", element: <SystemAddPage /> },
      { path: "/registrations/:regId", element: <RegistrationPage /> },
      {
        path: "/admin",
        element: <AdminLayout />,
        children: [
          { path: "systems", element: <SystemListPage /> },
          { path: "systems/:sid", element: <SystemEditPage /> },
          { path: "graph", element: <GraphPage /> },
          { path: "defaults", element: <DefaultsPage /> },
          { path: "settings", element: <SettingsPage /> },
          { path: "*", element: <Empty description="없는 화면입니다" /> },
        ],
      },
      { path: "*", element: <Empty description="없는 화면입니다" /> },
    ],
  },
]);
