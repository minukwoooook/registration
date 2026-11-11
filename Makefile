COMPOSE := docker compose
PYTEST  := cd backend && uv run pytest -c pyproject.toml

.PHONY: up down db-reset db-load-snapshot db-snapshot test test-unit test-db test-frontend e2e e2e-stage e2e-smoke lint job gen-api check-api requirements

up:
	$(COMPOSE) up -d --build --wait

down:
	$(COMPOSE) --profile e2e down

# Drops everything in the app schema, then applies migrations, db/dev stubs and seed.
db-reset:
	$(COMPOSE) run --rm db-init python /db/tools/migrate.py reset --dev

# Same as db-reset, then loads db/dev/snapshot/snapshot.sql (saved screen data). Wipes the app schema.
db-load-snapshot:
	$(COMPOSE) run --rm db-init python /db/tools/migrate.py reset --dev --snapshot

# Saves the current local DB data to db/dev/snapshot/snapshot.sql (read-only on the DB).
db-snapshot:
	uv run --project backend python db/tools/export_snapshot.py

test: test-unit test-db test-frontend

test-unit:
	$(PYTEST) tests/unit ../db/tools/tests ../scripts/tests

# Needs the oracle service (make up); uses the REG_TEST schema (D9).
test-db:
	$(PYTEST) tests/db

test-frontend:
	cd frontend && npm test -- --run

# P9zy: E2E runs on compose profile e2e (backend-e2e, frontend-e2e, schema REG_E2E) and resets
# only REG_E2E. Needs make up first (frontend-e2e shares frontend's node_modules).
E2E_UP := $(COMPOSE) --profile e2e up -d --wait backend-e2e frontend-e2e

e2e:
	$(E2E_UP)
	cd e2e && npx playwright test

# Example: make e2e-stage S=p9zv
e2e-stage:
	$(E2E_UP)
	cd e2e && npx playwright test $(S)/

e2e-smoke:
	$(E2E_UP)
	cd e2e && npx playwright test --grep @smoke

lint:
	uv run --project backend python db/tools/check_rules.py db/migrations db/dev db/company
	uv run --project backend python scripts/check_md_links.py
	cd backend && uv run ruff check . ../db/tools ../scripts
	cd frontend && npm run lint
	cd frontend && npm run typecheck
	$(MAKE) check-api

# make job JOB=recompute-status
job:
	scripts/run-job.sh $(JOB)

# ADR-0023: pip requirements for the company environment, generated from uv.lock. Run after dependency changes.
requirements:
	cd backend && uv export --format requirements-txt --no-dev --no-hashes --no-emit-project -o requirements.txt

# D5: backend OpenAPI -> frontend/src/api/schema.d.ts (no DB needed). Run after API changes.
DUMP_OPENAPI := cd backend && uv run python -c "import json; from app.config import Settings; from app.main import create_app; print(json.dumps(create_app(Settings(db_dsn='-', db_user='-', db_password='-', internal_api_token='-')).openapi()))" > ../frontend/.openapi.json

gen-api:
	$(DUMP_OPENAPI)
	cd frontend && npx openapi-typescript .openapi.json -o src/api/schema.d.ts

# Part of lint: fails if the committed schema.d.ts is not what gen-api would write.
check-api:
	$(DUMP_OPENAPI)
	cd frontend && npx openapi-typescript .openapi.json | diff -u src/api/schema.d.ts - \
		|| (echo "schema.d.ts is stale: run make gen-api" >&2; exit 1)
