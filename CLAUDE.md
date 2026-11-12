# CLAUDE.md

Registry app: React frontend in a portal iframe, a new FastAPI backend, Oracle 19c. Area rules load automatically when you work in a directory: [backend/](backend/CLAUDE.md), [frontend/](frontend/CLAUDE.md), [db/](db/CLAUDE.md), [e2e/](e2e/CLAUDE.md), [docs/](docs/CLAUDE.md). The doc index is [docs/README.md](docs/README.md).

## Start here

- Implementation follows [docs/implementation-plan.md](docs/implementation-plan.md) stage by stage (P0 environment, P1–P10, and P11 Airflow integration in the company environment).
- Read [docs/progress.md](docs/progress.md) (status table and open items only) before starting work. Open `docs/progress/PN-*.md` or `docs/plan/PN-*.md` only when you need that stage's history or plan.
- Use the exact terms in [CONTEXT.md](CONTEXT.md) and avoid the words it lists under `_Avoid_` (never call a System Version a "Revision"; never say "Submit" or "Active" for a Registration Status). Docs are in Korean with English domain terms.

## Task → file

| If you touch… | Read |
|---|---|
| a term, status name or concept | [CONTEXT.md](CONTEXT.md) |
| business rules (status, Link/Prefill, defaults, recommendation, bind variables, concurrency) | [docs/spec.md](docs/spec.md) → 목차, then only that section |
| tables, columns, owner views `V_REG_*`, any SQL or migration | [docs/erd.md](docs/erd.md) and [db/CLAUDE.md](db/CLAUDE.md) |
| an endpoint, API shape, error code | [docs/api.md](docs/api.md) |
| a screen or route (S1…S12) | [docs/ui/screens.md](docs/ui/screens.md), only that screen |
| look and feel | [docs/ui/style.md](docs/ui/style.md); colour values in `frontend/src/app/theme.ts` |
| backend modules, batch jobs, local vs. company environment | [docs/architecture.md](docs/architecture.md) |
| the stage you are building, its tests, decisions D1–D10 | [docs/implementation-plan.md](docs/implementation-plan.md) |
| choosing a workflow, `scripts/verify.py`, `harness/commands.json`, CI | [docs/harness.md](docs/harness.md) |
| why something was decided | [docs/adr/](docs/adr/) (one file per decision) |
| an external table name or other unresolved assumption | [docs/README.md](docs/README.md) → 미결 사항 |

## Rules everywhere

- **Docs first.** If the implementation has to depart from the docs, update the docs before writing code; add an ADR if the decision is hard to reverse. When you review or change a design doc, give a recommendation and ask the user before you edit it ([docs/CLAUDE.md](docs/CLAUDE.md)).
- **One owner per rule.** Link to it instead of copying. DB rules live in [db/CLAUDE.md](db/CLAUDE.md), the cross-module invariants (status engine, Link sync, Query executor, auth adapter, clock) in [backend/CLAUDE.md](backend/CLAUDE.md). Never add a second path around the status engine or the Query executor.
- **Pick a workflow before you start**, and judge risk separately from size (examples: [docs/harness.md](docs/harness.md) → 작업 분류). Inspect the relevant code, tests and owning doc first; stay inside the expected change scope (no unrelated refactoring, dependency, API or schema changes). If unsure which workflow applies, ask the user in one line.
  - **QUICK**: wording, colour, spacing, comments, a docs typo, a trivial refactor already covered by tests. No plan; work directly.
  - **STANDARD**: a behavior change or bug fix inside one screen or module whose rules the docs already describe, finished in one session, with no new endpoint, table, migration or `spec.md` rule. State the acceptance criteria (with the failure cases that matter) and a short plan in the conversation.
  - QUICK and STANDARD need no stage. Docs first still applies (e.g. update `screens.md` if its text changes). Record each as one entry in [docs/progress/notes.md](docs/progress/notes.md): `## <what changed> (YYYY-MM-DD)` with 1–3 lines: what changed and which checks ran. No plan file, stage row, progress row or tag.
  - **COMPLEX = a stage (`PN`)**: a new screen, flow, endpoint, table, migration or batch job, a change to a rule in `spec.md` or to an API shape, or work that spans more than one session. Register it before the first test: (1) write `docs/plan/PN-<name>.md` (goal, scope, acceptance criteria, integration scenarios; for migrations, auth or invariants also risks and rollback/deploy order); (2) add it to [implementation-plan.md](docs/implementation-plan.md) (diagram node and stage table row); (3) add a row to the status table in `docs/progress.md` with status `진행 중` and a link to the plan file. While working, keep `docs/progress/PN-*.md` current (done, remaining, checks run with results, next action) so another session can resume. Ask the user before editing design docs ([docs/CLAUDE.md](docs/CLAUDE.md)).
  - **Risk is not size.** A change to a cross-module invariant ([backend/CLAUDE.md](backend/CLAUDE.md)), auth or permissions, Sync, a migration or `db/company/` is never QUICK, however small. `scripts/verify.py` prints `REVIEW REQUIRED` for these paths: tell the user and offer an independent review ([harness/prompts/test-reviewer.md](harness/prompts/test-reviewer.md)). Ask before anything destructive, irreversible or touching the company environment.
- **A stage is done** when it meets the criteria in [implementation-plan.md](docs/implementation-plan.md) → 단계 완료 기준 (items 2–3 are `python3 scripts/verify.py full`), the checks actually passed, and the user confirms. Then update the status table in `docs/progress.md`, add the stage file, and tag the commit `pN-done`.
- Decisions D1–D10 in `implementation-plan.md` are recommendations until marked **확정**. Confirm an undecided one with the user before relying on it.

## Tests and verification by change type

Tests match what the change can break. TDD is required where a regression is costly, not for every edit.

| Change | Tests | Verify (`python3 scripts/verify.py …`) |
|---|---|---|
| cross-module invariants ([backend/CLAUDE.md](backend/CLAUDE.md): status engine, Link sync, Query executor, System Version, auth adapter, clock, batch), Sync, permissions; **every bug fix** | **test-first**: Red → Green → Refactor, one behavior at a time. Confirm the test fails for the expected reason and quote the failure line in your report | `focused` + the related `tests/db` files; E2E per 단계 완료 기준 |
| other backend behavior, API shape or error code, a migration a repository reads | behavior tests in the same change (`tests/unit` or `tests/db`); test-first preferred | `focused` + the related `tests/db` files; `make gen-api` after an API change |
| frontend behavior: what the user can do, what is shown or hidden and when, validation, form state, routing, API calls | Vitest behavior tests in the same change; test-first preferred | `focused`; on screen at 1440 / 1100 / 820 px if visible |
| presentation-only: wording, colour, spacing, size, column widths, alignment, icons, CSS, `theme.ts` | **no new test.** Update tests that break because the text changed. Do not copy implementation values (`toHaveStyle` with the same numbers, column percentages, class names); jsdom does no layout | `quick`; Playwright MCP at 1440 / 1100 / 820 px, no console errors |
| docs only | none | `quick` (link check) |

- If unsure whether a change is presentation-only, treat it as behavior and test it. A new production file gets a test file; for a presentation-only component one short render test is enough.
- Related `tests/db` files: `uv --directory backend run pytest -c pyproject.toml -q tests/db/test_<area>*.py` (needs `make up`). The whole `tests/db` (about 15 min) runs in `full`.
- **Test quality**: a passing suite proves only its assertions. Check each acceptance criterion has an assertion on observable output or stored state; cover invalid, unauthorized, missing and boundary cases where they matter; prefer `tests/db` or E2E over mocks when the behavior is integration. Never weaken, skip or delete a test to get green; if the spec looks wrong, raise it.
- Test layers: `backend/tests/unit` (pure logic), `backend/tests/db` (repositories, services, APIs), Vitest (frontend), `e2e/` (stage scenarios); strategy in `implementation-plan.md` → 테스트 전략.
- **`scripts/verify.py`** runs the commands in `harness/commands.json` for the components you changed: `quick` (lint, types, DB rules, links), `focused` (quick + unit tests and the Vitest files your uncommitted changes affect), `full` (everything incl. all `tests/db`, all Vitest and `npm run build`: what CI runs, equals `make lint` + `make test` + build). Use `python3`, not `python` (here `python` is a Windows pyenv shim). A missing tool or failed command is a failure, never a skip. E2E is not in `verify.py`; it follows 단계 완료 기준 (`make e2e-stage`, `make e2e-smoke`, `make e2e`). Details: [docs/harness.md](docs/harness.md).

**Code files are edited only with Edit or Write.** Never create or change `.py/.ts/.tsx/.js/.jsx` files through Bash (`cat >`, `sed -i`, `tee`, heredocs, scripts). The only exception is the formatters, which change layout but not behavior: `npx prettier --write` and `uv run ruff format`. No hook enforces the test rules: choosing the tests for a change is your judgment against the table above, and the report must show it.

## Done and the report

Done means the acceptance criteria are met and the checks for the change type **actually ran and passed**; a model saying "done" is not evidence. Before reporting, read the final diff for scope and doc impact. Report briefly: changed files; acceptance criteria and what shows each is met; commands run with results (counts); docs updated, or why none needed it; checks skipped or unavailable and why; remaining risks and approvals needed. Never report success when a required check failed or did not run.
