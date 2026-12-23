# dexter-full

[English](README.md) | 简体中文

一个**全栈**脚手架，起新项目用的模板。 <!-- scaffold-only -->
Go 模块化单体后端 + Vite / React 前端，同一个仓库、同域部署。

- **后端**（`backend/`）：单 module 产出多个独立部署的二进制——**server**（HTTP API + WebSocket）、**worker**（定时任务）、**listener**（链上监听）。
  bootstrap 手写组装（不用依赖注入框架）、application / domain / infrastructure / transport 分层、sqlc 数据访问、Google 风格响应、
  钱包登录（Sign-In with Ethereum）+ passkey、JWT 会话与吊销、限流、给 AI agent 的 MCP 端点、Redis Stream 通知 + WebSocket 推送。
- **前端**（[`web/`](web/README.md)）：Vite + React + TypeScript 的纯客户端 SPA，独立的 pnpm 项目。
  应用壳与路由、API 客户端（命名转换、401 续期、错误归一）、TanStack Query、Zustand、国际化、明暗主题、nginx 镜像。

<!-- scaffold-only:begin -->
这是 Go 单体后端加前端的全栈脚手架。
前端是 `dexter-vite` 的副本，两边已经按同一套接口约定对好。
只要后端时见下面的「[只要后端](#只要后端)」；只要前端时直接用 `dexter-vite`。

适合：中小型业务的完整产品。要的是「worker / listener 能独立部署、独立扩缩容」，
但又不想付微服务的税（gRPC、多 module、契约同步、分布式调试），也不想为前后端各维护一个仓库。
<!-- scaffold-only:end -->

> 需要真正的服务隔离（独立扩展 + 独立发布 + 故障域隔离）时，再把某个组件拆成独立服务
> （拆法见 [`docs/architecture.md`](docs/architecture.md) 第 7 节）。从单体里长出来再拆，别一开始就拆。

> [docs/](./docs/README.md) 下的项目文档和 `docs/api/openapi.yaml` 里的说明文字用中文；代码、注释和接口响应文案用英文。

## 核心理念

**独立部署 ≠ 微服务**：

```
            ┌──────────────── 一个 module: dexter-full ────────────────┐
            │                                                          │
  cmd/server ─┐   bootstrap.InitializeServerApp   ┐                    │
  cmd/worker ─┼─► bootstrap.InitializeWorkerApp   ├─► 共享业务代码      │
  cmd/listener┘   bootstrap.InitializeListenerApp ┘   （进程内直接调用）  │
            │                                                          │
            └──────────────────────────────────────────────────────────┘
                  ▼              ▼               ▼
            独立二进制       独立 Dockerfile    独立部署/扩缩容
```

三个二进制共享同一套代码（直接 import），各自有独立的运行生命周期和部署单元。
跨进程只走异步消息：worker / listener 用 `NotifyPublisher` 写 Redis Stream，
server 的 `NotifyConsumer` 消费后经 WebSocket 推给用户。

**前后端同源**：浏览器只跟一个 origin 打交道，登录 Cookie 是第一方 Cookie，也不需要 CORS。

```
开发   浏览器 ──► Vite :5173 ──┬─ /api、/health（代理）──► server :8080
                              └─ 其余 ─────────────────► web/src（热更新）

生产   浏览器 ──► traefik :443 ─┬─ /api、/health、/mcp、/oauth/、/.well-known/ ──► server
                               └─ 其余 ─────────────────► web（nginx 托管 SPA）
```

## 目录结构

```
backend/                   Go 后端（单 module：dexter-full，没有 go.work）
  cmd/                     各二进制入口（薄 main → bootstrap.Initialize<Bin>App → Run）
    server/  worker/  listener/  migrate/  jwtkey/  newdomain/
  internal/
    bootstrap/             手写组装（assemble.go；auth.go / oauth.go / tokens.go 放读配置的 Provide* 函数）+ 各二进制生命周期
    config/                项目配置（内嵌 pkg BaseConfig）
    constants/             context key / header / cookie 名
    application/           应用服务：auth（钱包登录、passkey、会话与 JWT）/ user（缓存读）
    domain/                实体、Repository 接口、领域错误、缓存 key
    infrastructure/
      persistence/postgres/  Repository 实现
      persistence/redisstore/ Redis 存储：会话、登录挑战、限流计数
      persistence/sqlc/      queries/*.sql + 生成的 db/
      messaging/             Redis Stream 通知发布 / 消费
      external/              第三方服务客户端
    transport/
      http/                dto / handler / middleware / router
      mcp/                 给 AI agent 的 MCP 端点与工具
      websocket/           WebSocket hub 与 handler
    scheduler/             worker 定时任务壳 + 示例任务
    blockchain/            listener 链上监听骨架（订阅逻辑留 TODO）
  pkg/                     可复用基础设施（无业务逻辑）
    core/{config,errors,logger,telemetry,validator}
    http/{response,httputil}
    infra/{database,cache,stream}
    auth/{jwt,wallet}
    util/crypto
  config/                  三个二进制各自的 yaml 模板
  sqlc.yaml                sqlc 生成配置（读 ../migrations/*.sql）
  go.mod / go.sum          Go 依赖
web/                       前端（Vite + React + TypeScript，独立的 pnpm 项目，见 web/README.md）
  src/                     app / components / core / features / hooks / lib / services / store / types
  Dockerfile  nginx.conf   前端镜像（构建上下文是 web/）
deploy/                    生产部署：traefik / server / worker / listener / web / postgres / redis，各自独立 compose
migrations/                手写 SQL schema（sqlc 的 schema 输入）+ seed/ + upgrades/
docs/                      文档，入口是 README.md：dev/01-代码规范/（Go 代码规范）、api/openapi.yaml（接口的唯一事实来源）
```

## 快速开始

需要 Go 1.27、Node（版本以 `web/Dockerfile` 为准）+ pnpm、Docker。

```bash
# 1. 起本地依赖（PostgreSQL + Redis）
docker compose up -d

# 2. 安装依赖 & 开发工具
(cd backend && go mod download)
make install-tools          # air + sqlc + golangci-lint
make install-web            # 前端依赖（pnpm）

# 3. 初始化数据库（可重复执行）
make init-sql

# 4. 开发（热重载，分别在不同终端）
make dev            # server  :8080
make dev-web        # 前端    :5173（/api、/health 代理到 server）
make dev-worker     # worker
make dev-listener   # listener

# 5. 验证：打开 http://localhost:5173/example ，「后端健康检查」应显示正常
curl localhost:8080/health          # 直连 server
curl localhost:5173/health          # 经 Vite 代理，结果相同
```

本机 5432 / 6379 被占用时，用同名环境变量同时改 compose 和应用的端口：

```bash
DATABASE_PORT=55432 REDIS_PORT=56379 docker compose up -d
DATABASE_PORT=55432 REDIS_PORT=56379 make init-sql
DATABASE_PORT=55432 REDIS_PORT=56379 make dev
```

server 不在 8080 时：`DEV_API_PROXY_TARGET=http://localhost:18080 make dev-web`。
`.claude/launch.json` 给 Claude 桌面版的预览面板用，提供 `server` 和 `web` 两个启动项。
每项前提的检查命令、测试怎么跑、怎么收尾，见 [`docs/dev/03-本地开发.md`](docs/dev/03-本地开发.md)。

## 接口约定

前后端共用一套约定，写在 [`docs/api/openapi.yaml`](docs/api/openapi.yaml) 里，它是接口的唯一事实来源（查看方式与接口一览见 [`docs/api/README.md`](docs/api/README.md)）。
后端的实现在 `internal/transport/http` 与 `pkg/http/response`，前端的实现在 `web/src/lib/api`：

- 接口前缀 `/api/v1`，JSON 字段 snake_case（前端的 `request` 自动与 camelCase 互转），实体 ID 是 UUID 字符串。
- 登录后 access / refresh token 以 HttpOnly Cookie（`access_token` / `refresh_token`）下发，也接受 `Authorization: Bearer <token>`；
  前端遇到 401 自动调一次 `POST /api/v1/auth/refresh` 再重放原请求。
- 每次登录是一个会话：登出、`logout-all`、refresh token 被用了两次都会结束会话，它的令牌立即失效。refresh token 只能用一次，每次续期换新的；
  access token 有效期短（默认 30 分钟），因为只拿公钥验签的服务看不到吊销。
- 登录方式：钱包（Sign-In with Ethereum，前端原样签名 nonce 接口返回的 `message`，每条消息只能用一次）和 passkey（WebAuthn，已有账号的附加登录方式）。
- 限流按客户端 IP 计数，超出时返回 `429`（reason `RATE_LIMIT_EXCEEDED`）和 `Retry-After` 头；取 nonce、登录、续期的额度比其它接口更严。
  跨源的前端也读得到 `Retry-After` 和 `X-Request-ID`（列在 `Access-Control-Expose-Headers` 里）。
- 错误按 Google 的 API 错误模型：`{"error": {"code": <HTTP 状态码>, "message": "...", "status": "NOT_FOUND", "details": [{"@type": "…ErrorInfo", "reason": "USER_NOT_FOUND", "domain": "dexter"}]}}`。
  前端按 `reason` 做分支和翻译；reason 集中在 `pkg/core/errors/codes.go`。
- `GET /health` 返回 `{"status": "ok" | "degraded", "checks": {"db": bool, "redis": bool}}`，任一依赖不可用时为 503。
- 令牌是 EdDSA（Ed25519）签名的 JWT，带 `iss`、`sub`（用户 ID）、`exp`、`iat`、`token_type`、`sid`（会话），refresh token 另带 `jti`。只有 server 持有私钥；
  其它服务用 `GET /.well-known/jwks.json` 里的公钥在本地验签，不共享密钥。
- CSRF 由后端按请求来源拦截（`Sec-Fetch-Site` / `Origin`），前端不带 token；同域部署不需要任何配置。
- 响应里的可选字段没有值时不出现，不会是 `null`；列表没有元素时是 `[]`。
- 请求没通过校验返回 `400`（reason `INVALID_REQUEST`），`message` 里写明字段和原因；分页列表用 `page` / `page_size`，响应是 `{list, total, page, page_size}`。
- 每个响应带 `X-Request-ID` 头（请求里带了就沿用，否则由 server 生成），和服务端日志里的 `request_id` 一致。
- 链路追踪（OpenTelemetry）：请求带了合法的 `traceparent` 头（W3C Trace Context）就加入那条 trace，否则新开一条，日志带 `trace_id` / `span_id`；打开 `telemetry.enabled` 后 span 和指标经 OTLP 发给 collector（见下面的「可观测性」）。

对外契约里不能随便改的部分（错误体、令牌、钱包登录消息、分页等）另写在 [`docs/api/contract.yaml`](docs/api/contract.yaml)，契约测试按它检查后端和前端。
后端脚手架之间（`dexter-full`、`dexter-go`、`dexter-python`）的这份文件逐字节相同，`make contract-check` 比较同级目录下的副本。 <!-- scaffold-only -->

规范和两边代码的一致性由测试保证：`make test` 检查后端的路由、DTO 与规范一致，`make test-web` 检查前端的生成类型没有过期、手写类型与规范一致。
改接口时先改 `openapi.yaml`，再改后端，然后 `make gen-api` 重新生成前端类型，三者在同一次改动里完成。

## 核心 API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/health` | 存活 + DB / Redis 探测（失败返回 503） |
| POST | `/api/v1/auth/wallet/nonce` | 获取钱包登录要签名的消息（Sign-In with Ethereum） |
| POST | `/api/v1/auth/wallet/login` | 钱包登录（首次自动注册） |
| POST | `/api/v1/auth/passkey/options`、`/api/v1/auth/passkey/login` | passkey 登录（两步） |
| POST | `/api/v1/auth/refresh` | 用 refresh cookie 换新 token（refresh token 只能用一次） |
| POST | `/api/v1/auth/logout` | 结束当前会话并清除认证 cookie |
| POST | `/api/v1/auth/logout-all` | 结束当前用户的全部会话（需登录） |
| POST / GET / DELETE | `/api/v1/passkeys`、`/api/v1/passkeys/registration/options`、`/api/v1/passkeys/:id` | 注册、列出、删除自己的 passkey（需登录） |
| POST / GET / PUT / DELETE | `/api/v1/api-keys`、`/api/v1/api-keys/:id/revoke`、`/api/v1/api-keys/:id` | 创建、列出、吊销、删除自己的 API Key（需登录；secret 只在创建时返回一次） |
| GET | `/api/v1/users/me`、`/api/v1/users/:id` | 当前用户 / 指定用户（需登录） |
| POST | `/mcp` | 给 AI agent 的 MCP 端点（`mcp.enabled` 打开时才有；凭证是 API Key，或用户通过 OAuth 授权的令牌） |
| GET / POST | `/oauth/authorize`、`/oauth/token`、`/.well-known/oauth-authorization-server`、`/.well-known/oauth-protected-resource[/mcp]` | `/mcp` 的 OAuth 2.1 授权服务器：发现文档、同意页、令牌端点 |
| WS | `/ws?user_id=<id>` | 订阅 `user:<id>` 频道的通知；`GET /ws/stats` 看连接数 |

> 注意：`/ws` 还没有身份校验（只读 query 里的 `user_id`），上线前必须补齐。
> 因此 `deploy/traefik/dynamic.yaml` 默认不把 `/ws` 路由到公网，补齐身份校验后再按文件里的注释放开。

### 让 AI agent 接入（MCP + OAuth）

`POST /mcp` 只接受用户通过 OAuth 授权给某个客户端的令牌；浏览器登录用的会话令牌在那里不被接受。server 自己就是授权服务器：

1. agent 不带令牌访问 `/mcp`，得到 `401` 和 `WWW-Authenticate` 头，顺着 `/.well-known/oauth-protected-resource/mcp` 和
   `/.well-known/oauth-authorization-server` 发现授权端点。
2. agent 把用户的浏览器带到 `/oauth/authorize`（授权码 + PKCE `S256`）。没登录的先被带到 `mcp.oauth.login_url`（附 `return_to`），登录后回来看到同意页。
3. 用户同意后浏览器带着授权码回到 agent 的 `redirect_uri`，agent 在 `/oauth/token` 换成令牌。令牌只对 `/mcp` 有效；
   这次授权是用户的一个会话，`logout-all` 会连它一起结束。

没有动态注册：客户端要么写在 `mcp.oauth.clients` 里，要么用 Client ID Metadata Document 表明身份（`client_id` 是它公布的一个 HTTPS 地址，
`mcp.oauth.client_metadata_documents` 控制是否接受；server 需要能访问外网去取这个文档）。
自己的脚本不必走这套流程：登录后在 `/api/v1/api-keys` 创建一把 key，请求 `/mcp` 时带 `X-Api-Key` 和 `X-Api-Secret` 即可。
`mcp.oauth.enabled` 关掉时没有授权服务器，`/mcp` 只认 API Key。

## 前端页面

| 路由 | 内容 |
| --- | --- |
| `/` | 首页：技术栈介绍与示例页入口 |
| `/example` | 示例页：后端健康检查（`GET /health`）、Zustand 持久化计数器、剪贴板 + toast |

前端的结构、模块边界和业务域拆分规则见 [`web/AGENTS.md`](web/AGENTS.md) 与 [`web/src/features/README.md`](web/src/features/README.md)。

## 配置

三个二进制共用 `internal/config.Config`，各自加载 `config/config*.yaml`，只读取自己需要的段。
配置里的任意项都可以用环境变量设置，yaml 里写没写这个 key 都一样（所以密码可以完全不进配置文件）；变量名为 key 路径大写、`.` 换成 `_`：

```bash
JWT_PRIVATE_KEY=... DATABASE_PASSWORD=... REDIS_PASSWORD=... ./backend/bin/server -config backend/config/config.yaml
```

令牌用 Ed25519 私钥签名（EdDSA）。开发时不用准备：server 第一次启动会在 `backend/config/jwt.dev.pem`（已 git-ignore）生成一把并一直复用。
生产环境（`server.mode: release`）没有合法密钥就拒绝启动：`make jwt-key` 生成一把，把打印出的单行形式放进 `JWT_PRIVATE_KEY`，
或把 PEM 文件挂进容器并设置 `jwt.private_key_file`。

轮换签名密钥：

1. `make jwt-key` 生成新密钥，换掉 `jwt.private_key`（或 `jwt.private_key_file` 指向的文件）。
2. 同时把**旧公钥**放进 `jwt.previous_public_keys`（PEM 或单行形式；生成旧密钥时打印过，也可以用 `openssl pkey -in old.pem -pubout` 从旧私钥导出）。
   旧密钥签的令牌照常可用，仍然受会话约束（登出、`logout-all` 立即生效），续期时换成新密钥签的；新旧公钥都出现在 `/.well-known/jwks.json` 里。
3. 过了 `jwt.refresh_token_expire`（默认 7 天，旧密钥签的令牌此时已全部过期），把旧公钥从 `previous_public_keys` 里删掉。

不放旧公钥就换密钥，已签发的令牌会立即全部失效（所有人重新登录）。`jwt.trusted_public_keys` 是另一回事：放**其它签发方**的公钥，
它们的令牌只凭签名通行、在这里没有会话，所以不要把自己的旧公钥放进去，那样旧 access token 在过期前无法吊销。

登录相关的配置只在 server 的 YAML 里（`config/config.yaml`、`deploy/server/config.yaml`）：

| 配置段 | 作用 | 要注意的 |
| --- | --- | --- |
| `jwt.access_token_expire` | access token 有效期，默认 `30m` | 只拿公钥验签的服务看不到登出，不要调长 |
| `siwe` | 钱包登录消息里的站点（`domain` / `uri`）、说明、链 ID、nonce 有效期 | `domain` / `uri` 要和前端页面一致，否则钱包会警告用户 |
| `passkey` | WebAuthn 的 `rp_id`、`rp_name`、允许的页面 `origins`、challenge 有效期 | `rp_id` 是前端的域名，上线后改动会让已注册的 passkey 全部失效 |
| `rate_limit` | 按客户端 IP 的限流：`auth`（取 nonce、登录、续期）和 `api`（`/api/v1` 全部接口和 `/mcp`）两条规则；`timeout`（默认 `200ms`）是单次计数查询的上限，超时就放行 | 在反向代理后面必须配 `server.trusted_proxies`，否则所有客户端共用代理的地址和同一个额度 |
| `mcp.enabled` | 是否注册 `POST /mcp` | 部署模板默认关闭；打开时 `mcp.oauth.enabled` 也必须打开 |
| `mcp.oauth` | `/mcp` 的 OAuth 授权：`issuer`（API 对外的地址，只有协议和主机）、`login_url`（前端登录页）、`client_metadata_documents`、`clients`（预先登记的客户端） | `issuer` 在 release 模式必须是 https；同域部署时就是站点的地址，网关要把 `/mcp`、`/oauth/`、`/.well-known/` 转给 server |

`siwe`、`passkey` 配置不合法时 server 拒绝启动。会话、登录挑战和限流计数都在 Redis 里，多个 server 副本共享。

主键是应用层生成的 UUIDv7（标准库 `uuid`），实例之间不需要分配机器号。

### 可观测性（OpenTelemetry）

三个二进制的 YAML 里都有 `telemetry` 段（环境变量 `TELEMETRY_ENABLED`、`TELEMETRY_ENDPOINT`、`TELEMETRY_SERVICE_NAME`、`TELEMETRY_SAMPLE_RATIO`）：

```yaml
telemetry:
  enabled: false                      # 是否把 span 和指标经 OTLP/HTTP 发给 collector；trace ID 的传递和日志不受它影响
  endpoint: "http://localhost:4318"   # collector 的 OTLP/HTTP 基地址
  service_name: ""                    # 留空取二进制的名字（server / worker / listener）
  sample_ratio: 1.0                   # 新 trace 的采样比例；调用方做过采样决定的沿用对方的
```

- 关着（默认）时也有 trace ID：每个请求的日志带 `trace_id` / `span_id`，`traceparent` 照常接收和往下游传，只是不记录、不导出 span。
- 打开后：每个 HTTP 请求一个 server span（`/health` 除外），worker 的每次 Job 运行、server 消费的每条 Stream 消息各一个 span，它们发出的 PostgreSQL 语句和 Redis 命令是下面的子 span；
  指标有 HTTP 请求耗时（`http.server.request.duration`）、pgx 连接池、Redis 连接池和 Go runtime，每 60 秒导出一次。
- `enabled: true` 而 `endpoint` 为空或格式不对时拒绝启动。collector 连不上不影响服务：导出在后台重试，失败只记一条 `Telemetry error` 的 WARN；退出时最多等 5 秒把缓冲的数据发完。
- 不导出敏感内容：没有请求头、查询串、请求体，SQL 只有语句文本没有参数值，Redis 只有命令名，panic 只有类型和堆栈。
- 本地看效果：起一个带 OTLP/HTTP 入口（4318 端口）的 collector 或 Jaeger，把 `telemetry.enabled` 设成 `true` 再启动 server。
- 网关在公网入口处应当去掉或改写客户端带来的 `traceparent`：带「已采样」标记的请求会绕过 `sample_ratio` 被完整记录。

排查 goroutine 泄漏或性能问题时，给 server 设置 `server.pprof_addr`（如 `127.0.0.1:6060`）开启独立的 pprof 监听，包含 `/debug/pprof/goroutineleak`；默认关闭，不要对公网暴露。

`cors.allowed_origins` 同时是 CSRF 防护的可信来源：浏览器发起的跨源写请求只有来源在列表中才放行，否则返回 403。
默认的同域部署下前端请求是同源的，不依赖这个列表；另有跨源的前端时才需要把它的 origin 加进去。

前端的配置见 `web/.env.example`：`VITE_API_BASE_URL`（留空 = 同源）和只给开发服务器用的 `DEV_API_PROXY_TARGET`。

## 开发命令

```bash
make fmt && make lint && make test   # Go：格式化 / golangci-lint / 单元测试
make test-web                        # 前端：生成类型是否过期 + ESLint + tsc + Vitest + Prettier 检查
make gen-api                         # 改了 docs/api/openapi.yaml 后重新生成前端类型
make build-all                       # 全部 Go 二进制 → backend/bin/
make build-web                       # 前端类型检查 + 构建 → web/dist
make test-db                         # 起一个一次性的 PostgreSQL 容器，跑需要真实数据库的测试（repository、事务、组装的启动测试）
make sqlc                            # 改了 migrations/*.sql 或 backend/internal/infrastructure/persistence/sqlc/queries/*.sql 后
make new-domain order                # 按 migrations/ 里的建表语句生成一个业务域：sqlc、repository、service、DTO、handler、路由、测试和 OpenAPI
make new-project NAME=shop DIR=../shop   # 从这个脚手架创建一个新项目（可选 MODULE=、TITLE=）（scaffold-only）
make check-new-project               # 检查建出来的新项目里没有脚手架的痕迹（scaffold-only）
make jwt-key                         # 生成一把令牌签名密钥（Ed25519），打印公钥、密钥 ID 和单行形式
```

`make help` 列出全部命令。

## 镜像

```bash
make docker-all                # 全部镜像，默认标签 localhost/dexter-full/<unit>:local
make docker-server             # 单个 Go 镜像；同理 docker-worker / docker-listener
make docker-web                # 前端镜像（nginx 托管 web/dist）
```

- Go 镜像用 `backend/cmd/<bin>/Dockerfile`，构建上下文是 `backend/`，只拷贝 `cmd/`、`internal/`、`pkg/`（`backend/.dockerignore` 把本地配置和测试挡在外面）；
  配置不进镜像，运行时挂载各单元的 `config.yaml`。
- 前端镜像用 `web/Dockerfile`，构建上下文是 `web/`：Node 阶段 `pnpm build`，nginx 阶段托管 `dist/`（`/assets/` 长缓存，其余路径回落 `index.html` 且不缓存）。

## 部署

生产部署配置在 `deploy/`：按运行单元拆成独立 compose 项目，共用 Docker 网络 `dexter-full-network`。

| 目录 | 运行单元 | 说明 |
| --- | --- | --- |
| `deploy/traefik/` | 反向代理 | 80/443 入口、Let's Encrypt 证书；负责创建 `dexter-full-network`；按路径把请求分给 server 和 web |
| `deploy/server/` | server | 从镜像仓库拉取镜像，挂载 `deploy/server/config.yaml` |
| `deploy/worker/` | worker | 同上，挂载 `deploy/worker/config.yaml`；单实例运行 |
| `deploy/listener/` | listener | 同上，挂载 `deploy/listener/config.yaml`；单实例运行 |
| `deploy/web/` | 前端 | nginx 托管 `web/` 的构建产物，无状态、无配置文件 |
| `deploy/postgres/` | 自建 PostgreSQL | 数据放命名卷，端口只绑定回环地址 |
| `deploy/redis/` | 自建 Redis | ACL 用户 + RDB/AOF，端口只绑定回环地址 |

- **同域**：前端和 API 用同一个域名，`deploy/traefik/dynamic.yaml` 把 `/api`、`/health` 以及 `/mcp`、`/oauth/`、`/.well-known/`（MCP 和它的 OAuth 端点）转给 server，其余路径转给 web。
  这个域名要和 `deploy/server/config.yaml` 的 `cookie.domain`、`cors.allowed_origins`、`siwe.domain` / `siwe.uri`、`passkey.rp_id` / `passkey.origins`、`mcp.oauth.issuer` / `mcp.oauth.login_url` 保持一致。
- `server` / `worker` / `listener` 通过服务名 `postgres`、`redis` 访问自建基础设施。
- `.github/workflows/deploy.yml`：推送到 `testnet` 分支（或手动触发）时，按变更构建 ARM64 镜像推送 ECR（`backend/internal/`、`backend/pkg/`、`backend/go.mod` 变了构建全部 Go 单元，
  `backend/cmd/<bin>/` 变了构建对应单元，`web/` 变了构建前端），rsync `deploy/` 到服务器的 `/srv/dexter-full`，再按变更单元 `docker compose up -d`；
  只改了 `deploy/<unit>/config.yaml` 的单元只重启。`postgres/`、`redis/` 由人工启停，首次部署步骤见各目录 README。
- 仓库需要配置：变量 `ECR_REGISTRY`（可选 `AWS_REGION`），密钥 `AWS_KEY`、`AWS_SECRET`、`SSH_PRIVATE_KEY`、`SSH_HOST`；ECR 里预先建好
  `dexter-full/server`、`dexter-full/worker`、`dexter-full/listener`、`dexter-full/web` 四个仓库。
- 各单元 `config.yaml` 里的 `change-me` 与 `example.com`、`deploy/traefik/dynamic.yaml` 里的 `example.com` 都是占位，部署前必须替换
  （私有仓库直接作为生产配置源）。
- `deploy/server/config.yaml` 的 `jwt.private_key` 是令牌签名密钥，占位值会让 server 拒绝启动：用 `make jwt-key` 生成后填入，
  或改用环境变量 `JWT_PRIVATE_KEY` / 挂载文件加 `jwt.private_key_file`。

首次部署顺序：`traefik` → `postgres` / `redis`（手写 `.env`）→ 初始化 schema（见 `deploy/postgres/README.md`）→ `server` / `worker` / `listener` → `web`。

本地开发仍用根目录 `docker-compose.yaml` 起 PostgreSQL + Redis（只服务开发，不参与部署）。

<!-- scaffold-only:begin -->
## 基于它开一个新项目

`make new-project NAME=shop DIR=../shop [MODULE=github.com/you/shop] [TITLE="Shop"]`：拷贝、改名、`git init`，新项目里不留脚手架的任何痕迹。
之后替换 `deploy/` 里的 `example.com` 和 `change-me`。规则和标记的写法见 [`docs/dev/01-代码规范/`](docs/dev/01-代码规范/07-工具链.md) 第 13 章。
<!-- scaffold-only:end -->

## 只要后端

不需要前端（纯 API、配别的前端或 App）时，去掉前端部分，后端的代码和命令不受影响：

1. 删除 `web/`、`deploy/web/`，以及 `.claude/launch.json` 里的 `web` 启动项。
2. `Makefile`：删掉 `dev-web`、`install-web`、`build-web`、`test-web`、`docker-web` 及其帮助文案，`docker-all` 和 `clean` 里去掉 web。
3. `.gitignore`：删掉前端那一段。
4. `deploy/traefik/dynamic.yaml`：删掉 `web` 路由和 `web` 服务，`api` 路由的规则只留域名（如 `` Host(`api.example.com`) ``）。
   前端在别的域名时，把它的 origin 写进 `deploy/server/config.yaml` 的 `cors.allowed_origins`，`cookie.domain` 用两边共同的父域。
5. `.github/workflows/deploy.yml`：`ALL_SERVICES` 去掉 `web`，删掉 `web/` 变更检测和 `build-web` 任务，`deploy` 的 `needs` / `if` 里去掉 `build-web`。
6. 删掉 `Makefile` 的 `gen-api`；`docs/api/openapi.yaml` 和后端同步测试（`router/openapi_test.go`）保留不动，它们不依赖前端。
7. 文档：`README.md`、`AGENTS.md`、`docs/architecture.md`、`docs/dev/02-改接口.md` 和 `docs/dev/01-代码规范/` 1.6、6.4 里与前端有关的内容。

## 扩展指引

- **加业务域**：先在 `migrations/` 写好建表脚本，`make new-domain order` 按表的列生成后端各层（能编译、能过测试；还没有表时它先写一份带占位列的起始脚本），再 `make gen-api`；手写时的顺序：先在 `docs/api/openapi.yaml` 写接口 → domain（实体 + Repository 接口）→ sqlc 查询 → postgres 实现 → application → dto / handler / routes，
  在 `internal/bootstrap/assemble.go` 里直接调它的构造函数，给新 repository 补真库测试（`make test-db`）；`make gen-api` 后前端加类型、`web/src/services/<资源>.ts`、`web/src/hooks/queries/`，
  复制 `web/src/features/example/` 做页面。
- **加 MCP 工具**：在 `internal/transport/mcp/tools.go` 用 `sdk.AddTool` 注册，调用的 application service 加进 `mcp.Services` 并在 `bootstrap.ProvideMCPEndpoint` 传入；
  工具只为通过认证的用户执行，不从参数里读用户（规则见 `docs/dev/01-代码规范/` 3.8）。
- **加定时任务**：复制 `internal/scheduler/example_job.go`，在 `bootstrap.ProvideScheduler` 注册；
  需要业务能力时在 `bootstrap/assemble.go` 的 `InitializeWorkerApp` 里构造它需要的 repository 和 service。
- **接真实链**：在 `internal/blockchain/listener.go` 的 `subscribe()` 引入 `go-ethereum` 订阅合约日志，事件直接调 application service。
- **要拆独立服务**：把某个 `cmd/` + 其 `internal` 子树拆成独立 module + gRPC（仅当有真实隔离/扩展/团队驱动）。

全部文档的入口是 [`docs/README.md`](docs/README.md)，系统架构见 [`docs/architecture.md`](docs/architecture.md)。
Go 代码规范见 [`docs/dev/01-代码规范/`](docs/dev/01-代码规范/README.md)（所有改动都必须遵守），前端规范见 [`web/AGENTS.md`](web/AGENTS.md)；
更细的分层与约定见 [`AGENTS.md`](AGENTS.md)、[`backend/internal/application/README.md`](backend/internal/application/README.md)、[`migrations/README.md`](migrations/README.md)。
