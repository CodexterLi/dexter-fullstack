# AGENTS.md — dexter-full

<!-- scaffold-only:begin -->
This is the full-stack scaffold: the template new projects start from (`make new-project`). The backend is the Go monolith scaffold, its internals aligned with `services/api` in `dexter-go`; the frontend is a copy of `dexter-vite`, and general fixes made there must be synced into `web/`.
<!-- scaffold-only:end -->
A Go modular monolith backend in `backend/` (one module, `dexter-full`, builds several separately deployed binaries) + a `web/` frontend (Vite + React + TypeScript, a pnpm project of its own), in one repository, deployed on one domain.
The backend uses hand-written wiring in bootstrap, DDD layers and sqlc: **one module, several binaries, sharing in-process**, with no gRPC and no network calls between services.
This file guides AI agents working in this repository. It covers the Go backend and the repository as a whole; **read `web/AGENTS.md` before changing the frontend**. `CLAUDE.md` is the single line `@AGENTS.md`, which imports this file: rules are written here only.

## Where to Look

Documents under `docs/` are not loaded automatically; read them from the table below when you need them. The entry point is `docs/README.md`: where each kind of document lives, and which one to update when something changes.

| To do this | Read |
| --- | --- |
| Understand how the system is built: run units, directories, layers, external dependencies, architecture decisions | `docs/architecture.md` |
| Write or change Go code | The relevant files in `docs/dev/01-代码规范/`; the file index is in the overview imported below |
| Change a feature | `docs/features/<domain>/`: `认证` (auth: sessions and tokens, wallet login, passkeys), `APIKey`, `用户` (users), `MCP` (endpoint and tools, OAuth authorization), `通知推送` (notification push), `限流` (rate limiting), `可观测性` (observability) |
| Add, change or remove an API | `docs/dev/02-改接口.md`; the API is defined in `docs/api/openapi.yaml` |
| Connect an MCP client to `/mcp`, or troubleshoot one that can't connect | `docs/dev/04-MCP接入与排查.md` |
| Find what is still to be done and the known issues | `docs/todo/README.md` |
| Change the frontend | `web/AGENTS.md` |

Below, "style guide 3.8" means section 3.8 of `docs/dev/01-代码规范/`.

## Code Style Guide (Always Follow)

The full guide is in `docs/dev/01-代码规范/`, split by chapter into 7 files, with chapter and section numbers continuing across files. It is the only standard for writing Go code in this repository and takes precedence over general Go habits. The frontend's guide is [web/AGENTS.md](web/AGENTS.md).
What is imported below is its overview: the file index, and chapter 14, "Checklist for every change". The other files are not loaded automatically.

@docs/dev/01-代码规范/README.md

- **Before writing code**: from the file index, read the files this change needs, and confirm which layer the new code goes in, how to name it, and whether the dependency direction is allowed. When unsure which to read, read them all.
- **After writing code**: go through chapter 14, "Checklist for every change", item by item; get `make fmt`, `make lint`, `make build-all` and `make test` passing, and report the results; say explicitly which items you could not do.
- **When you touch `web/`**: follow the conventions in `web/AGENTS.md`, and get `make test-web` and `make build-web` passing.
- **When the guide and the code disagree**: don't silently copy the old code. Either bring the code in line with the guide, or update the guide in the same change; the two must agree.

The most-used rules (`backend/.golangci.yml` and `backend/internal/architecture_test.go` mechanically enforce layer boundaries, `sqlc/db` isolation, `pkg/http/response`, `pkg/auth/jwt`, `logger.Ctx(ctx)`, `errorlint`, `gochecknoinits`, `nakedret`, import grouping, `synctest`, domain `binding:` tags, domain `Err*` sentinel mapping, and non-float monetary fields):

1. Layers: inbound adapters (handler / Job / Listener) → application → domain; infrastructure implements domain interfaces and is injected by bootstrap. Inbound adapters don't hold DB, Redis or repository implementations directly.
2. The application layer has exactly two forms: `Service` (interface + `NewService`) or `<Business>UseCase` (transactions through `TxManager.WithTx`); don't create `service/` directories.
3. Domain entities carry no `json` / `binding` tags; domain errors are `ErrXxx` sentinels; cache keys go in `domain/<domain>/cache.go`.
4. HTTP responses go out only through `pkg/http/response`; business errors use `_ = c.Error(err)`; IDs are returned as strings; response messages are in English. To change an API, change `docs/api/openapi.yaml` first; handlers carry no swag annotations.
5. Imports in three groups: standard library / this project (`dexter-full/...`) / third party; import aliases are `<domain>App`, `<domain>Domain`, `<domain>DTO`.
6. Language: `docs/` is in Chinese (including the descriptions in `docs/api/openapi.yaml`); everything else is in English: code comments, Makefiles, scripts, configuration, `AGENTS.md`, READMEs outside `docs/` and commit messages. The root `README.md` is in English and `README.zh-CN.md` is its Chinese mirror; keep the two in sync. Exceptions: the Chinese UI strings in `web/src/core/i18n/locales/` and the files generated from `docs/api/`. This is settled for the scaffold and for every project created from it; don't ask. Exported symbols must have GoDoc; API response messages are always in English. <!-- scaffold-only -->
<!-- project-only: 6. Language: `docs/` is in Chinese (including the descriptions in `docs/api/openapi.yaml`); everything else is in English: code comments, Makefiles, scripts, configuration, `AGENTS.md`, READMEs outside `docs/` and commit messages. The root `README.md` is in English and `README.zh-CN.md` is its Chinese mirror; keep the two in sync. Exceptions: the Chinese UI strings in `web/src/core/i18n/locales/` and the files generated from `docs/api/`. This is settled; don't ask. Exported symbols must have GoDoc; API response messages are always in English. -->
7. No floats for amounts, prices or quantities; times are `TIMESTAMPTZ`; primary keys are UUIDv7 generated in the application (standard library `uuid`).
8. Don't hard-code secrets, addresses or endpoints; configuration goes in YAML, and production secrets are overridden by environment variables (`jwt.private_key` → `JWT_PRIVATE_KEY`).
9. Never edit generated files (`sqlc/db/*`) by hand; after changing their input, run `make sqlc` and delete stale generated files.
10. New logic needs tests, and bug fixes need regression tests; tests reach neither the real internet nor the PostgreSQL / Redis shared on the machine (the data access layer is tested against a throwaway real PostgreSQL, see `make test-db`); use `testing/synctest` for time-dependent and concurrent logic, not `time.Sleep`.

## What This Is

- One `backend/go.mod`, several `backend/cmd/` entry points: `server` (HTTP + WebSocket), `worker` (scheduled jobs), `listener` (on-chain listener), `migrate` (database setup). The three business binaries **share** the business code in `backend/internal/` and the infrastructure in `backend/pkg/`, importing and calling it in-process, **with no gRPC and no network boundary**.
- Each binary has a hand-written `Initialize<Bin>App` in `backend/internal/bootstrap/assemble.go`, with no dependency injection framework: a missing dependency is a compile error. After adding a component, add a request that goes through it to the startup test `backend/internal/bootstrap/assemble_test.go` (run by `make test-db`) (style guide 3.7).
- `web/` is the frontend SPA: it calls the server only over HTTP, at `/api/v1/*` and `/health`, and is built into a separate nginx image; Go code neither imports nor embeds the frontend build.

## Architecture Rules

- **Separate deployment ≠ microservices**: components are deployed separately through multiple `cmd/` binaries; don't bring in gRPC or split the module for that.
- **Share, don't split**: when worker / listener need business capabilities, construct the repositories and services they need in their own `Initialize<Bin>App` and call the application layer directly; don't put synchronous network calls between binaries.
- **Only asynchronous messages cross processes**: when "another process" has to do something (such as pushing to a WebSocket connection the server holds), use a Redis Stream (`NotifyPublisher` → the server's `NotifyConsumer`).
- **Splitting off a service needs a real reason**: an independent scaling bottleneck / an independent release cadence / failure-domain or funds isolation. Without one, don't split. Grow out of the monolith first, then split (how: section 7 of `docs/architecture.md`).
- **`pkg/` holds only infrastructure that is unrelated to the business and would need no change in another project**; business code and business constants go in `internal/`.
- **Frontend and backend on one origin**: in development Vite (:5173) proxies `/api` and `/health` to the server; in production traefik routes by path (`/api`, `/health` → server, everything else → web). The login cookies work because of the shared origin; don't relax CORS or change the cookie policy on the server for the frontend's sake.
- **Language boundaries**: the backend and the operations scripts are Go only (database setup is `cmd/migrate`), with no heavy logic in Python / Shell; frontend code lives only in `web/` (TypeScript).

## Directories and Layers

The directory structure is in section 3 of `docs/architecture.md`. Dependency direction (chapter 3 of the style guide):

| Layer | May depend on | Must not depend on |
| --- | --- | --- |
| Transport / scheduler / blockchain | Application, Domain | Infrastructure |
| Application | Domain, pkg base utilities | Transport, concrete Infrastructure types |
| Domain | Standard library, pkg base utilities | Any other layer |
| Infrastructure | Domain, pkg/infra | Upper-layer code |
| Bootstrap | All of the above | Business rules |

## Common Commands

| Command | Purpose |
| --- | --- |
| `make dev` / `dev-worker` / `dev-listener` | Start each binary with hot reload (needs air) |
| `make dev-web` | Frontend dev server (Vite, :5173, `/api` and `/health` proxied to `DEV_API_PROXY_TARGET`, default `http://localhost:8080`) |
| `make run-server` / `run-worker` / `run-listener` | Plain go run |
| `make build-all` | Build all binaries → `backend/bin/` |
| `make install-web` / `build-web` / `test-web` | Frontend (`web/`, pnpm): install dependencies / type-check and build / stale generated types check + lint + typecheck + test + format check |
| `make gen-api` | Regenerate the frontend types (`web/src/types/openapi.gen.ts`) after changing `docs/api/openapi.yaml` |
| `make contract-check` | Compare `docs/api/contract.yaml` with the copies in the four other repositories in sibling directories (the other backend scaffolds, `dexter-vite` and `dexter-frontend`) <!-- scaffold-only --> |
| `make style-check` | Compare the two code style guide files shared with `dexter-go`, where the master copy lives (`make lint` runs it too) <!-- scaffold-only --> |
| `make sqlc` | Regenerate the sqlc code after changing `migrations/*.sql` or `queries/*.sql` |
| `make new-domain order` | Generate a business domain from its CREATE TABLE statement in `migrations/` (sqlc, repository, service, DTOs, handler, routes, tests, OpenAPI); with no table yet, it first writes a starter migration script |
| `make new-project NAME=shop DIR=../shop` | Create a new project from this scaffold: copy, rename, `git init` (optional `MODULE=`, `TITLE=`) <!-- scaffold-only --> |
| `make check-new-project` | Create a new project in a temporary directory and check it carries no trace of the scaffold (`make lint` runs it too) <!-- scaffold-only --> |
| `make init-sql` | Run `migrations/*.sql` (implemented in Go, `backend/cmd/migrate`, safe to rerun) |
| `make jwt-key` | Generate a token signing key (Ed25519) and print it with its public key, key ID and single-line form (`backend/cmd/jwtkey`) |
| `make test` / `fmt` / `lint` / `tidy` | Test / format (import groups per style guide 5.2) / lint (linters + `golangci-lint fmt --diff` + docs checks) / tidy dependencies (Go code in `backend/`); DB tests skip without `TEST_DATABASE_URL` |
| `make test-db` | Start a throwaway PostgreSQL container, run the tests that need a real database (repositories, transactions, the wiring's startup test), then remove it |
| `make docker-server` / `docker-worker` / `docker-listener` / `docker-web` / `docker-all` | Build the images (`backend/cmd/<bin>/Dockerfile`, `web/Dockerfile`) |
| `cd deploy/<unit> && docker compose up -d` | Deploy one run unit on a single host (`traefik`/`server`/`worker`/`listener`/`web`/`postgres`/`redis`, see `deploy/`) |

## Conventions

Each item keeps only the rule; the mechanism and the reasons are in the documents in parentheses.

- **Primary keys**: UUIDv7 (`UUID` columns), generated by the repository on Create with the standard library's `uuid.NewV7()` (style guide 7.1).
- **External contract**: the `/api/v1` prefix, snake_case fields, UUID string IDs, the cookie names and the refresh endpoint, the unified error body and `GET /health` are conventions shared by the backend and `web/`. To change any of them: change `docs/api/openapi.yaml` first, then change the backend and `web/` together in the same change (`docs/dev/02-改接口.md`).
- **Contract file**: `docs/api/contract.yaml` writes the parts of the external contract that must not change casually (the error body, tokens, the wallet login message, pagination and so on) in machine-readable form; the contract tests of the backend and of `web/` check against it. Changing it changes the external contract: think through the downstream first (`docs/api/README.md`).
- **Shared contract**: the copies of `docs/api/contract.yaml` in the scaffold repositories must be byte-identical. To change it, change one copy, copy it to the other repositories, run `make contract-check`, then get each repository's tests passing. <!-- scaffold-only -->
- **Shared code style chapters**: chapters 4 and 5 (`03-命名与代码风格.md`) and chapters 10–12 (`06-注释测试与性能.md`) of the style guide are byte-identical with `dexter-go`, where the master copy lives: change them there first, copy them over unchanged, and run `make style-check`. <!-- scaffold-only -->
- **Tokens and sessions**: opening sessions, signing and verifying tokens happen only in `application/session`. Keep `jwt.access_token_expire` short (default 30 minutes). When rotating keys, the old public key goes in `jwt.previous_public_keys`, not `jwt.trusted_public_keys`. Authentication answers only credential problems with 401; storage failures go to the ErrorHandler as 500 (`docs/features/认证/01-会话与令牌.md`).
- **Adding a sign-in method**: create a new application package that depends on `user.Repository` and on a narrow `SessionStarter` interface defined in that package; once it has proved "who this is", it calls `session.Service.Start`. Don't sign tokens yourself, and don't touch `SessionStore`. After a successful sign-in, call `user.Service.RecordLogin` through a narrow `LoginRecorder` interface defined in the package; don't call the repository's `UpdateLastLogin` directly. A new token purpose gets a new `session.Kind`; don't reuse `access` (style guide 6.3).
- **Wallet login**: the message to sign is generated by the server, and the frontend must hand it to the wallet unchanged. Its format is fixed by `docs/api/contract.yaml`; changing `SignInMessage.String` makes `TestContract_WalletLogin` fail (`docs/features/认证/02-钱包登录.md`).
- **Passkeys**: `passkey.rp_id` can't change after launch; changing it invalidates every registered passkey. Why a verification failed is only logged, never returned to the client (`docs/features/认证/03-Passkey.md`).
- **Rate limiting**: when adding an endpoint that issues tokens, attach `rateLimit(deps, "auth", deps.Config.RateLimit.Auth)` to its route. When deployed behind a reverse proxy, the proxy must be listed in `server.trusted_proxies` (`docs/features/限流/01-按IP限流.md`).
- **MCP**: `/mcp` accepts only API keys and tokens issued through OAuth authorization; don't add browser session tokens back. Tools always run as the authenticated user, and never read the user from their arguments. The OAuth token endpoint's error body uses the RFC 6749 format, the only exception to "HTTP responses go out only through `pkg/http/response`" (`docs/features/MCP/`, style guide 3.8, 3.9).
- **API keys**: only the hash of the secret is stored; `middleware.ApiKeyAuth` answers only credential problems with 401 and passes every other error to the ErrorHandler (`docs/features/APIKey/01-创建与校验.md`).
- **Validation failures and pagination**: a validation failure always answers `400` with reason `INVALID_REQUEST`, and its `message` uses the field names the client sent. Paginate with `dto/common.PageRequest` / `PageResponse`; return `[]` when there is no data; pointer response fields must have `omitempty` (style guide 6.1, 6.4).
- **Observability**: a new inbound adapter opens its own span (`otel.Tracer(...).Start`). Every value in SQL goes through a placeholder; spans carry no request headers, no raw user input and no credentials. When adding a response header the frontend needs to read, add it to `exposedHeaders` in `middleware/cors.go`. `server.pprof_addr` must never be exposed to the internet (`docs/features/可观测性/01-链路追踪与指标.md`, style guide 6.3).
- **Health check**: when adding a dependency, add a probe in `bootstrap.ProvideHealthHandler`; don't change the response structure of `GET /health`: the example page in `web/` and traefik's health check both read it (style guide 6.1).
- **CSRF**: when there is another frontend on a different origin, add its origin to `cors.allowed_origins`; `*` grants no cross-origin write access (style guide 6.3).
- **Gateway routes**: when adding a path prefix the browser must reach directly, change the server routes, the proxy in `web/vite.config.ts` and `deploy/traefik/dynamic.yaml` together. `/ws` is not routed externally by default (`docs/todo/01-WebSocket订阅未校验身份.md`).
- **Go version**: `backend/go.mod` and the Dockerfiles all use Go 1.27; after upgrading Go, run `make install-tools` again (golangci-lint must be built with a toolchain no older than the module's `go` directive), then run `cd backend && go fix ./...` once.
- **Frontend toolchain**: the pnpm version is pinned by `packageManager` in `web/package.json`, and `web/Dockerfile` is authoritative for the Node version; dependency upgrades and the limit on the TypeScript version are covered in `web/AGENTS.md`.
- **Configuration**: when adding configuration, update `backend/config/*.yaml`, `deploy/<unit>/config.yaml` and the docs too. Any field of the configuration structure can be set through an environment variable (the key path in upper case, `.` replaced by `_`, e.g. `DATABASE_PASSWORD`); production secrets go only through environment variables. The `siwe`, `passkey`, `mcp` and `rate_limit` sections are only in the server's YAML; replace `example.com` in the deployment templates with the frontend's real domain. The frontend's browser-visible configuration is read only in `web/src/env.ts`, kept in sync with `web/.env.example` (chapter 9 of the style guide).
- **Errors**: new reasons go in `pkg/core/errors/codes.go` (UPPER_SNAKE_CASE; once published, never renamed or reused; no numeric business codes) and are registered in the table at the top of `docs/api/openapi.yaml` (style guide 5.3, 6.2).
- **Logging**: use the structured logs of `pkg/core/logger`; never log passwords / tokens / private keys (chapter 8 of the style guide).
- **Migrations**: `migrations/NNN_description.sql`, each with its own `BEGIN/COMMIT` and `IF NOT EXISTS` / `OR REPLACE`, safe to rerun; for databases already deployed, write `migrations/upgrades/YYYYMMDD_*.sql` as well (style guide 1.5).
- **Replicas**: worker / listener run as a single replica; the server can run several, but WebSocket push must be reworked before it does (style guide 7.3).
- **When changing the architecture / commands / directories / APIs, update this file, `README.md` and `README.zh-CN.md` (both the English and the Chinese one), `docs/architecture.md` and `docs/dev/01-代码规范/` too; when a feature's behavior changes, update its document under `docs/features/`; when the frontend conventions change, update `web/AGENTS.md`. `CLAUDE.md` only imports this file and needs no change.**

## Docs

The docs live in `docs/`; their categories and how to write them are in `docs/README.md`. When you change code, update the docs in the same change, not later:

- Behavior changed: change the corresponding document under `docs/features/`. A new business domain: write a new one.
- APIs added, changed or removed: update `docs/api/` (change `openapi.yaml` first, see `docs/dev/02-改接口.md`).
- Changes visible downstream: add a line to this month's file in `docs/changelog/`.
- Before wrapping up, run `make docs-check` (`make lint` runs it too); until it passes, the work isn't done.

## Extending

- **Add a business domain**: first write the CREATE TABLE script in `migrations/`, then run `make new-domain <name> [plural]`. The shape the table must have, which columns are not generated and the order of the layers when writing it by hand are in chapter 13 of the style guide. **Don't delete or move the `// +scaffold:` markers**; the generator finds its insertion points by them. After generating, run `make gen-api` to update the frontend types.
- **Create a new project from the scaffold**: `make new-project NAME=shop DIR=../shop [MODULE=...] [TITLE=...]`; the new project carries no trace of the scaffold. Mark lines or paragraphs that belong only to the scaffold with `scaffold-only`, and write what a new project needs to say differently as `<!-- project-only: … -->`; the rules are in chapter 13 of the style guide. After changing the scaffold's docs, run `make check-new-project`. <!-- scaffold-only -->
- **Remove a business domain**: remove the layers in reverse order; `make sqlc` doesn't delete a stale `sqlc/db/<domain>.sql.go`, so delete it by hand; for deployed databases, write a drop-table script in `upgrades/`.
- **Add an MCP tool**: the steps and rules are in style guide 3.8. Afterwards, bump `serverVersion` and update the `/mcp` tool list in `docs/api/openapi.yaml`. Before adding the first tool that changes data, settle the authorization scope (same section).
- **Add a scheduled job**: copy `internal/scheduler/example_job.go` and register it in `bootstrap.ProvideScheduler`; when it needs business capabilities, add application service parameters to `ProvideScheduler`, and construct the repositories and services it needs in `InitializeWorkerApp` in `assemble.go`.
- **Connect a real chain**: bring go-ethereum into `subscribe()` in `internal/blockchain/listener.go`, and have the decoded events call application services directly.
- **Add a binary / split off a separate service**: the steps are in style guide 1.3; the conditions for splitting are in section 7 of `docs/architecture.md`.
