# dexter-full

English | [简体中文](README.zh-CN.md)

A **full-stack** scaffold: the template new projects start from. <!-- scaffold-only -->
A Go modular monolith backend + a Vite / React frontend, in one repository, deployed on one domain.

- **Backend** (`backend/`): one Go module builds several separately deployed binaries: **server** (HTTP API + WebSocket), **worker** (scheduled jobs) and **listener** (on-chain listener).
  Hand-written wiring in bootstrap (no dependency injection framework), application / domain / infrastructure / transport layers, sqlc data access, Google-style responses,
  wallet login (Sign-In with Ethereum) + passkeys, JWT sessions and revocation, rate limiting, an MCP endpoint for AI agents, Redis Stream notifications + WebSocket push.
- **Frontend** ([`web/`](web/README.md)): a client-only Vite + React + TypeScript SPA, a pnpm project of its own.
  App shell and routing, an API client (name conversion, refresh on 401, normalized errors), TanStack Query, Zustand, i18n, light and dark themes, an nginx image.

<!-- scaffold-only:begin -->
This is the full-stack scaffold: a Go monolith backend plus a frontend.
The frontend is a copy of `dexter-vite`; the two already follow the same API conventions.
For the backend alone, see "[Backend only](#backend-only)" below; for the frontend alone, use `dexter-vite` directly.

Good for: complete products for small and medium-sized businesses. You want worker / listener to be deployed and scaled on their own,
but don't want to pay the microservice tax (gRPC, multiple modules, contract syncing, distributed debugging), nor keep one repository for the backend and another for the frontend.
<!-- scaffold-only:end -->

> When you need real service isolation (independent scaling + independent releases + isolated failure domains), split a component out into a service of its own
> (how: section 7 of [`docs/architecture.md`](docs/architecture.md)). Grow out of the monolith first and split later; don't split from the start.

> Project docs under [docs/](./docs/README.md), and the descriptions in `docs/api/openapi.yaml`, are written in Chinese; code, comments, and API response messages are in English.

## Core Ideas

**Separate deployment ≠ microservices**:

```
            ┌─────────────────── one module: dexter-full ───────────────────┐
            │                                                               │
  cmd/server ─┐   bootstrap.InitializeServerApp   ┐                         │
  cmd/worker ─┼─► bootstrap.InitializeWorkerApp   ├─► shared business code  │
  cmd/listener┘   bootstrap.InitializeListenerApp ┘   (called in-process)   │
            │                                                               │
            └───────────────────────────────────────────────────────────────┘
                 ▼               ▼                  ▼
            own binary    own Dockerfile  own deploy & scaling
```

The three binaries share the same code (imported directly), and each has a runtime lifecycle and a deployment unit of its own.
Between processes only asynchronous messages travel: worker / listener write to a Redis Stream with `NotifyPublisher`,
and the server's `NotifyConsumer` consumes them and pushes them to users over WebSocket.

**Frontend and backend on one origin**: the browser deals with a single origin, the login cookies are first-party cookies, and no CORS is needed.

```
dev    browser ──► Vite :5173 ──┬─ /api, /health (proxied) ──► server :8080
                                └─ everything else ──────────► web/src (hot reload)

prod   browser ──► traefik :443 ─┬─ /api, /health, /mcp, /oauth/, /.well-known/ ──► server
                                 └─ everything else ──────────────────────────────► web (nginx serves the SPA)
```

## Directory Structure

```
backend/                   Go backend (one module: dexter-full, no go.work)
  cmd/                     Binary entry points (thin main → bootstrap.Initialize<Bin>App → Run)
    server/  worker/  listener/  migrate/  jwtkey/  newdomain/
  internal/
    bootstrap/             Hand-written wiring (assemble.go; auth.go / oauth.go / tokens.go hold the Provide* functions that read config) + each binary's lifecycle
    config/                Project config (embeds pkg BaseConfig)
    constants/             Context keys / headers / cookie names
    application/           Application services: auth (wallet login, passkeys, sessions and JWT) / user (cached reads)
    domain/                Entities, Repository interfaces, domain errors, cache keys
    infrastructure/
      persistence/postgres/  Repository implementations
      persistence/redisstore/ Redis storage: sessions, login challenges, rate-limit counters
      persistence/sqlc/      queries/*.sql + the generated db/
      messaging/             Redis Stream notification publishing / consuming
      external/              Third-party service clients
    transport/
      http/                dto / handler / middleware / router
      mcp/                 MCP endpoint and tools for AI agents
      websocket/           WebSocket hub and handler
    scheduler/             The worker's scheduled-job shell + an example job
    blockchain/            The listener's on-chain listener skeleton (subscription logic left as a TODO)
  pkg/                     Reusable infrastructure (no business logic)
    core/{config,errors,logger,telemetry,validator}
    http/{response,httputil}
    infra/{database,cache,stream}
    auth/{jwt,wallet}
    util/crypto
  config/                  YAML templates, one per binary
  sqlc.yaml                sqlc generation config (reads ../migrations/*.sql)
  go.mod / go.sum          Go dependencies
web/                       Frontend (Vite + React + TypeScript, a pnpm project of its own, see web/README.md)
  src/                     app / components / core / features / hooks / lib / services / store / types
  Dockerfile  nginx.conf   Frontend image (the build context is web/)
deploy/                    Production deployment: traefik / server / worker / listener / web / postgres / redis, each its own compose
migrations/                Hand-written SQL schema (sqlc's schema input) + seed/ + upgrades/
docs/                      Docs, starting at README.md: dev/01-代码规范/ (Go code style guide), api/openapi.yaml (the single source of truth for the API)
```

## Quick Start

Requires Go 1.27, Node (the version in `web/Dockerfile` is the one that counts) + pnpm, and Docker.

```bash
# 1. Start local dependencies (PostgreSQL + Redis)
docker compose up -d

# 2. Install dependencies & dev tools
(cd backend && go mod download)
make install-tools          # air + sqlc + golangci-lint
make install-web            # frontend dependencies (pnpm)

# 3. Initialize the database (safe to run again)
make init-sql

# 4. Develop (hot reload, each in its own terminal)
make dev            # server  :8080
make dev-web        # frontend :5173 (/api, /health proxied to server)
make dev-worker     # worker
make dev-listener   # listener

# 5. Verify: open http://localhost:5173/example ; the backend health check should report healthy
curl localhost:8080/health          # straight to server
curl localhost:5173/health          # through the Vite proxy, same result
```

When ports 5432 / 6379 are taken on your machine, change the ports of both compose and the app with the same environment variables:

```bash
DATABASE_PORT=55432 REDIS_PORT=56379 docker compose up -d
DATABASE_PORT=55432 REDIS_PORT=56379 make init-sql
DATABASE_PORT=55432 REDIS_PORT=56379 make dev
```

When the server is not on 8080: `DEV_API_PROXY_TARGET=http://localhost:18080 make dev-web`.
`.claude/launch.json` is for the preview panel of the Claude desktop app, with two launch configurations: `server` and `web`.
How to check each prerequisite, how to run the tests and how to wrap up: [`docs/dev/03-本地开发.md`](docs/dev/03-本地开发.md).

## API Conventions

The backend and the frontend share one set of conventions, written in [`docs/api/openapi.yaml`](docs/api/openapi.yaml), the single source of truth for the API (how to view it, and a list of the endpoints: [`docs/api/README.md`](docs/api/README.md)).
The backend implements them in `internal/transport/http` and `pkg/http/response`, the frontend in `web/src/lib/api`:

- API prefix `/api/v1`, JSON fields in snake_case (the frontend's `request` converts to and from camelCase automatically), entity IDs are UUID strings.
- After login, the access / refresh tokens are issued as HttpOnly cookies (`access_token` / `refresh_token`); `Authorization: Bearer <token>` is accepted too;
  on a 401 the frontend calls `POST /api/v1/auth/refresh` once and replays the original request.
- Every login is a session: logout, `logout-all`, or a refresh token used twice ends the session, and its tokens stop working at once. A refresh token works once, and every refresh issues a new one;
  access tokens are short-lived (30 minutes by default), because services that verify with the public key alone can't see revocations.
- Login methods: wallet (Sign-In with Ethereum; the frontend signs the `message` returned by the nonce endpoint unchanged, and each message works once) and passkey (WebAuthn, an additional way to sign in to an existing account).
- Rate limits are counted per client IP; over the limit the API answers `429` (reason `RATE_LIMIT_EXCEEDED`) with a `Retry-After` header; getting a nonce, logging in and refreshing have stricter limits than the other endpoints.
  A cross-origin frontend can read `Retry-After` and `X-Request-ID` too (they are listed in `Access-Control-Expose-Headers`).
- Errors follow Google's API error model: `{"error": {"code": <HTTP status code>, "message": "...", "status": "NOT_FOUND", "details": [{"@type": "…ErrorInfo", "reason": "USER_NOT_FOUND", "domain": "dexter"}]}}`.
  The frontend branches and translates on `reason`; the reasons live in `pkg/core/errors/codes.go`.
- `GET /health` returns `{"status": "ok" | "degraded", "checks": {"db": bool, "redis": bool}}`, and 503 when any dependency is unavailable.
- Tokens are JWTs signed with EdDSA (Ed25519), carrying `iss`, `sub` (the user ID), `exp`, `iat`, `token_type` and `sid` (the session); refresh tokens also carry `jti`. Only the server holds the private key;
  other services verify tokens locally with the public keys from `GET /.well-known/jwks.json`, and no secret is shared.
- CSRF is blocked by the backend based on where a request comes from (`Sec-Fetch-Site` / `Origin`); the frontend sends no token, and a same-domain deployment needs no configuration.
- Optional fields without a value are left out of responses, never `null`; an empty list is `[]`.
- A request that fails validation gets `400` (reason `INVALID_REQUEST`), with the field and the reason in `message`; paged lists take `page` / `page_size` and respond with `{list, total, page, page_size}`.
- Every response carries an `X-Request-ID` header (the one the request sent, otherwise generated by the server), matching `request_id` in the server logs.
- Tracing (OpenTelemetry): a request with a valid `traceparent` header (W3C Trace Context) joins that trace, otherwise a new one starts, and the logs carry `trace_id` / `span_id`; with `telemetry.enabled` on, spans and metrics go to a collector over OTLP (see "Observability" below).

The parts of the public contract that must not change casually (error body, tokens, the wallet login message, paging, etc.) are also written down in [`docs/api/contract.yaml`](docs/api/contract.yaml); the contract tests check the backend and the frontend against it.
This file is byte-for-byte identical across the backend scaffolds (`dexter-full`, `dexter-go`, `dexter-python`); `make contract-check` compares the copies in sibling directories. <!-- scaffold-only -->

Tests keep the spec and the code on both sides consistent: `make test` checks that the backend's routes and DTOs match the spec, and `make test-web` checks that the frontend's generated types are not stale and its hand-written types match the spec.
To change the API, change `openapi.yaml` first, then the backend, then run `make gen-api` to regenerate the frontend types, all three in the same change.

## Core APIs

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Liveness + DB / Redis probes (503 on failure) |
| POST | `/api/v1/auth/wallet/nonce` | Get the message to sign for wallet login (Sign-In with Ethereum) |
| POST | `/api/v1/auth/wallet/login` | Wallet login (registers the user on first login) |
| POST | `/api/v1/auth/passkey/options`, `/api/v1/auth/passkey/login` | Passkey login (two steps) |
| POST | `/api/v1/auth/refresh` | Trade the refresh cookie for new tokens (a refresh token works once) |
| POST | `/api/v1/auth/logout` | End the current session and clear the auth cookies |
| POST | `/api/v1/auth/logout-all` | End every session of the current user (login required) |
| POST / GET / DELETE | `/api/v1/passkeys`, `/api/v1/passkeys/registration/options`, `/api/v1/passkeys/:id` | Register, list and delete your own passkeys (login required) |
| POST / GET / PUT / DELETE | `/api/v1/api-keys`, `/api/v1/api-keys/:id/revoke`, `/api/v1/api-keys/:id` | Create, list, revoke and delete your own API keys (login required; the secret is returned only once, at creation) |
| GET | `/api/v1/users/me`, `/api/v1/users/:id` | Current user / a given user (login required) |
| POST | `/mcp` | MCP endpoint for AI agents (only when `mcp.enabled` is on; credentials: an API key, or a token the user granted through OAuth) |
| GET / POST | `/oauth/authorize`, `/oauth/token`, `/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource[/mcp]` | The OAuth 2.1 authorization server for `/mcp`: discovery documents, consent page, token endpoint |
| WS | `/ws?user_id=<id>` | Subscribe to notifications on the `user:<id>` channel; `GET /ws/stats` shows the connection count |

> Note: `/ws` does not authenticate yet (it only reads `user_id` from the query); this must be fixed before going live.
> That is why `deploy/traefik/dynamic.yaml` does not route `/ws` to the internet by default; once authentication is in place, open it up following the comments in that file.

### Connecting AI agents (MCP + OAuth)

`POST /mcp` only accepts tokens a user granted to a client through OAuth; the session tokens of a browser login are not accepted there. The server is its own authorization server:

1. The agent calls `/mcp` without a token, gets a `401` with a `WWW-Authenticate` header, and follows `/.well-known/oauth-protected-resource/mcp` and
   `/.well-known/oauth-authorization-server` to discover the authorization endpoint.
2. The agent sends the user's browser to `/oauth/authorize` (authorization code + PKCE `S256`). A user who is not signed in is first sent to `mcp.oauth.login_url` (with `return_to`), and comes back to the consent page after signing in.
3. Once the user consents, the browser returns to the agent's `redirect_uri` with an authorization code, which the agent trades for tokens at `/oauth/token`. The tokens are valid for `/mcp` only;
   the grant is a session of the user, and `logout-all` ends it along with the others.

There is no dynamic registration: a client is either listed in `mcp.oauth.clients`, or identifies itself with a Client ID Metadata Document (its `client_id` is an HTTPS URL it publishes;
`mcp.oauth.client_metadata_documents` controls whether these are accepted; the server needs internet access to fetch the document).
Your own scripts don't need this flow: sign in, create a key under `/api/v1/api-keys`, and send `X-Api-Key` and `X-Api-Secret` with requests to `/mcp`.
With `mcp.oauth.enabled` off there is no authorization server, and `/mcp` accepts API keys only.

## Frontend Pages

| Route | Content |
| --- | --- |
| `/` | Home: an introduction to the tech stack and a link to the example page |
| `/example` | Example page: backend health check (`GET /health`), a Zustand-persisted counter, clipboard + toast |

For the frontend's structure, module boundaries and the rules for splitting business domains, see [`web/AGENTS.md`](web/AGENTS.md) and [`web/src/features/README.md`](web/src/features/README.md).

## Configuration

The three binaries share `internal/config.Config`; each loads its own `config/config*.yaml` and reads only the sections it needs.
Any config item can be set with an environment variable, whether or not the YAML has the key (so passwords can stay out of config files entirely); the variable name is the key path in upper case, with `.` replaced by `_`:

```bash
JWT_PRIVATE_KEY=... DATABASE_PASSWORD=... REDIS_PASSWORD=... ./backend/bin/server -config backend/config/config.yaml
```

Tokens are signed with an Ed25519 private key (EdDSA). Nothing to prepare for development: on its first start the server creates one at `backend/config/jwt.dev.pem` (git-ignored) and keeps reusing it.
In production (`server.mode: release`) the server refuses to start without a valid key: generate one with `make jwt-key` and put the single-line form it prints in `JWT_PRIVATE_KEY`,
or mount the PEM file into the container and set `jwt.private_key_file`.

Rotating the signing key:

1. Generate a new key with `make jwt-key` and replace `jwt.private_key` (or the file `jwt.private_key_file` points to).
2. At the same time, put the **old public key** in `jwt.previous_public_keys` (PEM or the single-line form; it was printed when the old key was generated, or export it from the old private key with `openssl pkey -in old.pem -pubout`).
   Tokens signed with the old key keep working and stay bound to their sessions (logout and `logout-all` take effect at once); a refresh replaces them with tokens signed with the new key; both public keys appear in `/.well-known/jwks.json`.
3. Once `jwt.refresh_token_expire` has passed (7 days by default; by then every token signed with the old key has expired), remove the old public key from `previous_public_keys`.

Changing the key without listing the old public key invalidates every issued token at once (everyone has to sign in again). `jwt.trusted_public_keys` is a different thing: it holds the public keys of **other issuers**,
whose tokens pass on their signature alone and have no session here, so don't put your own old public key there: old access tokens could then not be revoked before they expire.

Login-related config lives only in the server's YAML (`config/config.yaml`, `deploy/server/config.yaml`):

| Section | What it does | Watch out for |
| --- | --- | --- |
| `jwt.access_token_expire` | Access token lifetime, default `30m` | Services that verify with the public key alone can't see logouts; don't make it longer |
| `siwe` | The site in the wallet login message (`domain` / `uri`), the statement, the chain ID, the nonce lifetime | `domain` / `uri` must match the frontend pages, or wallets warn the user |
| `passkey` | WebAuthn `rp_id`, `rp_name`, the allowed page `origins`, the challenge lifetime | `rp_id` is the frontend's domain; changing it after launch invalidates every registered passkey |
| `rate_limit` | Rate limits per client IP, two rules: `auth` (getting a nonce, logging in, refreshing) and `api` (every `/api/v1` endpoint and `/mcp`); `timeout` (default `200ms`) caps a single counter lookup, and a lookup that times out lets the request through | Behind a reverse proxy, `server.trusted_proxies` must be set, or every client shares the proxy's address and one quota |
| `mcp.enabled` | Whether `POST /mcp` is registered | Off by default in the deploy templates; when it is on, `mcp.oauth.enabled` must be on too |
| `mcp.oauth` | OAuth authorization for `/mcp`: `issuer` (the API's public address, scheme and host only), `login_url` (the frontend's login page), `client_metadata_documents`, `clients` (pre-registered clients) | `issuer` must be https in release mode; in a same-domain deployment it is the site's address, and the gateway must send `/mcp`, `/oauth/` and `/.well-known/` to the server |

The server refuses to start when the `siwe` or `passkey` config is invalid. Sessions, login challenges and rate-limit counters all live in Redis, shared by every server replica.

Primary keys are UUIDv7 generated in the application (the standard library's `uuid`), so instances need no machine IDs assigned.

### Observability (OpenTelemetry)

The YAML of each of the three binaries has a `telemetry` section (environment variables `TELEMETRY_ENABLED`, `TELEMETRY_ENDPOINT`, `TELEMETRY_SERVICE_NAME`, `TELEMETRY_SAMPLE_RATIO`):

```yaml
telemetry:
  enabled: false                      # whether to send spans and metrics to a collector over OTLP/HTTP; trace ID propagation and logs don't depend on it
  endpoint: "http://localhost:4318"   # the collector's OTLP/HTTP base URL
  service_name: ""                    # empty: the binary's name (server / worker / listener)
  sample_ratio: 1.0                   # sampling ratio for new traces; a caller's sampling decision is followed
```

- Trace IDs exist even when it is off (the default): every request's logs carry `trace_id` / `span_id`, and `traceparent` is accepted and passed downstream as usual; spans are just not recorded or exported.
- When it is on: one server span per HTTP request (except `/health`), one span for each job run in the worker and each Stream message the server consumes, with the PostgreSQL statements and Redis commands they issue as child spans;
  metrics cover HTTP request duration (`http.server.request.duration`), the pgx connection pool, the Redis connection pool and the Go runtime, exported every 60 seconds.
- With `enabled: true` and an empty or malformed `endpoint`, the binary refuses to start. An unreachable collector does not affect the service: exporting retries in the background, and a failure only logs one `Telemetry error` WARN; on exit it waits at most 5 seconds to flush the buffered data.
- Nothing sensitive is exported: no request headers, query strings or request bodies; SQL carries only the statement text without parameter values, Redis only the command name, and a panic only its type and stack.
- To see it locally: run a collector or Jaeger with an OTLP/HTTP receiver (port 4318), set `telemetry.enabled` to `true`, then start the server.
- At the public entry point, the gateway should strip or rewrite any `traceparent` that clients send: a request carrying the "sampled" flag bypasses `sample_ratio` and is recorded in full.

To investigate goroutine leaks or performance problems, set `server.pprof_addr` (e.g. `127.0.0.1:6060`) on the server to start a separate pprof listener, including `/debug/pprof/goroutineleak`; it is off by default, and must not be exposed to the internet.

`cors.allowed_origins` is also the list of trusted origins for CSRF protection: a cross-origin write request from a browser is let through only if its origin is in the list, otherwise it gets 403.
In the default same-domain deployment the frontend's requests are same-origin and don't depend on this list; add an origin only when there is another, cross-origin frontend.

The frontend's config is in `web/.env.example`: `VITE_API_BASE_URL` (empty = same origin) and `DEV_API_PROXY_TARGET`, used only by the dev server.

## Development Commands

```bash
make fmt && make lint && make test   # Go: format / golangci-lint / unit tests
make test-web                        # Frontend: stale generated types + ESLint + tsc + Vitest + Prettier check
make gen-api                         # Regenerate the frontend types after changing docs/api/openapi.yaml
make build-all                       # All Go binaries → backend/bin/
make build-web                       # Frontend type check + build → web/dist
make test-db                         # Start a throwaway PostgreSQL container and run the tests that need a real database (repositories, transactions, the wiring's startup test)
make sqlc                            # After changing migrations/*.sql or backend/internal/infrastructure/persistence/sqlc/queries/*.sql
make new-domain order                # Generate a business domain from its CREATE TABLE in migrations/: sqlc, repository, service, DTO, handler, routes, tests and OpenAPI
make new-project NAME=shop DIR=../shop   # Create a new project from this scaffold (optional MODULE=, TITLE=) (scaffold-only)
make check-new-project               # Check that a newly created project has no trace of the scaffold (scaffold-only)
make jwt-key                         # Generate a token signing key (Ed25519); prints the public key, the key ID and the single-line form
```

`make help` lists every command.

## Images

```bash
make docker-all                # All images, default tag localhost/dexter-full/<unit>:local
make docker-server             # A single Go image; likewise docker-worker / docker-listener
make docker-web                # Frontend image (nginx serving web/dist)
```

- Go images use `backend/cmd/<bin>/Dockerfile` with `backend/` as the build context, and copy only `cmd/`, `internal/` and `pkg/` (`backend/.dockerignore` keeps local configs and tests out);
  config is not baked into the images: each unit's `config.yaml` is mounted at run time.
- The frontend image uses `web/Dockerfile` with `web/` as the build context: a Node stage runs `pnpm build`, and an nginx stage serves `dist/` (`/assets/` is cached long-term; every other path falls back to `index.html`, uncached).

## Deployment

Production deployment lives in `deploy/`: one compose project per runtime unit, all sharing the Docker network `dexter-full-network`.

| Directory | Runtime unit | Notes |
| --- | --- | --- |
| `deploy/traefik/` | Reverse proxy | Entry point on 80/443, Let's Encrypt certificates; creates `dexter-full-network`; routes requests to server and web by path |
| `deploy/server/` | server | Pulls the image from the registry, mounts `deploy/server/config.yaml` |
| `deploy/worker/` | worker | Same, mounts `deploy/worker/config.yaml`; runs as a single instance |
| `deploy/listener/` | listener | Same, mounts `deploy/listener/config.yaml`; runs as a single instance |
| `deploy/web/` | Frontend | nginx serving the build output of `web/`; stateless, no config file |
| `deploy/postgres/` | Self-hosted PostgreSQL | Data in a named volume; port bound to loopback only |
| `deploy/redis/` | Self-hosted Redis | ACL user + RDB/AOF; port bound to loopback only |

- **Same domain**: the frontend and the API share one domain; `deploy/traefik/dynamic.yaml` sends `/api`, `/health`, plus `/mcp`, `/oauth/` and `/.well-known/` (MCP and its OAuth endpoints) to the server, and every other path to web.
  This domain must match `cookie.domain`, `cors.allowed_origins`, `siwe.domain` / `siwe.uri`, `passkey.rp_id` / `passkey.origins` and `mcp.oauth.issuer` / `mcp.oauth.login_url` in `deploy/server/config.yaml`.
- `server` / `worker` / `listener` reach the self-hosted infrastructure by the service names `postgres` and `redis`.
- `.github/workflows/deploy.yml`: on a push to the `testnet` branch (or a manual run), builds ARM64 images for what changed and pushes them to ECR (a change in `backend/internal/`, `backend/pkg/` or `backend/go.mod` builds every Go unit,
  a change in `backend/cmd/<bin>/` builds that unit, a change in `web/` builds the frontend), rsyncs `deploy/` to `/srv/dexter-full` on the server, then runs `docker compose up -d` for each changed unit;
  a unit where only `deploy/<unit>/config.yaml` changed is just restarted. `postgres/` and `redis/` are started and stopped by hand; the first-deployment steps are in each directory's README.
- The repository needs: the variable `ECR_REGISTRY` (optionally `AWS_REGION`), the secrets `AWS_KEY`, `AWS_SECRET`, `SSH_PRIVATE_KEY` and `SSH_HOST`; and four repositories created in ECR beforehand:
  `dexter-full/server`, `dexter-full/worker`, `dexter-full/listener` and `dexter-full/web`.
- `change-me` and `example.com` in each unit's `config.yaml`, and `example.com` in `deploy/traefik/dynamic.yaml`, are placeholders that must be replaced before deploying
  (the private repository serves directly as the source of the production config).
- `jwt.private_key` in `deploy/server/config.yaml` is the token signing key, and the placeholder makes the server refuse to start: generate one with `make jwt-key` and fill it in,
  or use the environment variable `JWT_PRIVATE_KEY` / a mounted file plus `jwt.private_key_file` instead.

First-deployment order: `traefik` → `postgres` / `redis` (hand-written `.env`) → initialize the schema (see `deploy/postgres/README.md`) → `server` / `worker` / `listener` → `web`.

Local development still uses the root `docker-compose.yaml` to start PostgreSQL + Redis (for development only, not part of deployment).

<!-- scaffold-only:begin -->
## Start a new project from it

`make new-project NAME=shop DIR=../shop [MODULE=github.com/you/shop] [TITLE="Shop"]`: copies, renames and runs `git init`; nothing of the scaffold is left in the new project.
Then replace `example.com` and `change-me` in `deploy/`. The rules and how to write the markers: chapter 13 of [`docs/dev/01-代码规范/`](docs/dev/01-代码规范/07-工具链.md).
<!-- scaffold-only:end -->

## Backend only

When you don't need the frontend (an API only, or paired with another frontend or an app), remove the frontend part; the backend's code and commands are unaffected:

1. Delete `web/`, `deploy/web/`, and the `web` launch configuration in `.claude/launch.json`.
2. `Makefile`: delete `dev-web`, `install-web`, `build-web`, `test-web`, `docker-web` and their help text, and remove web from `docker-all` and `clean`.
3. `.gitignore`: delete the frontend section.
4. `deploy/traefik/dynamic.yaml`: delete the `web` router and the `web` service, and leave only the domain in the `api` router's rule (e.g. `` Host(`api.example.com`) ``).
   When the frontend is on another domain, add its origin to `cors.allowed_origins` in `deploy/server/config.yaml`, and set `cookie.domain` to the parent domain both share.
5. `.github/workflows/deploy.yml`: remove `web` from `ALL_SERVICES`, delete the `web/` change detection and the `build-web` job, and remove `build-web` from the `needs` / `if` of `deploy`.
6. Delete `gen-api` from the `Makefile`; keep `docs/api/openapi.yaml` and the backend sync test (`router/openapi_test.go`) as they are: they don't depend on the frontend.
7. Docs: the frontend-related content in `README.md`, `AGENTS.md`, `docs/architecture.md`, `docs/dev/02-改接口.md`, and sections 1.6 and 6.4 of `docs/dev/01-代码规范/`.

## Extending

- **Add a business domain**: first write the CREATE TABLE script in `migrations/`, then `make new-domain order` generates every backend layer from the table's columns (it compiles and passes the tests; with no table yet, it first writes a starter script with placeholder columns), then run `make gen-api`; the order when writing it by hand: write the API in `docs/api/openapi.yaml` first → domain (entity + Repository interface) → sqlc queries → postgres implementation → application → dto / handler / routes,
  call its constructors directly in `internal/bootstrap/assemble.go`, and add real-database tests for the new repository (`make test-db`); after `make gen-api`, add the frontend types, `web/src/services/<resource>.ts` and `web/src/hooks/queries/`,
  and copy `web/src/features/example/` for the pages.
- **Add an MCP tool**: register it with `sdk.AddTool` in `internal/transport/mcp/tools.go`, add the application services it calls to `mcp.Services` and pass them in `bootstrap.ProvideMCPEndpoint`;
  tools run only for the authenticated user and never read the user from their arguments (rules: section 3.8 of `docs/dev/01-代码规范/`).
- **Add a scheduled job**: copy `internal/scheduler/example_job.go` and register it in `bootstrap.ProvideScheduler`;
  when it needs business logic, construct the repositories and services it needs in `InitializeWorkerApp` in `bootstrap/assemble.go`.
- **Connect to a real chain**: in `subscribe()` in `internal/blockchain/listener.go`, bring in `go-ethereum` to subscribe to contract logs, and have the events call application services directly.
- **Split out a service**: move a `cmd/` and its `internal` subtree into a module of its own + gRPC (only when real isolation / scaling / team needs drive it).

All docs start at [`docs/README.md`](docs/README.md); the system architecture is in [`docs/architecture.md`](docs/architecture.md).
The Go code style guide is in [`docs/dev/01-代码规范/`](docs/dev/01-代码规范/README.md) (every change must follow it), the frontend's in [`web/AGENTS.md`](web/AGENTS.md);
finer details of the layers and conventions are in [`AGENTS.md`](AGENTS.md), [`backend/internal/application/README.md`](backend/internal/application/README.md) and [`migrations/README.md`](migrations/README.md).
