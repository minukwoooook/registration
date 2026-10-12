COMPOSE := docker compose
PYTEST  := cd backend && uv run pytest -c pyproject.toml

.PHONY: up down db-reset db-load-snapshot db-snapshot test test-unit test-db test-frontend e2e lint job gen-api

up:
	$(COMPOSE) up -d --build --wait

down:
	$(COMPOSE) down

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
	$(PYTEST) tests/unit ../db/tools/tests

# Needs the oracle service (make up); uses the REG_TEST schema (D9).
test-db:
	$(PYTEST) tests/db

test-frontend:
	cd frontend && npm test -- --run

e2e:
	cd e2e && npx playwright test

lint:
	uv run --project backend python db/tools/check_rules.py db/migrations db/dev db/company
	cd backend && uv run ruff check . ../db/tools
	cd frontend && npm run lint

# make job JOB=recompute-status
job:
	scripts/run-job.sh $(JOB)

# D5: backend OpenAPI -> frontend/src/api/schema.d.ts (no DB needed). Run after API changes.
gen-api:
	cd backend && uv run python -c "import json; from app.config import Settings; from app.main import create_app; print(json.dumps(create_app(Settings(db_dsn='-', db_user='-', db_password='-', internal_api_token='-')).openapi()))" > ../frontend/.openapi.json
	cd frontend && npx openapi-typescript .openapi.json -o src/api/schema.d.ts
