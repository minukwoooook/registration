import { Empty } from "antd";
import { createBrowserRouter, Navigate } from "react-router";
import { ApiTokensPage } from "../features/apiTokens/ApiTokensPage";
import { DefaultsPage } from "../features/defaults/DefaultsPage";
import { EmbedEntryPage } from "../features/embed/EmbedEntryPage";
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
import { routerBasename } from "./basePath";

// A function, not a module-level router: the browser router reads the address when it is created,
// and that must happen after initUserIdFromUrl has removed ?userId= (ADR-0022). The routes are app
// paths; the basename adds and removes the serving base (ADR-0045).
export const createRouter = () =>
  createBrowserRouter(
    [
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
          { path: "/embed/registration", element: <EmbedEntryPage /> },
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
              { path: "api-tokens", element: <ApiTokensPage /> },
              { path: "*", element: <Empty description="없는 화면입니다" /> },
            ],
          },
          { path: "*", element: <Empty description="Page not found" /> },
        ],
      },
    ],
    { basename: routerBasename() },
  );
