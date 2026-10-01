/// <reference types="vitest/config" />
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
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
    // Ant Design modals are slow to type into under jsdom.
    testTimeout: 15000,
    // Oracle and the compose stack share this machine's memory; more workers time out tests.
    maxWorkers: 4,
  },
});
