# e2e/ rules

Playwright scenarios per stage (`pN/…spec.ts`), run through the dev-shell iframe (`helpers/shell.ts` builds the dev-shell URL for a user) against compose profile `e2e`: `frontend-e2e` (5174) → `backend-e2e` (8001) → schema `REG_E2E` ([P9zy](../docs/plan/P9zy-e2e-schema.md)).

- `global-setup.ts` resets **only `REG_E2E`** before every run. The local `REG` schema (data entered by hand) is not touched, so no snapshot is needed before E2E.
- `helpers/db.ts` connects as `E2E_DB_USER` (default `REG_E2E`), not `DB_USER`: `.env` sets `DB_USER` to `REG` for the app. Keep new DB helpers on `E2E_DB_USER`.
- `make up` first; `make e2e*` then starts the `e2e` profile. Three tiers, chosen by the stage done criteria in [implementation-plan.md](../docs/implementation-plan.md) → 단계 완료 기준:
  - `make e2e-stage S=pN`: the stage's own folder, while working and at the end.
  - `make e2e-smoke`: tests tagged `@smoke`, every stage.
  - `make e2e`: full regression, only when the done criteria call for it.
- `@smoke` marks one core flow per screen area, in the test title (`test("... @smoke", ...)`). Keep the set small (about 10). Tag a new test only when it covers a screen area that has no smoke test yet.
- Known flakes that were not investigated are listed in [docs/progress.md](../docs/progress.md) → 열린 항목. If one recurs, look at that test's wait condition before changing anything else.
