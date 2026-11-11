# db/ rules

This file owns the DB rules. Other docs link here instead of repeating them; `make lint` enforces the checkable ones (`db/tools/check_rules.py`).

- **Oracle 19c** in production (locally `gvenzl/oracle-xe:21`, PDB `XEPDB1`, [ADR-0019](../docs/adr/0019-local-container-env-21c-xe.md)). Use nothing newer than 19c: no JSON data type, SQL macros, or blockchain tables.
- Identifiers are **30 characters or fewer**.
- Every object we create (table, view, constraint, index) has an **`R_` prefix** because the company schema is shared ([ADR-0021](../docs/adr/0021-r-prefix-for-db-objects.md)). Docs use the unprefixed logical names. Existing company tables (`PRODUCT_TYPE`, the mail table) and local-only `DEV_*` objects have no prefix.
- Code values live in the `CODE` table, not in CHECK constraints. Structured values are EAV rows, not JSON ([ADR-0006](../docs/adr/0006-eav-over-json.md)).
- External data (ERP Project/Milestone, HR, Product Type, mail table) is read only through read-only `V_` views and the app never writes to it ([ADR-0003](../docs/adr/0003-snapshot-erp-project.md)).
- Tables, columns, owner views (`V_REG_*`): [docs/erd.md](../docs/erd.md).

## Migrations

- `migrations/V00N__<stage>.sql`, numbered, applied by `tools/migrate.py` and recorded in `SCHEMA_VERSION`. Add one only when a stage changes the schema; a stage without schema changes adds none.
- Before the first company application you may edit existing V-files (local uses `make db-reset`). After the first company application, add new files only (D3 in [implementation-plan.md](../docs/implementation-plan.md)).
- Layout: `dev/stub` stubs the external views locally, `dev/seed` is the default seed, `dev/snapshot` holds saved screen data, `company/` is applied by hand in the company DB only, `grants/owner_views.sql` grants the owner views.
- `make db-reset` must give the same result when run twice.
- The company schema's real external table names are still assumed: [docs/README.md](../docs/README.md) → 미결 사항.
