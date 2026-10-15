# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Progress

Implementation follows `docs/implementation-plan.md` stage by stage (P0 environment, then P1–P10, and P11 Airflow integration in the company environment). `docs/progress.md` holds the status table and the open items; read only that before starting work. Per-stage history is in `docs/progress/PN-*.md` and finished stage plans are in `docs/plan/PN-*.md`; open one only when you need it. When a stage is finished and the user confirms it, update the status table, add the stage file, and tag the commit `pN-done`.

The docs are written in Korean. Domain terms stay in English (Project, Revision, System, Registration, Input, Item, …). Use the exact terms defined in `CONTEXT.md`, and avoid the words it lists under `_Avoid_` (e.g. never call a System Version a "Revision", and never say "Submit" or "Active" for a Registration Status).

## Where things are defined

| Question | Source of truth |
|---|---|
| What a term means | `CONTEXT.md` |
| Business rules (status, Link/Prefill, defaults, recommendation, bind variables, concurrency) | `docs/spec.md` → "비즈니스 규칙" |
| Tables, columns, owner views (`V_REG_*`) | `docs/erd.md` |
| Routes and screens (S1…S12) | `docs/ui/screens.md` |
| Visual rules (type, status look, components); colour values are in `frontend/src/app/theme.ts` | `docs/ui/style.md` |
| API conventions, endpoints, error codes | `docs/api.md` |
| Backend modules, batch jobs, local vs. company environment | `docs/architecture.md` |
| Build order, per-stage integration tests, open decisions D1–D10 | `docs/implementation-plan.md` |
| Why a decision was made | `docs/adr/NNNN-*.md` |
| Unresolved external assumptions (real external table names, design guide) | `docs/README.md` → "미결 사항" |

**Change the docs first.** If the implementation has to depart from the docs, update the docs before writing code. If the decision is hard to reverse, add an ADR. When you review or change a design doc, give a recommendation and ask the user before you edit it.

## Architecture (big picture)

- **Frontend**: React + TypeScript (Vite, Ant Design, TanStack Query, React Router, react-hook-form, React Flow + dagre). It runs inside an **iframe in the existing company portal**. The user ID arrives from the portal, is kept in memory, and is sent as the `X-User-Id` header. The portal strips its `/common/v3/reg` prefix and passes the app path plus `?userId=` as the iframe src; the app reports route changes back with `postMessage` (ADR-0022). Locally, a `dev-shell` page stands in for the portal.
- **Backend**: a new FastAPI service with **sync `def` endpoints**. It uses python-oracledb (thin, sync pool) and hand-written SQL repositories. **No ORM** (ADR-0001). One request = one connection = one transaction. It runs on **Python 3.10** (company runtime, ADR-0023): use no 3.11+ features (use `app.compat.StrEnum`, `datetime.timezone.utc`). The company installs with pip from `backend/requirements.txt`; regenerate it with `make requirements` whenever dependencies change.
- **DB**: production is Oracle **19c**; locally it is `gvenzl/oracle-xe:21` (PDB `XEPDB1`). Rules:
  - Use no features newer than 19c: no JSON data type, SQL macros, or blockchain tables.
  - Keep identifiers at **30 characters or fewer**.
  - Every object we create (table, view, constraint, index) is named with an **`R_` prefix**, because the company schema is shared (ADR-0021). Docs use the unprefixed logical names. Existing company tables (`PRODUCT_TYPE`, the mail table) and local-only `DEV_*` objects have no prefix.
  - Store code values in the `CODE` table, not in CHECK constraints. Store structured values as EAV rows, not JSON (ADR-0006).
  - External data (ERP Project/Milestone, HR, Product Type, mail table) is read only through read-only `V_` views, and the app never writes to it (ADR-0003). Locally, `db/dev` stubs these views.
- **Migrations**: numbered SQL files `db/migrations/V00N__<stage>.sql`, applied by a script and recorded in `SCHEMA_VERSION`. Each implementation stage adds at least one.
- **Batch**: Airflow calls `POST /internal/jobs/*` using a shared bearer token (ADR-0004). Locally, `scripts/run-job.sh` makes the calls instead; no Airflow runs.

### Invariants that span modules

- **Status engine** (ADR-0009): `compute_status(reg)` is the *only* place that decides Registration Status and the missing-field count. The result is stored in `REGISTRATION.STATUS`/`MISSING_CNT`, and every change is written to `REG_EVENT_HIST`. Any event that affects a Registration recomputes it: value save, Item change, version apply, or Link sync.
- **Link sync** (ADR-0010): Link values are materialized. When a predecessor value changes, the change cascades to successors: Link values update, empty Prefill fields fill, and status is recomputed, all **in the same transaction** as the original write.
- **Query executor** (ADR-0005): this is the *only* path for running admin-entered SQL (options, Sub Category lists, defaults, Actions, Health Check). It enforces:
  - a single SELECT/WITH statement
  - whitelisted binds only (`:project_code`, `:revision`, `:item_name`, `:user_id`, `:in_<key>`)
  - a 5 s timeout and a 1000-row limit
  - result columns per purpose

  Violations return 422 `QUERY_REJECTED`. This is a security boundary, so test it thoroughly.
- **System Version** (ADR-0008): Section/Input definitions are immutable snapshots. Each Registration pins one version. Changes go through a draft → publish → bulk apply (with preview) flow.
- **API shape** (ADR-0018, ADR-0017): reads are **screen-level** and return computed status, recommendations, and priorities. Writes are **resource-level**. Value saves send only the changed fields, with no locking and last write wins. A missing required field is not an error: the save succeeds and returns the recomputed `status`/`missingCount`. JSON uses camelCase via Pydantic aliases and never exposes DB column names.
- **Auth adapter**: the only code that reads `X-User-Id`. It resolves the user's team through `V_HR_USER`; a team listed in the `ADMIN_TEAM` code group means ADMIN. Only ADMIN may call `/admin/*`.
- **Clock**: backend code gets "today" only from the clock module, so DONE and D-N logic can be tested with a fixed date.

## Development workflow: TDD

All implementation is test-driven. For each behavior:

1. **Red**: write one failing test for the next behavior, run it, and confirm it fails for the expected reason.
2. **Green**: write the minimum production code that makes it pass.
3. **Refactor**: clean up while all tests stay green.

Never write production code ahead of its test. Fixing a bug starts with a test that reproduces it. Pick the test layer from the testing strategy in `docs/implementation-plan.md`: `backend/tests/unit` for pure logic, `backend/tests/db` for repositories, services, and APIs, Vitest for the frontend, and `e2e/` for stage scenarios.

**Code files are edited only with Edit or Write.** Never create or change `.py/.ts/.tsx/.js/.jsx` files through Bash (`cat >`, `sed -i`, `tee`, heredocs, scripts). The only exception is the formatters, which change layout but not behavior: `npx prettier --write` and `uv run ruff format`. The `scripts/tdd-guard.sh` PreToolUse hook (`.claude/settings.json`) only sees Edit and Write. It blocks a production code file until a matching test exists:

- `backend/app/**/x.py` needs `backend/tests/**/test_x*.py`, or a test that imports the module.
- `frontend/src/**/Foo.tsx` needs `Foo.test.tsx` or `Foo.spec.tsx`.

Test files, config, type, style, and framework skeleton files, as well as SQL, are exempt. When the guard blocks an edit, write the test first. Do not look for a way around the guard, and do not edit `scripts/tdd-guard.sh`. If an exemption seems wrong, ask the user.

## Commands and layout (from implementation-plan.md)

- `make up` / `make down`: docker compose with the services `oracle`, `db-init`, `backend`, `frontend`
- `make db-reset`: apply all migrations, then the `db/dev` stubs, then seed. Running it twice must give the same result.
- `make test`: backend pytest (`backend/tests/unit`, plus `backend/tests/db` against XE) and frontend Vitest
- `make e2e`: Playwright scenarios in `e2e/<stage>/`, run against the full compose stack through the dev-shell
- `make lint`: includes the DB rule check for 30-character identifiers and features newer than 19c, and fails if `frontend/src/api/schema.d.ts` differs from what `make gen-api` would generate (run `make gen-api` after API changes)
- `make job`: runs the batch jobs through the internal API (the same job `scripts/run-job.sh` covers)

To be done, a stage must pass all of the following on a fresh DB, and the earlier stages' E2E scenarios must still pass:

- `db-reset`
- the DB rule check
- the unit and DB tests
- the frontend tests
- that stage's E2E scenario

Decisions D1–D10 in `docs/implementation-plan.md` are recommendations until marked **확정**. Confirm an undecided one with the user before relying on it.

## Browser checks

The Playwright MCP (`@playwright/mcp@0.0.83`, headless Chromium) is registered at user scope. Use it to open the running app, click through it, and check screenshots and console errors. It is separate from the `e2e/` suite.
