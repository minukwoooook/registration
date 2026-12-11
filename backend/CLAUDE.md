# backend/ rules

FastAPI service with **sync `def` endpoints**, python-oracledb (thin, sync pool), hand-written SQL repositories, **no ORM** ([ADR-0001](../docs/adr/0001-python-oracledb-without-orm.md)). One request = one connection = one transaction, committed **before** the response: every `Depends(get_conn, scope="function")`, and work after the commit goes through `after_commit(conn, fn)` ([ADR-0034](../docs/adr/0034-commit-before-response-and-after-commit.md)).

- **Python 3.10** (company runtime, [ADR-0023](../docs/adr/0023-python-310-runtime.md)): no 3.11+ features. Use `app.compat.StrEnum` and `datetime.timezone.utc`.
- The company installs with pip from `requirements.txt`. Run `make requirements` after any dependency change.
- DB rules (19c, 30 chars, `R_` prefix, EAV, `V_` views): [db/CLAUDE.md](../db/CLAUDE.md).
- Backend modules, batch jobs, local vs. company environment: [docs/architecture.md](../docs/architecture.md). API conventions and endpoints: [docs/api.md](../docs/api.md).
- JSON is camelCase via Pydantic aliases and never exposes DB column names. After an API change run `make gen-api` (`make lint` fails if `frontend/src/api/schema.d.ts` is stale).

## Invariants that span modules

Each is owned by the doc linked here. Do not restate the rules elsewhere.

- **Status engine**: `compute_status(reg)` (`app/engine/status_engine.py`) is the only place that decides Registration Status and the missing-field count. The result is stored in `REGISTRATION.STATUS`/`MISSING_CNT` and every change goes to `REG_EVENT_HIST`. Any event that affects a Registration recomputes it. A recompute locks the `R_REGISTRATION` row first (`FOR UPDATE`) and judges only from what it reads after that, so a concurrent save never writes a status (or Sync fingerprint) computed from stale values. Rules: [spec.md](../docs/spec.md) → Registration Status; why: [ADR-0009](../docs/adr/0009-stored-status-single-engine.md).
- **Link sync**: Link values are materialized. A predecessor change cascades to successors (Link values, empty Prefill fields, status) in the **same transaction**. [spec.md](../docs/spec.md) → 선행 Input 연결; [ADR-0010](../docs/adr/0010-materialize-link-values.md).
- **Query executor** (`app/engine/query_executor.py`): the only path for running admin-entered SQL (options, Sub Category lists, defaults, Actions, Health Check). Single SELECT/WITH, whitelisted binds, 5 s timeout, 1000 rows, result columns per purpose; violations return 422 `QUERY_REJECTED`. The one write exception is the SYNC purpose (Sync Query: DML list, any TABLE target at the ADMIN's responsibility, 30 s; [ADR-0033](../docs/adr/0033-sync-query-writes-to-system-db.md), [ADR-0036](../docs/adr/0036-sync-target-admin-responsibility.md)), and it runs through the same executor. This is a security boundary: test it thoroughly. Binds and result columns: [spec.md](../docs/spec.md) → ADMIN Query 바인드 변수, 결과 규약; why: [ADR-0005](../docs/adr/0005-admin-query-execution-policy.md).
- **System Version**: Section/Input definitions are immutable snapshots; a Registration pins one version; changes go draft → publish → bulk apply with preview ([ADR-0008](../docs/adr/0008-input-definition-versioning.md)).
- **API shape**: reads are screen-level and return computed status, recommendations and priorities; writes are resource-level. Value saves send only changed fields, no locking, last write wins. A missing required field is not an error: the save succeeds and returns the recomputed `status`/`missingCount` ([ADR-0018](../docs/adr/0018-screen-level-read-apis.md), [ADR-0017](../docs/adr/0017-changed-fields-last-write-wins.md)).
- **Auth adapter** (`app/auth`): the only code that reads `X-User-Id`. It resolves the user through `V_HR_USER`; a user ID in `V_ADMIN` (company DB: users with the company role `SYSTEM_ADMIN`, `db/company/006_admin_view.sql`) means ADMIN, regardless of team. Only ADMIN may call `/admin/*`.
- **Clock** (`app/clock.py`): backend code gets "today" only from the clock module so DONE and D-N logic can be tested with a fixed date.
- **Batch**: Airflow calls `POST /internal/jobs/*` with a shared bearer token ([ADR-0004](../docs/adr/0004-airflow-calls-backend.md)); locally `scripts/run-job.sh` / `make job` makes the calls.

## Tests

- `tests/unit`: pure logic. `tests/db`: repositories, services and APIs against XE (schema `REG_TEST`, needs `make up`). `make test-unit`, `make test-db`.
- A bug fix starts with a test that reproduces it (root [CLAUDE.md](../CLAUDE.md) → Tests and verification by change type).
