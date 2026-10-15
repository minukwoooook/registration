# e2e/ rules

Playwright scenarios per stage (`pN/…spec.ts`), run against the full compose stack through the dev-shell iframe (`helpers/shell.ts` builds the dev-shell URL for a user).

- **`global-setup.ts` runs `migrate.py reset --dev` before every run, so any E2E run (even one stage) empties the local `REG` schema**, including data entered by hand. DB tests use `REG_TEST` and are safe.
  - Before running E2E, tell the user it resets the local DB and suggest `make db-snapshot` first. Restore with `make db-load-snapshot`.
  - Never say local data is safe after an E2E run.
- `make e2e` needs `make up` first. Earlier stages' scenarios must still pass when a stage is finished (regression), see the stage done criteria in [implementation-plan.md](../docs/implementation-plan.md).
- Known flakes that were not investigated are listed in [docs/progress.md](../docs/progress.md) → 열린 항목. If one recurs, look at that test's wait condition before changing anything else.
