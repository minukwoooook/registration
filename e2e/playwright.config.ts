import { defineConfig, devices } from "@playwright/test";

// Runs against the full compose stack (make up). Stage scenarios live in e2e/<stage>/.
export default defineConfig({
  testDir: ".",
  testMatch: "*/**/*.spec.ts",
  globalSetup: "./global-setup.ts",
  workers: 1,
  // Stage scenarios drive long flows inside the dev-shell iframe; 30 s is too tight.
  timeout: 90_000,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
