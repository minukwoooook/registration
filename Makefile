COMPOSE := docker compose
PYTEST  := cd backend && uv run pytest -c pyproject.toml

.PHONY: up down db-reset test test-unit test-db test-frontend e2e lint job

up:
	$(COMPOSE) up -d --build --wait

down:
	$(COMPOSE) down

# Drops everything in the app schema, then applies migrations, db/dev stubs and seed.
db-reset:
	$(COMPOSE) run --rm db-init python /db/tools/migrate.py reset --dev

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
	uv run --project backend python db/tools/check_rules.py
	cd backend && uv run ruff check . ../db/tools
	cd frontend && npm run lint

# make job JOB=recompute-status
job:
	scripts/run-job.sh $(JOB)
