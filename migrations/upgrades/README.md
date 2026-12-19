# migrations/upgrades/

One-off upgrade scripts for deployed databases: backfilling existing data, switching constraints, pre-checks before dangerous changes and so on.

Register each new script here:

| Script | Purpose |
| --- | --- |
| `20261124_add_passkeys.sql` | Adds the `passkeys` table to databases initialized before passkey sign-in launched (same content as `002_passkeys.sql`, safe to rerun) |
| `20261125_add_api_keys.sql` | Adds the `api_keys` table to databases initialized before API keys launched (same content as `003_api_keys.sql`, safe to rerun) |

## Boundary with the Top-Level Migrations

- The top-level `NNN_description.sql` files describe the schema needed to bring an empty database to the current structure, and are also sqlc's input.
- `upgrades/YYYYMMDD_description.sql` serves only data that already exists, and is read by neither `make init-sql` nor `make sqlc`.
- When the schema changes, an upgrade alone is not enough: the top-level migrations must still bring an empty database to the current structure.

## Script Requirements

- Name scripts `YYYYMMDD_description.sql`; several on the same day get a two-digit sequence number (`20260812_01_...`).
- The header states Purpose / Preconditions / Rollback / Validation in English.
- `BEGIN; ... COMMIT;` by default; idempotent where possible; destructive changes check the existing data first, and `RAISE EXCEPTION` when safety can't be determined.
- Backfills of large tables assess locks, WAL and batch size; scripts record no connection strings, passwords or real user information.
- When new code depends on the new structure, upgrade the database first, then release the application; record the run in each environment in the release notes.
