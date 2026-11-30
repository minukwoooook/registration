import { QueryClientProvider } from "@tanstack/react-query";
import { ConfigProvider } from "antd";
import enUS from "antd/locale/en_US";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { queryClient } from "./app/queryClient";
import { createRouter } from "./app/router";
import { initEmbedFromUrl, initUserIdFromUrl } from "./app/session";
import { theme } from "./app/theme";
import "./styles/global.css";

initUserIdFromUrl();
initEmbedFromUrl();
const router = createRouter();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConfigProvider locale={enUS} theme={theme}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ConfigProvider>
  </StrictMode>,
);
