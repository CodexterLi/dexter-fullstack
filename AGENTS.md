# AGENTS.md — dexter-full

<!-- scaffold-only:begin -->
这是全栈脚手架：起新项目用的模板（`make new-project`）。后端是 Go 单体脚手架，内部结构与 `dexter-go` 的 `services/api` 对齐；前端是 `dexter-vite` 的副本，那边修了通用问题要同步到 `web/`。
<!-- scaffold-only:end -->
Go 模块化单体后端（单 module `dexter-full` 产出多个独立部署的二进制）+ `web/` 前端（Vite + React + TypeScript，独立 pnpm 项目），同仓库、同域部署。
后端是 bootstrap 手写组装、DDD 分层、sqlc：**一个 module、多个二进制、进程内共享**，没有 gRPC / 服务间网络调用。
本文件指导 AI agent 在本仓库工作，管的是 Go 后端和仓库整体；**改前端先读 `web/AGENTS.md`**。`CLAUDE.md` 只有一行 `@AGENTS.md`，导入本文件：规则只写在这里。

## 去哪看

`docs/` 下的文档不会自动读入，用到时按下表去读。入口是 `docs/README.md`：每类文档放在哪、改了什么要更新哪一篇。

| 要做什么 | 读哪里 |
| --- | --- |
| 弄清系统怎么搭：运行单元、目录、分层、外部依赖、架构决策 | `docs/architecture.md` |
| 写或改 Go 代码 | `docs/dev/01-代码规范/` 里对应的那几篇，分篇目录见下面导入的总览 |
| 改某个功能 | `docs/features/<域>/`：`认证`（会话与令牌、钱包登录、Passkey）、`APIKey`、`用户`、`MCP`（端点与工具、OAuth 授权）、`通知推送`、`限流`、`可观测性` |
| 增、改、删接口 | `docs/dev/02-改接口.md`；接口定义是 `docs/api/openapi.yaml` |
| 让 MCP 客户端连上 `/mcp`，或连不上要排查 | `docs/dev/04-MCP接入与排查.md` |
| 找还没做的事和已知问题 | `docs/todo/README.md` |
| 改前端 | `web/AGENTS.md` |

下文的「规范 3.8」指 `docs/dev/01-代码规范/` 的 3.8 小节。

## 代码规范（每次都必须遵守）

完整规范在 `docs/dev/01-代码规范/`，按章分成 7 篇，章号和小节号在各篇之间连续。它是本仓库写 Go 代码的唯一标准，优先级高于通用 Go 习惯。前端规范是 [web/AGENTS.md](web/AGENTS.md)。
下面导入的是它的总览：分篇目录，和第 14 章「每次改动的检查清单」。其余各篇不自动读入。

@docs/dev/01-代码规范/README.md

- **写代码前**：按分篇目录读这次要用到的那几篇，确认新代码放在哪一层、怎么命名、依赖方向是否允许。拿不准该读哪篇时都读。
- **写完代码后**：按第 14 章「每次改动的检查清单」逐条自查，跑通 `make fmt`、`make lint`、`go build ./...`、`go test ./...`，并在汇报中说明结果；做不到的项要明确说出来。
- **动了 `web/`**：按 `web/AGENTS.md` 的约定写，跑通 `make test-web` 和 `make build-web`。
- **规范与代码冲突时**：不要沉默地照抄旧代码。要么把代码改到符合规范，要么在同一次改动里更新规范，两者必须一致。

最常用的规则（细节以规范为准）：

1. 分层：入站适配器（handler / Job / Listener）→ application → domain；infrastructure 实现 domain 接口，由 bootstrap 注入。入站适配器不直接持有 DB、Redis 或 repository 实现。
2. application 只有两种形态：`Service`（接口 + `NewService`）或 `<Business>UseCase`（事务用 `TxManager.WithTx`）；不新建 `service/` 目录。
3. domain 实体不带 `json` / `binding` 标签；领域错误用 `ErrXxx` 哨兵；缓存 key 放 `domain/<域>/cache.go`。
4. HTTP 出口只用 `pkg/http/response`；业务错误用 `_ = c.Error(err)`；ID 以字符串返回；响应文案用英文。改接口先改 `docs/api/openapi.yaml`，handler 上不写 swag 注解。
5. 导入分三组：标准库 / 本项目（`dexter-full/...`）/ 第三方；import 别名用 `<域>App`、`<域>Domain`、`<域>DTO`。
6. 代码注释用英文：脚手架本身的注释一律英文，已经确定，在这里改代码不用问。导出符号必须有 GoDoc；API 响应文案一律英文；`.md` 文档用中文。 <!-- scaffold-only -->
<!-- project-only: 6. 新写的注释用什么语言 **未确认**：第一次写业务代码前先问开发者用英文还是中文，确认后改掉这一条和代码规范开头的语言约定（两处一致），之后不再问；选定的语言只用在之后新写的功能和业务代码里，项目建出来时带的英文注释一直保持英文、不翻译，改到那些代码时也不换语言；未确认前按英文写。导出符号必须有 GoDoc；API 响应文案一律英文；`.md` 文档用中文。 -->
7. 金额、价格、数量禁用 float；时间用 `TIMESTAMPTZ`；主键用应用层生成的 UUIDv7（标准库 `uuid`）。
8. 不硬编码密钥、地址、endpoint；配置进 YAML，生产密钥用环境变量覆盖（`jwt.private_key` → `JWT_PRIVATE_KEY`）。
9. 生成文件（`sqlc/db/*`）禁止手改；改输入后 `make sqlc`，并删掉过期的生成文件。
10. 新逻辑要有测试，修 bug 要有回归测试；测试不连真实外网，也不连本机共享的 PostgreSQL / Redis（数据访问层对着一次性的真实 PostgreSQL 测，见 `make test-db`）；时间相关与并发逻辑用 `testing/synctest`，不要 `time.Sleep`。

## 这是什么

- 单 `go.mod`，多 `cmd/` 入口：`server`（HTTP + WebSocket）、`worker`（定时任务）、`listener`（链上监听）、`migrate`（建库）。三个业务二进制**共享** `internal/` 业务代码与 `pkg/` 基础设施，进程内直接 import 调用，**无 gRPC / 无网络边界**。
- 每个二进制在 `internal/bootstrap/assemble.go` 有一个手写的 `Initialize<Bin>App`，不用依赖注入框架，缺了依赖是编译错误。新增组件后，在启动测试 `bootstrap/assemble_test.go`（跟 `make test-db` 走）里加一个会经过它的请求（规范 3.7）。
- `web/` 是前端 SPA：只通过 HTTP 调 server 的 `/api/v1/*` 和 `/health`，打成独立的 nginx 镜像；Go 代码不 import、不内嵌前端产物。

## 架构铁律

- **独立部署 ≠ 微服务**：组件靠多 `cmd/` 二进制实现独立部署，不要为此引入 gRPC 或拆 module。
- **共享而非拆分**：worker / listener 需要业务能力时，在自己的 `Initialize<Bin>App` 里构造需要的 repository 和 service，直接调 application 层；不要在二进制之间塞同步网络调用。
- **跨进程只走异步消息**：需要「别的进程」做事（如推送给 server 持有的 WebSocket 连接）时，用 Redis Stream（`NotifyPublisher` → server 的 `NotifyConsumer`）。
- **要拆服务必须有真实理由**：独立扩展瓶颈 / 独立发布节奏 / 故障域或资金隔离。无此理由不拆。从单体长出来再拆（拆法见 `docs/architecture.md` 第 7 节）。
- **`pkg/` 只放与业务无关、换个项目也不用改的基础设施**；业务代码和业务常量进 `internal/`。
- **前后端同源**：开发时 Vite（:5173）把 `/api`、`/health` 代理到 server；生产由 traefik 按路径分流（`/api`、`/health` → server，其余 → web）。登录 Cookie 靠同源生效，不要为了前端在 server 上放宽跨域或改 Cookie 策略。
- **语言边界**：后端和运维脚本只用 Go（建库见 `cmd/migrate`），不引 Python/Shell 重逻辑；前端代码只在 `web/`（TypeScript）。

## 目录与分层

目录结构见 `docs/architecture.md` 第 3 节。依赖方向（规范第 3 章）：

| 层 | 允许依赖 | 禁止依赖 |
| --- | --- | --- |
| Transport / scheduler / blockchain | Application、Domain | Infrastructure |
| Application | Domain、pkg 基础工具 | Transport、Infrastructure 具体类型 |
| Domain | 标准库、pkg 基础工具 | 任何其他层 |
| Infrastructure | Domain、pkg/infra | 上层代码 |
| Bootstrap | 以上全部 | 业务规则 |

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `make dev` / `dev-worker` / `dev-listener` | 热重载启动各二进制（需 air） |
| `make dev-web` | 前端开发服务器（Vite，:5173，`/api`、`/health` 代理到 `DEV_API_PROXY_TARGET`，默认 `http://localhost:8080`） |
| `make run-server` / `run-worker` / `run-listener` | 直接 go run |
| `make build-all` | 编译全部二进制 → `bin/` |
| `make install-web` / `build-web` / `test-web` | 前端（`web/`，pnpm）：装依赖 / 类型检查并构建 / 生成类型是否过期 + lint + typecheck + test + 格式检查 |
| `make gen-api` | 改了 `docs/api/openapi.yaml` 后重新生成前端类型（`web/src/types/openapi.gen.ts`） |
| `make contract-check` | 比较 `docs/api/contract.yaml` 与同级目录下另外四个仓库（其它后端脚手架和 `dexter-vite`、`dexter-frontend`）的副本 <!-- scaffold-only --> |
| `make style-check` | 比较和 `dexter-go` 共用的两篇代码规范，母本在 `dexter-go`（`make lint` 也会跑） <!-- scaffold-only --> |
| `make sqlc` | 改了 `migrations/*.sql` 或 `queries/*.sql` 后重新生成 sqlc 代码 |
| `make new-domain order` | 按 `migrations/` 里的建表语句生成一个业务域（sqlc、repository、service、DTO、handler、路由、测试、OpenAPI）；还没有表时先写一份起始迁移脚本 |
| `make new-project NAME=shop DIR=../shop` | 从这个脚手架创建一个新项目：拷贝、改名、`git init`（可选 `MODULE=`、`TITLE=`） <!-- scaffold-only --> |
| `make check-new-project` | 在临时目录里建一个新项目，检查里面没有脚手架的痕迹（`make lint` 也会跑） <!-- scaffold-only --> |
| `make init-sql` | 执行 `migrations/*.sql`（Go 实现，`cmd/migrate`，可重复执行） |
| `make jwt-key` | 生成一把令牌签名密钥（Ed25519），连同公钥、密钥 ID 和单行形式一起打印（`cmd/jwtkey`） |
| `make test` / `fmt` / `lint` / `tidy` | 测试 / 格式化（含按规范 5.2 排 import 分组，配置在 `.golangci.yml`）/ 检查 / 依赖整理（只管 Go 代码）；需要真实数据库的测试在没有 `TEST_DATABASE_URL` 时跳过 |
| `make test-db` | 起一个一次性的 PostgreSQL 容器，跑需要真实数据库的测试（repository、事务、组装的启动测试），跑完删除 |
| `make docker-server` / `docker-worker` / `docker-listener` / `docker-web` / `docker-all` | 构建各镜像（`cmd/<bin>/Dockerfile`、`web/Dockerfile`） |
| `cd deploy/<unit> && docker compose up -d` | 单机部署某个运行单元（`traefik`/`server`/`worker`/`listener`/`web`/`postgres`/`redis`，见 `deploy/`） |

## 约定

每条只留规则，机制和理由在括号里的文档。

- **主键**：UUIDv7（`UUID` 列），由 repository 在 Create 时用标准库 `uuid.NewV7()` 生成（规范 7.1）。
- **对外契约**：`/api/v1` 前缀、snake_case 字段、UUID 字符串 ID、Cookie 名与续期接口、统一错误体、`GET /health` 是后端和 `web/` 共用的约定。改其中任何一项：先改 `docs/api/openapi.yaml`，再在同一次改动里把后端和 `web/` 一起改掉（`docs/dev/02-改接口.md`）。
- **接口约定文件**：`docs/api/contract.yaml` 把对外契约里不能随便改的部分（错误体、令牌、钱包登录消息、分页等）写成机器能读的形式，后端和 `web/` 的契约测试按它检查。改它就是改对外契约，先想清楚下游（`docs/api/README.md`）。
- **共享契约**：`docs/api/contract.yaml` 在各脚手架仓库里的副本必须逐字节相同。改它时改一份、拷到其它仓库，跑 `make contract-check`，再让各仓库的测试通过。 <!-- scaffold-only -->
- **共享代码规范**：代码规范的第 4、5 章（`03-命名与代码风格.md`）和第 10–12 章（`06-注释测试与性能.md`）与 `dexter-go` 逐字节相同，母本在 `dexter-go`：要改先改那边，原样拷过来，跑 `make style-check`。 <!-- scaffold-only -->
- **令牌与会话**：开会话、签令牌、验令牌只在 `application/session` 里做，签名和验签只走 `pkg/auth/jwt`。`jwt.access_token_expire` 要短（默认 30 分钟），不要为了少续期把它调长。轮换密钥时旧公钥进 `jwt.previous_public_keys`，不要放进 `jwt.trusted_public_keys`。认证只把凭证问题答成 401，存储故障交给 ErrorHandler 答 500（`docs/features/认证/01-会话与令牌.md`）。
- **新增登录方式**：新建一个 application 包，依赖 `user.Repository` 和本包定义的 `SessionStarter` 窄接口，证明「这是谁」之后调 `session.Service.Start`；不要自己签令牌，也不要碰 `SessionStore`。登录成功后经本包定义的 `LoginRecorder` 窄接口调 `user.Service.RecordLogin`，不要直接调 repository 的 `UpdateLastLogin`。新的令牌用途用新的 `session.Kind`，不复用 `access`（规范 6.3）。
- **钱包登录**：待签的消息由服务端生成，前端必须原样交给钱包签名。消息格式由 `docs/api/contract.yaml` 固定，改 `SignInMessage.String` 会让 `TestContract_WalletLogin` 失败（`docs/features/认证/02-钱包登录.md`）。
- **Passkey**：`passkey.rp_id` 上线后不能改，改了已注册的 passkey 全部失效。校验失败的原因只记日志，不返回给客户端（`docs/features/认证/03-Passkey.md`）。
- **限流**：新增发令牌的接口时，在路由上挂 `rateLimit(deps, "auth", deps.Config.RateLimit.Auth)`。部署在反向代理后面必须把代理列进 `server.trusted_proxies`（`docs/features/限流/01-按IP限流.md`）。
- **MCP**：`/mcp` 只认 API Key 和 OAuth 授权的令牌，不要把浏览器的会话令牌加回去。工具永远以通过认证的那个用户的身份执行，绝不从参数里读用户。OAuth 令牌端点的错误体是 RFC 6749 的格式，是「HTTP 出口只用 `pkg/http/response`」的唯一例外（`docs/features/MCP/`、规范 3.8、3.9）。
- **API Key**：secret 只存哈希；`middleware.ApiKeyAuth` 只把凭证问题答成 401，其余错误交给 ErrorHandler（`docs/features/APIKey/01-创建与校验.md`）。
- **校验失败与分页**：校验失败一律答 `400`、reason `INVALID_REQUEST`，`message` 里用客户端发来的字段名。分页用 `dto/common.PageRequest` / `PageResponse`；没有数据时返回 `[]`；指针类型的响应字段必须带 `omitempty`（规范 6.1、6.4）。
- **可观测性**：新的入站适配器要自己开 span（`otel.Tracer(...).Start`）；手里有 `ctx` 时日志用 `logger.Ctx(ctx)`。SQL 里的值全部用占位符；span 上不放请求头、用户输入的原文和凭证。新增要给前端读的响应头时加进 `middleware/cors.go` 的 `exposedHeaders`。`server.pprof_addr` 禁止对公网暴露（`docs/features/可观测性/01-链路追踪与指标.md`、规范 6.3）。
- **健康检查**：新增依赖时在 `bootstrap.ProvideHealthHandler` 里加探针，不要改 `GET /health` 的响应结构：`web/` 的示例页和 traefik 的健康检查都读它（规范 6.1）。
- **CSRF**：另有跨源前端时，把它的 origin 加进 `cors.allowed_origins`；`*` 不授予跨源写权限（规范 6.3）。
- **网关路由**：新增需要浏览器直连的路径前缀时，server 路由、`web/vite.config.ts` 的代理和 `deploy/traefik/dynamic.yaml` 三处一起改。`/ws` 默认不对外路由（`docs/todo/01-WebSocket订阅未校验身份.md`）。
- **Go 版本**：`go.mod` 与 Dockerfile 统一 Go 1.27；升级 Go 后重新 `make install-tools`（golangci-lint 必须用不低于模块 `go` 指令的工具链编译），再跑一次 `go fix ./...`。
- **前端工具链**：pnpm 版本由 `web/package.json` 的 `packageManager` 固定，Node 版本以 `web/Dockerfile` 为准；依赖升级与 TypeScript 版本的限制见 `web/AGENTS.md`。
- **配置**：新增配置同步更新 `config/*.yaml`、`deploy/<unit>/config.yaml` 和文档。配置结构里的任意字段都可以用环境变量设置（key 路径大写、`.` 换成 `_`，如 `DATABASE_PASSWORD`），生产密钥只走环境变量。`siwe`、`passkey`、`mcp`、`rate_limit` 四段只放在 server 的 YAML 里；部署模板里的 `example.com` 要换成前端的真实域名。前端的浏览器可见配置只在 `web/src/env.ts` 读取，并同步 `web/.env.example`（规范第 9 章）。
- **错误**：新增 reason 加在 `pkg/core/errors/codes.go`（UPPER_SNAKE_CASE，一经发布不改名、不复用，不要引入数字业务码），并登记到 `docs/api/openapi.yaml` 开头的表。新增领域哨兵时在 `middleware.ErrorHandler` 的 `toAppError` 登记，否则客户端收到 500。错误匹配用 `errors.Is` / `errors.AsType[T]`，不要用 `==` 或类型断言（规范 5.3、6.2）。
- **日志**：用 `pkg/core/logger` 的结构化日志；禁打印密码 / token / 私钥（规范第 8 章）。
- **迁移**：`migrations/NNN_description.sql`，自带 `BEGIN/COMMIT`、`IF NOT EXISTS` / `OR REPLACE`，可重复执行；已部署的库另写 `migrations/upgrades/YYYYMMDD_*.sql`（规范 1.5）。
- **副本**：worker / listener 单副本；server 可多副本，但多副本前要先改造 WebSocket 推送（规范 7.3）。
- **改动架构 / 命令 / 目录 / 接口时，同步更新本文、`README.md`、`docs/architecture.md` 和 `docs/dev/01-代码规范/`；改了某个功能的行为，同步它在 `docs/features/` 下的那一篇；前端约定变了同步 `web/AGENTS.md`。`CLAUDE.md` 只导入本文，不用改。**

## 文档

文档在 `docs/`，分类和写法见 `docs/README.md`。改了代码，同一次改动里更新文档，不留到以后：

- 行为变了：改 `docs/features/` 下对应的那一篇。加了新的业务域：新建一篇。
- 接口增、改、删：更新 `docs/api/`（先改 `openapi.yaml`，见 `docs/dev/02-改接口.md`）。
- 有下游看得见的变化：在 `docs/changelog/` 这个月的文件里加一行。
- 收尾前跑 `make docs-check`（`make lint` 也会跑它），它不过就不算做完。

## 扩展

- **加业务域**：先在 `migrations/` 里写好建表脚本，再 `make new-domain <名字> [复数]`。表要符合的形状、哪些列不生成、手写时各层的顺序都在规范第 13 章。**不要删除或移动 `// +scaffold:` 标记**，生成器靠它们找位置。生成后跑 `make gen-api` 更新前端类型。
- **从脚手架创建新项目**：`make new-project NAME=shop DIR=../shop [MODULE=...] [TITLE=...]`，新项目里不留脚手架的任何痕迹。只属于脚手架的行或段落加 `scaffold-only` 标记，新项目里要换一种说法的写成 `<!-- project-only: … -->`，规则见规范第 13 章；改完脚手架的文档跑 `make check-new-project`。 <!-- scaffold-only -->
- **删业务域**：反向删除各层；`make sqlc` 不会删除过期的 `sqlc/db/<域>.sql.go`，需手动删；已部署的库写 `upgrades/` 删表脚本。
- **加 MCP 工具**：步骤和规则在规范 3.8。加完递增 `serverVersion`，并更新 `docs/api/openapi.yaml` 里 `/mcp` 的工具列表。加第一个会改数据的工具前先定授权范围（同一节）。
- **加定时任务**：复制 `internal/scheduler/example_job.go`，在 `bootstrap.ProvideScheduler` 注册；需要业务能力时给 `ProvideScheduler` 加 application service 参数，并在 `assemble.go` 的 `InitializeWorkerApp` 里构造它需要的 repository 和 service。
- **接真实链**：`internal/blockchain/listener.go` 的 `subscribe()` 引入 go-ethereum，解码后的事件直接调 application service。
- **新增二进制 / 拆独立服务**：步骤见规范 1.3，拆的条件见 `docs/architecture.md` 第 7 节。
