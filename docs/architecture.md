# 系统架构

> 一句话：dexter-full 是全栈的 Go 单体：一个 Go module 编出 server、worker、listener 三个独立部署的二进制，进程内共享同一套业务代码；前端是 `web/` 下独立的 SPA，与 server 同域部署。

系统怎么搭的唯一一份说明。每个业务域的细节在 [features/](features/)，写代码要守的规则在 [dev/01-代码规范/](dev/01-代码规范/README.md)，这里只留总览。

## 1. 总览

```mermaid
flowchart LR
    browser[浏览器] --> traefik[traefik 网关]
    agent[AI agent] --> traefik
    traefik -- "/api、/health、/mcp、/oauth/、/.well-known/" --> server
    traefik -- 其余路径 --> web["web（nginx 托管 SPA）"]
    server --> pg[(PostgreSQL)]
    server --> redis[(Redis)]
    worker --> pg
    worker --> redis
    listener --> pg
    listener --> redis
    redis -. "Stream：通知" .-> server
```

- 浏览器只跟一个 origin 打交道：traefik 按路径把请求分给 server 和 web（规则在 `deploy/traefik/dynamic.yaml`）。开发时由 Vite（:5173）把 `/api`、`/health` 代理到 server（:8080）。
- `/.well-known/` 整个前缀都转给 server，所以 `/.well-known/jwks.json`（只有公钥）对外可见。`mcp.enabled` 关着时 server 对 `/mcp`、`/oauth/` 答 404。
- server 的 `/ws`（WebSocket）默认不对外路由，原因见 [todo/01](todo/01-WebSocket订阅未校验身份.md)。
- 三个二进制之间没有 HTTP 或 gRPC 调用。它们共享同一个 PostgreSQL 和 Redis，跨进程的通知走 Redis Stream（第 6 节）。

## 2. 运行单元

| 单元 | 职责 | 入口 | 怎么部署 |
| --- | --- | --- | --- |
| server | HTTP API（`/api/v1`）、MCP 端点和它的 OAuth 授权服务器、WebSocket 推送 | `backend/cmd/server` | `deploy/server/`；可以多副本，多副本前要先改造 WebSocket 推送（代码规范 7.3） |
| worker | 定时任务。现在只有一个示例 Job | `backend/cmd/worker` | `deploy/worker/`；单副本 |
| listener | 链上监听。现在是占位：只按间隔打心跳日志，还没有订阅链 | `backend/cmd/listener` | `deploy/listener/`；单副本 |
| web | 前端 SPA，只通过 HTTP 调 server 的 `/api/v1/*` 和 `/health` | `web/` | `deploy/web/`（nginx 镜像）；无状态 |
| traefik | 网关，按路径分流 | 无 | `deploy/traefik/` |
| postgres、redis | 存储 | 无 | `deploy/postgres/`、`deploy/redis/` |

`backend/cmd/` 下另有三个不部署的命令行工具：`migrate`（按序执行 `migrations/*.sql`，`make init-sql`）、`jwtkey`（生成令牌签名密钥，`make jwt-key`）、`newdomain`（按建表语句生成一个业务域，`make new-domain`）。

二进制之间怎么协作、怎么新增一个二进制，规则在代码规范 1.3（[01-项目结构与包拆分](dev/01-代码规范/01-项目结构与包拆分.md)）。

## 3. 目录与模块边界

仓库：

```text
.
├── Makefile                # 统一入口：开发、构建、代码生成、镜像命令
├── docker-compose.yaml     # 本地开发依赖：PostgreSQL + Redis
├── backend/                # Go 后端（单 module，没有 go.work）
│   ├── go.mod / go.sum     # Go 依赖（module dexter-full）
│   ├── sqlc.yaml           # sqlc 配置：schema 读 ../migrations/*.sql，查询读 internal/.../sqlc/queries
│   ├── .golangci.yml       # Go linter / formatter 配置
│   ├── .dockerignore       # Go 镜像构建忽略规则（构建上下文是 backend/）
│   ├── .air/<bin>.toml     # 各二进制热重载配置
│   ├── cmd/
│   │   ├── server/         # main.go + Dockerfile：HTTP API + WebSocket
│   │   ├── worker/         # main.go + Dockerfile：定时任务
│   │   ├── listener/       # main.go + Dockerfile：链上监听
│   │   ├── migrate/        # main.go：按序执行 ../migrations/*.sql（make init-sql）
│   │   ├── jwtkey/         # 生成令牌签名密钥（make jwt-key）
│   │   └── newdomain/      # 按建表语句生成一个业务域（make new-domain）
│   ├── config/             # 本地开发配置：config.yaml / config.worker.yaml / config.listener.yaml
│   ├── internal/           # 业务代码，三个二进制共享
│   └── pkg/                # 与业务无关的基础设施
├── web/                    # 前端：Vite + React + TypeScript，独立 pnpm 项目
├── migrations/             # NNN_description.sql + seed/ + upgrades/
├── scripts/                # new_project.py（make new-project）、test-db.sh（make test-db）
├── deploy/<unit>/          # 单机部署，每个运行单元一个目录：traefik / server / worker / listener / web / postgres / redis
├── .claude/launch.json     # Claude 桌面版预览面板的启动配置（server、web）
├── .github/workflows/      # CI/CD
└── docs/                   # 项目文档（中文），入口是 docs/README.md
```

`backend/internal/`：

```text
internal/
├── bootstrap/              # assemble.go（每个二进制一个手写的 Initialize<Bin>App）、
│                           # auth.go / oauth.go / tokens.go（读配置的 Provide* 函数）、dependencies.go、
│                           # server.go / worker.go / listener.go（各二进制生命周期）、lifecycle.go
├── config/                 # 项目配置（内嵌 pkg BaseConfig），三个二进制共用
├── constants/              # context key、header、cookie 名等常量
├── application/            # 业务入口收口层（每领域一个包）
├── domain/                 # 实体、Repository 接口、领域错误、缓存 key
├── infrastructure/
│   ├── persistence/
│   │   ├── postgres/       # Repository 实现
│   │   ├── redisstore/     # Redis 存储：会话、登录挑战、限流计数
│   │   └── sqlc/           # queries/*.sql + 生成的 db/
│   ├── messaging/          # Redis Stream 名称常量、通知发布 / 消费
│   └── external/           # 第三方服务客户端，一个上游一个子包
├── transport/
│   ├── http/               # dto/、handler/、middleware/、router/
│   ├── mcp/                # 给 AI agent 的 MCP 端点与工具（仅 server）
│   └── websocket/          # WebSocket hub 与 handler（仅 server）
├── scheduler/              # worker 的任务壳与 Job（入站适配器）
├── blockchain/             # listener 的链上监听（入站适配器）
└── testkit/                # 测试共用的内存实现（领域端口的 fake），只被测试引用
```

边界上的规则各有出处，这里不重复：

| 边界 | 规则在哪 |
| --- | --- |
| `pkg/` 与 `internal/`：什么代码能进 `pkg/`、`pkg/` 的子包怎么分 | 代码规范第 2 章（[01-项目结构与包拆分](dev/01-代码规范/01-项目结构与包拆分.md)） |
| 前端与后端：同源、接口约定、新增路径前缀要改哪三处 | 代码规范 1.6（同上） |
| `web/` 内部的结构和模块边界 | [`web/AGENTS.md`](../web/AGENTS.md) |

## 4. 分层与依赖方向

```text
入站适配器   transport/http、transport/mcp、transport/websocket、scheduler（Job）、blockchain（Listener）
    ↓        只做解析、调用、映射，不写业务规则
Application  业务入口收口：业务规则、跨领域编排、事务边界
    ↓
Domain       Entity、Value Object、Repository 接口、领域错误、缓存 key

Infrastructure  实现 Domain 接口（数据库、缓存、消息、外部服务），由 Bootstrap 注入
Bootstrap       每个二进制一个 Initialize<Bin>App，负责组装与生命周期
```

| 层 | 允许依赖 | 禁止依赖 |
| --- | --- | --- |
| 入站适配器（transport / scheduler / blockchain） | Application、Domain、`internal/constants`、pkg | Infrastructure 具体实现 |
| Application | Domain、pkg | 入站适配器、Infrastructure 具体类型 |
| Domain | 标准库、pkg 基础工具 | 任何其他层 |
| Infrastructure | Domain、pkg/infra | Application 及以上 |
| Bootstrap | 以上全部 | 业务规则 |

每一层怎么写（application 的两种形态、repository、handler、Job、组装），规则在代码规范第 3 章（[02-分层架构](dev/01-代码规范/02-分层架构.md)）。

## 5. 数据与外部依赖

| 依赖 | 用来做什么 | 谁在用 | 挂了会怎样 |
| --- | --- | --- | --- |
| PostgreSQL | 业务数据。现在有 `users`、`passkeys`、`api_keys` 三张表（`migrations/`） | 三个二进制启动时都连接；现在只有 server 的代码读写 | `/health` 答 503；用到数据库的请求答 500（认证中间件不把数据库故障答成 401） |
| Redis | 会话、登录挑战、限流计数、通知用的 Stream、OAuth 客户端元数据的缓存 | 三个二进制启动时都连接；现在只有 server 的代码读写 | `/health` 答 503；限流放行并记 WARN；要查会话的请求答 500（不把会话存储的故障答成 401） |
| OpenTelemetry collector（可选，`telemetry.enabled`） | 接收 span 和指标（OTLP/HTTP） | 三个二进制 | 只记 WARN，不影响请求 |
| 客户端的元数据文档（公网 HTTPS，可选） | MCP 的 OAuth 客户端用 Client ID Metadata Document 表明身份时，server 去 `client_id` 这个地址取 | server | 还没有缓存的客户端暂时无法授权：授权端点答 503 的提示页，令牌端点答 503。配置里登记的和已缓存的客户端不受影响 |
| 链节点 RPC | listener 订阅链上事件 | 还没有接：listener 现在是占位 | 不适用 |

## 6. 关键流程

### 一次 HTTP 请求

1. traefik 把 `/api`、`/health`、`/mcp`、`/oauth/`、`/.well-known/` 下的请求转给 server。
2. server 的 `http.ServeMux` 把 `/ws` 直接交给 WebSocket handler；其余请求经 `middleware.TraceHandler`（开一个 server span）进 Gin 引擎。
3. 全局中间件按顺序执行：RequestID → Trace → Recovery → Logger → ErrorHandler → CORS → CSRF。`/api/v1` 下的路由和 `/mcp` 再过限流，需要登录的路由再过认证。
4. handler 解析参数，调 application；application 调 domain 定义的接口，实现在 infrastructure（PostgreSQL、Redis）。
5. 出错时 handler 把错误交给 ErrorHandler，由它翻译成统一的错误体。

每一步要守的规则在代码规范 3.5 和 6.3。

### 跨进程通知

1. 发布方调 `NotifyPublisher`，把消息写进 Redis Stream `user:notification:events`。
2. server 的 `NotifyConsumer`（消费者组 `user-workers`）读到消息，交给 WebSocket hub。
3. hub 把消息推给订阅了这条消息所属频道的连接。

管道已经装好，但现在没有代码发通知：server 的依赖里有 `NotifyPublisher` 而没有调用方，worker 和 listener 还没有构造它，需要时在各自的 `Initialize<Bin>App` 里加。

### 登录、会话与 MCP 授权

这几条流程在各自的 feature 文档里：[认证/01-会话与令牌](features/认证/01-会话与令牌.md)、[认证/02-钱包登录](features/认证/02-钱包登录.md)、[认证/03-Passkey](features/认证/03-Passkey.md)、[MCP/02-OAuth授权](features/MCP/02-OAuth授权.md)。

## 7. 架构决策

系统级的取舍。一个域之内的取舍写在对应 feature 文档的第 4 节。下面几条是从已有文档迁来的，当初定下的日期没有记录。

| 日期 | 决定 | 为什么，以及为什么不选另一种 |
| --- | --- | --- |
| 未记录 | 单 module、多二进制，不拆成微服务 | 要的是 worker、listener 能独立部署和扩缩容，又不想付微服务的代价：gRPC、多 module、契约同步、分布式调试。什么时候才拆见下一小节 |
| 未记录 | 二进制之间不做同步网络调用，跨进程只走 Redis Stream | 三个二进制是同一个应用的多个进程，业务能力靠进程内 import 共享。需要同步调用另一个进程，说明该拆服务了 |
| 未记录 | 组装手写，不用依赖注入框架 | 每个依赖显式传参，缺了是编译错误，也不需要代码生成 |
| 未记录 | 数据访问用 pgx + sqlc + 显式 SQL，不引入 ORM | 未记录 |
| 未记录 | 前后端同源部署 | 登录 Cookie 是第一方 Cookie，也不需要 CORS |

### 何时拆成独立服务

默认不拆。只有出现以下信号，才把某个领域拆成独立服务（多 module + gRPC）：

- 资金、私钥、链上操作等高风险需要故障域或权限隔离（例如交易签名）；
- 独立的发布节奏或团队归属；
- 资源特征差异极大，必须独立扩缩容且无法通过拆二进制解决。

拆法：把该领域的 `application/`、`domain/`、`infrastructure/` 子树原样挪到 `services/<name>/internal/`（每个服务一个 module），在边界上补 proto 契约即可。
内部结构与 `dexter-go/services/api` 一致，可以照着它的多 module 布局拆。 <!-- scaffold-only -->
