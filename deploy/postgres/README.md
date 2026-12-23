# deploy/postgres/

A single-host deployment unit for a self-hosted PostgreSQL, alongside `server/`, `worker/`, `listener/`, `web/` and `traefik/`: its own compose file, started and stopped on its own, with its own data volume.
For setups that don't use a managed database such as RDS and run the database in Docker directly on the application server.
Its structure matches `dexter-go/deploy/postgres`. <!-- scaffold-only -->

## Files

| File | Purpose |
| --- | --- |
| `docker-compose.yaml` | The `postgres:latest` container, the named volume `dexter-full-postgres-data`, the health check, a loopback-only port mapping |
| `.env.example` | Secrets template; written by hand as `.env` on the server and read when compose starts |
| `initdb/` | Mounted at `/docker-entrypoint-initdb.d`; the `*.sql` / `*.sh` files in it run once, in file name order, only when the data volume is empty |

## First Deployment

1. Make sure `dexter-full-network` exists (start `deploy/traefik` first, or run `docker network create dexter-full-network` by hand).
2. Write `.env` by hand in `/srv/dexter-full/postgres/` on the server (`.env.example` is excluded from the deployment rsync and never reaches the server):

   ```dotenv
   POSTGRES_USER=postgres
   POSTGRES_PASSWORD=<strong-password>
   POSTGRES_DB=dexter_full
   POSTGRES_PORT=5432
   ```

   Write a `$` in the password as `$$` (compose interpolates variables).
3. Optional: copy `migrations/*.sql` into `initdb/` to create the tables automatically on the first start; or initialize after starting (see the next section).
4. Start it and wait for the health check to pass:

   ```bash
   cd /srv/dexter-full/postgres && docker compose up -d --wait
   ```

5. Copy the password into `database.password` in `deploy/server/config.yaml`, `deploy/worker/config.yaml` and `deploy/listener/config.yaml`
   (inside the network, reach it by the service name `postgres`, with `require_auth: "scram-sha-256"`), then release the application units the usual way.

## Initializing the Schema

`initdb/` runs only once, when the data volume is empty; files added later never run. Initialize a running database in either of these ways:

```bash
# On the server, run through the container (no local psql needed); the migration files are safe to rerun
for f in migrations/*.sql; do
  docker exec -i dexter-full-postgres psql -U postgres -d dexter_full -v ON_ERROR_STOP=1 < "$f"
done
```

```bash
# From your machine through an SSH tunnel + make init-sql (backend/cmd/migrate, runs migrations/*.sql in file name order)
ssh -L 5432:127.0.0.1:5432 ec2-user@<host>
DATABASE_PASSWORD=<password> DATABASE_REQUIRE_AUTH=scram-sha-256 make init-sql
```

The migration files carry their own transactions and are safe to rerun; data backfills and fixes for deployed databases go through `migrations/upgrades/`, see `migrations/README.md`.

## Access

| From | Address | Notes |
| --- | --- | --- |
| `server` / `worker` / `listener` containers | `postgres:5432` | Also on `dexter-full-network`; use the compose service name |
| The server itself | `127.0.0.1:5432` | The port is bound only to the loopback address and not exposed to the internet |
| A development machine | SSH tunnel | `ssh -L 5432:127.0.0.1:5432 ec2-user@<host>` |

Inside the container, `docker exec dexter-full-postgres psql -U postgres` goes through the Unix socket, and the image trusts local connections by default (`trust`), so no password is needed;
connections from the network always use `scram-sha-256`.

## Day-to-Day Operations

```bash
docker compose logs -f                                                                     # View the logs
docker exec dexter-full-postgres pg_dump -U postgres -Fc dexter_full > dexter_full.dump     # Logical backup
docker exec -i dexter-full-postgres pg_restore -U postgres -d dexter_full --clean --if-exists < dexter_full.dump  # Restore
```

To tune for the machine's size, uncomment the `command:` block in the compose file and override server parameters with `-c key=value`; they take effect after `docker compose up -d`, with no re-initialization.

## Versions and Upgrades

- The image is `postgres:latest` (currently 18.x). PostgreSQL data directories are not compatible across major versions: once `docker compose pull` fetches a new major version,
  the container fails to start because the data directory version doesn't match. **Back up before a major upgrade**, then migrate with `pg_dump`/`pg_restore` or `pg_upgrade`;
  for a minor upgrade (e.g. 18.6 → 18.7), just `pull` + `up -d`.
- The 18+ images put `PGDATA` in `/var/lib/postgresql/<major>/docker`, so the compose file mounts the volume at the parent directory `/var/lib/postgresql`.
  Don't change it back to `/var/lib/postgresql/data`; the 18+ images refuse to start with it.
- `POSTGRES_INITDB_ARGS=--data-checksums` takes effect only on the first initialization.

## Relation to CI

- `.github/workflows/deploy.yml` only rsyncs `deploy/` to the server (excluding `.env`, `.env.example` and `README.md`); it never starts or restarts the containers in this directory;
  every start, stop and upgrade is done by hand.
- The data is in the named volume `dexter-full-postgres-data`, not in this directory, so rsync `--delete` doesn't touch it. Files put into `initdb/` by hand are deleted on the next sync,
  but `initdb/` only runs on the first initialization anyway, so this has no practical effect.
