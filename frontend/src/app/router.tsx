import { Empty } from "antd";
import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "./AppLayout";

// Screens are added stage by stage (docs/screens.md). Until then a route shows a placeholder.
const soon = (title: string) => <Empty description={`${title} — 준비 중`} />;

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="/overview" replace /> },
      { path: "/overview", element: soon("등록 현황") },
      { path: "/health", element: soon("시스템 현황") },
      { path: "/projects/new", element: soon("Project 추가") },
      { path: "/admin/systems", element: soon("System 목록") },
      { path: "/admin/graph", element: soon("의존 그래프") },
      { path: "/admin/defaults", element: soon("기본 구성") },
      { path: "/admin/settings", element: soon("기준 정보") },
      { path: "*", element: <Empty description="없는 화면입니다" /> },
    ],
  },
]);
