import { Empty } from "antd";
import { createBrowserRouter, Navigate } from "react-router";
import { DefaultsPage } from "../features/defaults/DefaultsPage";
import { GraphPage } from "../features/graph/GraphPage";
import { HealthPage } from "../features/health/HealthPage";
import { OverviewPage } from "../features/overview/OverviewPage";
import { ProjectHubPage } from "../features/projects/ProjectHubPage";
import { ProjectNewPage } from "../features/projects/ProjectNewPage";
import { RegistrationPage } from "../features/registrations/RegistrationPage";
import { SystemAddPage } from "../features/registrations/SystemAddPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { SystemViewPage } from "../features/systemView/SystemViewPage";
import { SystemEditPage } from "../features/systems/SystemEditPage";
import { SystemListPage } from "../features/systems/SystemListPage";
import { AdminLayout } from "./AdminLayout";
import { AppLayout } from "./AppLayout";

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/overview" replace /> },
      { path: "/overview", element: <OverviewPage /> },
      { path: "/health", element: <HealthPage /> },
      { path: "/projects/new", element: <ProjectNewPage /> },
      { path: "/projects/:pid", element: <ProjectHubPage /> },
      { path: "/projects/:pid/systems/new", element: <SystemAddPage /> },
      { path: "/registrations/:regId", element: <RegistrationPage /> },
      { path: "/systems/:sid", element: <SystemViewPage /> },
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
