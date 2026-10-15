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
| why something was decided | [docs/adr/](docs/adr/) (one file per decision) |
| an external table name or other unresolved assumption | [docs/README.md](docs/README.md) → 미결 사항 |

## Rules everywhere

- **Docs first.** If the implementation has to depart from the docs, update the docs before writing code; add an ADR if the decision is hard to reverse. When you review or change a design doc, give a recommendation and ask the user before you edit it ([docs/CLAUDE.md](docs/CLAUDE.md)).
- **One owner per rule.** Link to it instead of copying. DB rules live in [db/CLAUDE.md](db/CLAUDE.md), the cross-module invariants (status engine, Link sync, Query executor, auth adapter, clock) in [backend/CLAUDE.md](backend/CLAUDE.md). Never add a second path around the status engine or the Query executor.
- **Register a new feature before you build it.** A new feature is a new stage (`PN`). Before the first test: (1) write `docs/plan/PN-<name>.md` (goal, scope, integration scenarios); (2) add it to [implementation-plan.md](docs/implementation-plan.md) (diagram node and stage table row); (3) add a row to the status table in `docs/progress.md` with status `진행 중` and a link to the plan file. While working, keep `docs/progress/PN-*.md` current (done, remaining) so another session can resume. Ask the user before editing design docs ([docs/CLAUDE.md](docs/CLAUDE.md)).
- **A stage is done** when it meets the criteria in [implementation-plan.md](docs/implementation-plan.md) → 단계 완료 기준 and the user confirms. Then update the status table in `docs/progress.md`, add the stage file, and tag the commit `pN-done`.
- Decisions D1–D10 in `implementation-plan.md` are recommendations until marked **확정**. Confirm an undecided one with the user before relying on it.

## Development workflow: TDD

All implementation is test-driven. For each behavior:

1. **Red**: write one failing test for the next behavior, run it, and confirm it fails for the expected reason.
2. **Green**: write the minimum production code that makes it pass.
3. **Refactor**: clean up while all tests stay green.

Never write production code ahead of its test. Fixing a bug starts with a test that reproduces it. Test layers: `backend/tests/unit` (pure logic), `backend/tests/db` (repositories, services, APIs), Vitest (frontend), `e2e/` (stage scenarios); strategy in `implementation-plan.md` → 테스트 전략.

**Code files are edited only with Edit or Write.** Never create or change `.py/.ts/.tsx/.js/.jsx` files through Bash (`cat >`, `sed -i`, `tee`, heredocs, scripts). The only exception is the formatters, which change layout but not behavior: `npx prettier --write` and `uv run ruff format`. The `scripts/tdd-guard.sh` PreToolUse hook (`.claude/settings.json`) only sees Edit and Write. It blocks a production code file until a matching test exists:

- `backend/app/**/x.py` needs `backend/tests/**/test_x*.py`, or a test that imports the module.
- `frontend/src/**/Foo.tsx` needs `Foo.test.tsx` or `Foo.spec.tsx`.

Test files, config, type, style, and framework skeleton files, as well as SQL, are exempt. When the guard blocks an edit, write the test first. Do not look for a way around the guard, and do not edit `scripts/tdd-guard.sh`. If an exemption seems wrong, ask the user.
