# migrations/

This directory maintains the PostgreSQL schema; it is the schema source for initializing an empty database (`make init-sql`) and for sqlc generation (`make sqlc`).

## What Each Path Is For

| Path | Purpose | Run automatically |
| --- | --- | --- |
| `NNN_description.sql` | Schema SQL in numbered order, read by initialization and sqlc | `make init-sql` |
| `seed/` | Optional system seed data | No |
| `upgrades/` | One-off upgrade, backfill or fix scripts for deployed databases | No |

`cmd/migrate` (`make init-sql`) reads only the top-level `*.sql` files of this directory and runs them in lexical file name order;
it never recurses into `seed/` or `upgrades/`. `sqlc.yaml` likewise reads only the top-level SQL.

## Current Schema

| File | Objects | Notes |
| --- | --- | --- |
| `001_init.sql` | `users`, `update_updated_at_column()` | Wallet users and the updated-at trigger |
| `002_passkeys.sql` | `passkeys` | Passkeys registered by users (WebAuthn credentials) |
| `003_api_keys.sql` | `api_keys` | API keys created by users (credentials for programmatic access) |

- `users.id` is a UUIDv7 generated in the application (`UUID` type).
- `users.wallet_address` is the unique identifier of a wallet user (stored in lower case).
- `passkeys.credential_id` is the WebAuthn credential ID (unique, looked up at sign-in); `passkeys.credential` is the credential record (public key, signature counter, flags) as JSON,
  read and written whole by the application and never parsed by the database. Deleted in cascade when the user is deleted.
- `api_keys.key` is the public key identifier (unique, `dk_` prefix); the secret is stored only as a bcrypt hash (`secret_hash`), and the plaintext is returned only once, at creation. Deleted in cascade when the user is deleted.

## Initializing the Database

```bash
make init-sql                                   # Uses the database section of config/config.yaml
DATABASE_HOST=db.internal DATABASE_PASSWORD=... make init-sql   # Override with environment variables
```

This repository's migration files **carry their own `BEGIN; ... COMMIT;` and are safe to rerun** (`IF NOT EXISTS`, `CREATE OR REPLACE`),
so running `make init-sql` against the same database again is safe. But it is not a migration tool that records versions:
schema changes and data backfills for deployed databases go through `upgrades/`.

## Changing the Schema

1. Add the next `NNN_description.sql` (a three-digit zero-padded number, an English underscore description), keeping the transaction wrapper and rerun safety.
2. Add English `COMMENT ON TABLE` / `COMMENT ON COLUMN` for tables and non-obvious columns (they end up in the comments of the sqlc generated code).
3. Update the queries under `internal/infrastructure/persistence/sqlc/queries/` to match.
4. Run `make sqlc`, then `make fmt`, `make lint` and `make test`.
5. If the database is already deployed, also prepare an `upgrades/` script and run it by hand as part of the release process.

Don't change only the sqlc generated files; `queries/*.sql` and the schema SQL in this directory are the generation input.

## SQL Conventions

- SQL comments and database object comments are in English, like all code comments (see the language convention at the top of the code style guide); only the documents under `docs/` are in Chinese.
- Table, column and index names are `snake_case`; primary keys default to UUIDv7 generated in the application (`UUID` type, standard library `uuid.NewV7()`).
- Time columns use `TIMESTAMPTZ`, with creation times defaulting to `NOW()`; floating-point types are forbidden for amounts.
- Foreign keys must choose their delete behavior explicitly: `CASCADE`, `RESTRICT` or `SET NULL`.
- Leave uniqueness and business constraints to PostgreSQL wherever possible, rather than relying only on validation in the application.
- Passwords, API secrets, private keys and tokens must never appear in plaintext in the schema, seeds or upgrade scripts.
