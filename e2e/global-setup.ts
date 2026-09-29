import { execSync } from "node:child_process";
import { resolve } from "node:path";

// Reset the app schema before the suite (docs/implementation-plan.md → 테스트 데이터).
export default function globalSetup() {
  execSync("docker compose run --rm db-init python /db/tools/migrate.py reset --dev", {
    cwd: resolve(import.meta.dirname, ".."),
    stdio: "inherit",
  });
}
