# deploy/redis/

A single-host deployment unit for a self-hosted Redis, alongside `server/`, `worker/`, `listener/`, `web/` and `traefik/`: its own compose file, started and stopped on its own, with its own data volume.
For setups that don't use a managed cache such as ElastiCache and run Redis in Docker directly on the application server.
Its structure matches `dexter-go/deploy/redis`. <!-- scaffold-only -->

## Files

| File | Purpose |
| --- | --- |
| `docker-compose.yaml` | The `redis:7-alpine` container, the named volume `dexter-full-redis-data`, the ACL user injection, the health check, a loopback-only port mapping |
| `redis.conf` | Persistence (RDB + AOF), memory policy, network parameters; contains no secrets |
| `.env.example` | Secrets template; written by hand as `.env` on the server and read when compose starts |

## First Deployment

1. Make sure `dexter-full-network` exists (start `deploy/traefik` first, or run `docker network create dexter-full-network` by hand).
2. Write `.env` by hand in `/srv/dexter-full/redis/` on the server (`.env.example` is excluded from the deployment rsync and never reaches the server):

   ```dotenv
   REDIS_USER=admin
   REDIS_PASSWORD=<strong-password>
   REDIS_PORT=6379
   ```

   Write a `$` in the password as `$$` (compose interpolates variables).
3. Start it and wait for the health check to pass:

   ```bash
   cd /srv/dexter-full/redis && docker compose up -d --wait
   ```

4. Copy the user name and password into `redis.username` / `redis.password` in `deploy/server/config.yaml`, `deploy/worker/config.yaml` and `deploy/listener/config.yaml`
   (inside the network, reach it by the service name `redis`), then release the application units the usual way.

## Authentication Model

- Uses Redis 6+ ACLs: the built-in `default` user is disabled, and `REDIS_USER` has access to every key, channel and command; it corresponds to `redis.username` / `redis.password` in each unit's configuration.
- The user and password are injected through the compose `command` as a `--user ...` directive; the secrets exist only in `.env`, so `redis.conf` is safe to commit to the repository.
- The health check runs `redis-cli --user $REDIS_USER ping`, with the password taken from the container's environment variable `REDISCLI_AUTH`, so it never appears on the command line.

## Access

| From | Address | Notes |
| --- | --- | --- |
| `server` / `worker` / `listener` containers | `redis:6379` | Also on `dexter-full-network`; use the compose service name |
| The server itself | `127.0.0.1:6379` | The port is bound only to the loopback address and not exposed to the internet |
| A development machine | SSH tunnel | `ssh -L 6379:127.0.0.1:6379 ec2-user@<host>` |

Interactive access inside the container (the password is taken from `REDISCLI_AUTH` automatically):

```bash
docker exec -it dexter-full-redis redis-cli --user admin
```

## Persistence and Memory

- `redis.conf` turns on both RDB snapshots and AOF (`appendfsync everysec`), so unconsumed messages in Redis Streams survive a restart.
- `maxmemory-policy noeviction`, with no `maxmemory` set by default: Streams and cache keys must not be evicted silently. To limit memory, first size the machine and set up monitoring,
  then turn on `maxmemory` in `redis.conf`.

## Day-to-Day Operations

```bash
docker compose logs -f                                                      # View the logs
docker exec dexter-full-redis redis-cli --user admin INFO persistence        # View the persistence status
docker exec dexter-full-redis redis-cli --user admin BGSAVE                  # Trigger a snapshot by hand
docker run --rm -v dexter-full-redis-data:/data -v "$PWD":/backup alpine \
  tar czf /backup/redis-data.tgz -C /data .                                  # Back up the data volume
```

- After changing `redis.conf`: `docker compose up -d --force-recreate` (the configuration is mounted read-only, so `CONFIG REWRITE` is unavailable; this is expected).
- Rotating the password: change `.env`, run `docker compose up -d` to recreate the container, then update each unit's `config.yaml` to match.

## Relation to CI

- `.github/workflows/deploy.yml` only rsyncs `deploy/` to the server (excluding `.env`, `.env.example` and `README.md`); it never starts or restarts the containers in this directory;
  changes to `redis.conf` are synced, but take effect only after a manual `up -d --force-recreate`.
- The data is in the named volume `dexter-full-redis-data`, not in this directory, so rsync `--delete` doesn't touch it.
