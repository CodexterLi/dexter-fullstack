# migrations/seed/

Reserved for system seed data that is required to run and is suited to being expressed in SQL. The current schema depends on no built-in data, so there are no SQL files yet.

`make init-sql` doesn't run this directory; when needed, run it explicitly after the schema is initialized, for example:

```bash
docker compose exec -T postgres psql -U postgres -d dexter_full -v ON_ERROR_STOP=1 < migrations/seed/001_description.sql
```

What belongs here: data every environment needs, that doesn't depend on the deployment environment or real users, can be rerun idempotently (`ON CONFLICT ...`) and contains no sensitive values.
Sample users, test wallets, demo API keys and fixes to production data don't belong here (the last go in `../upgrades/`).
