/// <reference types="vitest/config" />
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

// The dev-shell mirrors the portal's /common/v3/reg/<app path> as /dev-shell/reg/<app path>
// (ADR-0022): every such address serves the dev-shell page.
const devShellRoutes: Plugin = {
  name: "dev-shell-routes",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === "/dev-shell/reg" || req.url?.match(/^\/dev-shell\/reg[/?]/)) {
        req.url = "/dev-shell/index.html";
      }
      next();
    });
  },
};

// The serving base, fixed at build time (ADR-0045): "/" unless VITE_BASE_PATH is set, e.g.
// "/registration/" for the company prod image. Leading and trailing slashes are added if missing.
function servingBase(value: string | undefined): string {
  const path = (value ?? "").trim().replace(/^\/+|\/+$/g, "");
  return path ? `/${path}/` : "/";
}

export default defineConfig(({ mode }) => ({
  base: servingBase(loadEnv(mode, import.meta.dirname, "VITE_").VITE_BASE_PATH),
  plugins: [react(), devShellRoutes],
  server: {
    port: 5173,
    proxy: {
      "/api": process.env.BACKEND_URL ?? "http://localhost:8000",
    },
  },
  build: {
    rollupOptions: {
      input: {
        app: resolve(import.meta.dirname, "index.html"),
        // Local-only stand-in for the portal (not deployed in the company environment).
        devShell: resolve(import.meta.dirname, "dev-shell/index.html"),
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // Ant Design modals are slow to type into under jsdom, and full-suite load makes each test
    // about 3x slower than alone: the longest flows (~5s alone) need room.
    testTimeout: 30000,
    // Oracle and the compose stack share this machine's memory; more workers time out tests.
    maxWorkers: 4,
  },
}));
