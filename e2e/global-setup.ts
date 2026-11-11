import { execSync } from "node:child_process";
import { resolve } from "node:path";
import { E2E_DB_PASSWORD, E2E_DB_USER } from "./helpers/db";

// Reset the E2E schema before the suite (docs/implementation-plan.md → 테스트 데이터).
// Only REG_E2E: the local REG schema is never reset here (P9zy).
export default function globalSetup() {
  execSync(
    "docker compose run --rm -e DB_USER -e DB_PASSWORD db-init python /db/tools/migrate.py reset --dev",
    {
      cwd: resolve(import.meta.dirname, ".."),
      stdio: "inherit",
      env: { ...process.env, DB_USER: E2E_DB_USER, DB_PASSWORD: E2E_DB_PASSWORD },
    },
  );
}
