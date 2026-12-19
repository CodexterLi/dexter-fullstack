# 代码规范：HTTP 与 API

> [代码规范](README.md)的第 6 章。

## 6. HTTP 与 API 规范

### 6.1 URL 设计

资源导向 URL，统一 `/api/v1` 前缀，查询参数过滤分页：

```text
GET    /api/v1/resources
GET    /api/v1/resources/:id
POST   /api/v1/resources
PUT    /api/v1/resources/:id
PATCH  /api/v1/resources/:id
DELETE /api/v1/resources/:id
GET    /api/v1/resources?status=active&sort=created_at&page=1&page_size=20
```

`/health`、`/`、`/.well-known/jwks.json`、`/mcp`、`/ws`、`/ws/stats` 是不带版本前缀的系统端点；MCP 的 OAuth 端点（`/oauth/authorize`、`/oauth/token`、`/.well-known/oauth-*`）的路径由 RFC 规定，也在根路径。

- 分页列表：查询参数是 `page`（从 1 开始）和 `page_size`（默认 20），用 `dto/common.PageRequest` 接收；响应用 `dto/common.PageResponse` 包一层（`list` / `total` / `page` / `page_size`）。不分页的列表直接返回数组。两种情况下没有数据都是 `[]`，不是 `null`。
- 请求没通过校验（请求体、查询参数、路径参数）一律答 `400`、reason `INVALID_REQUEST`：`response.BadRequest(c, validator.FormatValidationError(err))`，`message` 里用客户端发来的字段名（`wallet_address is required`，不是 Go 字段名）。字段名来自 `validator.Init()` 注册的 json / form / uri 标签，`router.Setup` 会调用它（回归测试见 `pkg/core/validator/validator_test.go`）。

`GET /health` 是与前端和网关共用的约定：返回 `{"status": "ok" | "degraded", "checks": {"db": bool, "redis": bool}}`，全部探针通过为 200，任一失败为 503；每个探针有 2 秒超时，响应不带探针的错误详情（测试见 `handler/health_handler_test.go`）。新增依赖时在 `bootstrap.ProvideHealthHandler` 里加探针，不要改响应结构。

### 6.2 统一响应

统一使用 `dexter-full/pkg/http/response`，遵循 Google API 风格。成功响应直接返回数据对象（不包 `data` 字段）：

```go
response.OK(c, resp)
response.Created(c, resp)
response.NoContent(c)
```

错误响应按 Google 的 API 错误模型（AIP-193）：`code` 是 HTTP 状态码，`status` 是规范状态名（google.rpc.Code，和 gRPC 的状态码同一套），`details` 里总有一个 `ErrorInfo`，它的 `reason` 是具体原因的稳定名字、客户端翻译表的 key；非应用错误一律答成 `INTERNAL` / `INTERNAL_ERROR`，不带底层原因：

```json
{
  "error": {
    "code": 404,
    "message": "user not found",
    "status": "NOT_FOUND",
    "details": [
      { "@type": "type.googleapis.com/google.rpc.ErrorInfo", "reason": "USER_NOT_FOUND", "domain": "dexter" }
    ]
  }
}
```

禁止：`gin.H` 手写响应；绕过响应包直接 `c.JSON()`；临时自定义错误格式。

响应文案与多语言：

- API 响应中所有人类可读文案（错误 `message`、提示信息、校验错误）**一律英文**；`message` 面向开发者，不是给终端用户的展示文案，可以按场合写得更具体，但不能当 key 用。
- 服务端返回稳定的 `reason`，翻译发生在展示层：客户端按 `reason` 查自己的翻译表。
- 如确需服务端本地化：通过 `Accept-Language` 协商，在 transport 层以 `reason` 为 key 查消息目录，查不到回退英文。**禁止**把英文 message 当翻译 key，禁止在 application / domain 层做翻译。

### 6.3 中间件

会话与令牌、登录挑战、限流、请求 ID、链路追踪各自怎么工作，在 `docs/features/` 下对应的那一篇里，每条后面给了链接；这里只留写代码时要守的规则。

- 认证中间件校验 token，把用户 ID 等**最小上下文**写入 Gin context（key 定义在 `internal/constants`）。
- 认证中间件依赖 application 层能力（`session.Service.Authenticate`，以函数形式注入），不直接注入 Repository 查库。
- 令牌：签名与验签只走 `pkg/auth/jwt` 的 `Signer` / `Verifier`，不要在别处直接调 JWT 库；用户身份取 `sub`（用户 ID），自己多带的 claim（如 `wallet_address`）只作附加信息。
  密钥从哪来是装配问题，放在 `internal/bootstrap/tokens.go`：release 模式没有合法密钥就拒绝启动，绝不自动生成。机制见[认证/01-会话与令牌](../../features/认证/01-会话与令牌.md)。
- 会话：轮换密钥时旧公钥必须进 `previous_public_keys`（`session.Params.PreviousKeys`）而不是 `trusted_public_keys`，否则旧密钥签的 access token 在过期前无法吊销（回归测试见 `application/session/service_test.go` 的 `TestService_PreviousKeyTokensNeedTheirSession`、`bootstrap/tokens_test.go`）。
  续期由 `SessionStore.Rotate` 原子地换掉会话接受的 `jti`。会话存储出故障时返回 500，不要答成 401（回归测试见 `application/session/service_test.go`、`handler/auth_handler_test.go`）。机制见[认证/01-会话与令牌](../../features/认证/01-会话与令牌.md)。
- 登录挑战：新的登录方式复用 `authDomain.ChallengeStore`（在 domain 里加一个 kind 常量），不另建存储。一个挑战只能答一次，答错也作废。机制见[认证/02-钱包登录](../../features/认证/02-钱包登录.md)、[认证/03-Passkey](../../features/认证/03-Passkey.md)。
- 会话内核与登录方式分开：`application/session` 是唯一开会话、签令牌、验令牌的地方，每种登录方式是一个独立的包（`application/wallet`、`application/passkey`、`application/oauth`），只负责证明「这是谁」，
  然后调 `session.Service.Start`，不要自己签令牌。新增登录方式就是新建一个包，依赖本包定义的 `SessionStarter` 窄接口，在 `bootstrap/assemble.go` 里接上浏览器会话的 `session.Service`。
  登录成功后通过本包定义的 `LoginRecorder` 窄接口调 `user.Service.RecordLogin`，不要直接调 repository 的 `UpdateLastLogin`：前者同时清掉用户的缓存（回归测试见 `application/user/service_test.go`）。
  一种令牌用途对应一种 `session.Kind`（令牌类型 + 可选的 `aud`）和一个 `session.Service` 实例，共用同一个 `SessionStore`：不同 `Kind` 的令牌互不通用，`RevokeAll` 一次结束全部。
- 限流：发令牌的接口（取 nonce、登录、续期）在 `rate_limit.api` 之外另挂更严的 `rate_limit.auth`。限流是组级 / 路由级中间件，不进全局链。`RateLimiter.Allow` 的实现必须在 ctx 结束时返回
  （回归测试见 `middleware/rate_limit_test.go`、`router_test.go` 的 `TestSetup_RateLimits`）。机制见[限流/01-按IP限流](../../features/限流/01-按IP限流.md)。
- 认证中间件只把凭证问题（token 无效或过期、用户不存在、用户已禁用）答成 401；其余错误（如数据库不可用）用 `_ = c.Error(err)` 交给 ErrorHandler 返回 500，否则客户端会在后端故障期间把有效会话当成过期而登出（回归测试见 `middleware/auth_test.go`）。
- Cookie 会话的 CSRF 防护由 `middleware.CrossOriginProtection`（基于标准库 `net/http.CrossOriginProtection`）统一处理：浏览器发起的跨源写请求（POST / PUT / PATCH / DELETE）只有来源在 `cors.allowed_origins` 中才放行，`*` 不授予跨源写权限；不带 `Sec-Fetch-Site` / `Origin` 的非浏览器客户端不受影响。它排在 CORS 之后，保证被拒绝的响应仍带 CORS 头；来源格式非法时启动即 panic（回归测试见 `router_test.go`）。
- 请求 ID：新增要给前端读的响应头时，加进 `middleware/cors.go` 的 `exposedHeaders`，没列进去的响应头跨源的前端读不到。application 层要在日志里带上请求 ID 时从 `ctx` 取（`httputil.RequestIDFromContext(ctx)`），不要从 Gin context 传参。
  机制见[可观测性/01-链路追踪与指标](../../features/可观测性/01-链路追踪与指标.md)。
- 链路追踪分两处：`bootstrap/server.go` 用 `middleware.TraceHandler`（otelhttp）包住整个 Gin 引擎，链里紧跟在 RequestID 之后的 `middleware.Trace` 补上只有 Gin 知道的东西（路由模板、经过可信代理解析的客户端地址）。
  两处缺一不可：没有外层就没有 span，没有链里那一个 span 只叫 `GET`。往下游传 trace：自己写 HTTP / gRPC 客户端时用 `otel.GetTextMapPropagator().Inject`，不要手拼头。机制见[可观测性/01-链路追踪与指标](../../features/可观测性/01-链路追踪与指标.md)。
- 不导出敏感内容（回归测试见 `middleware/trace_test.go`、`pkg/infra/database/telemetry_test.go`、`pkg/core/telemetry/telemetry_test.go`）：给 span 加属性时，ID、枚举、计数可以，用户输入的原文和凭证不行。
  驱动返回的错误文本会作为 span 状态导出（otelpgx、redisotel 的行为），所以不要把值拼进自己构造的错误里。哪些内容不上 span 见[可观测性/01-链路追踪与指标](../../features/可观测性/01-链路追踪与指标.md)。
- 日志中间件记录 `request_id`、`trace_id`、`span_id`、`method`、`path`、`status`、`ip`、`latency`、`error`；**禁止记录请求体**（可能含签名等敏感载荷）。
- panic 恢复：`recover()` 必须由 defer 的函数**直接**调用，包进辅助函数里它永远返回 nil、panic 会继续向上传播。`middleware.Recovery` 自己 recover，
  再交给 `httputil.LogPanic` 记录（带 `request_id`、`trace_id`、`span_id` 和堆栈）和 `telemetry.RecordPanic` 记到 span 上（类型和堆栈，不含 panic 的值），响应是不带细节的 500（回归测试见 `middleware/recovery_test.go`、`middleware/trace_test.go`）。
- 横切逻辑放 `internal/transport/http/middleware/`（Gin 适配）或 `pkg/http/httputil`（框架无关核心）。
- Gin `ClientIP()` 依赖可信代理配置：默认 `server.trusted_proxies: []`；部署到反向代理 / CDN 后显式配置代理 IP / CIDR 或 `trusted_platform`。配错的后果见[限流/01-按IP限流](../../features/限流/01-按IP限流.md)。

### 6.4 接口文档（OpenAPI）与共享契约

`docs/api/openapi.yaml` 是 HTTP 接口的**唯一事实来源**，后端和前端都对照它，不一致时测试失败。
有哪些检查、改接口按什么顺序做，见 [02-改接口](../02-改接口.md)；接口约定文件 `docs/api/contract.yaml` 管哪些约定，见 [`docs/api/README.md`](../../api/README.md)。

规则：

- 响应字段没有 `omitempty` / `omitzero` 就必须列进 schema 的 `required`；请求字段带 `binding:"required"` 才列为 `required`。
- 响应里没有值的字段不出现，不返回 `null`：指针类型的响应字段必须带 `omitempty`（同步测试会报「nil would be sent as null」）；切片先 `make([]T, 0, n)` 再填，`NewPageResponse` 会把 nil 换成空切片。
- 规范按代码的**实际行为**写，包括占位实现和已知问题；修代码时同步改规范。
- 测试不检查说明文字、示例、枚举值和状态码，这些靠评审。说明文字用中文。
- `openapi.gen.ts` 是生成文件，禁止手改，也不参与 ESLint / Prettier。
- handler 上不写 swag 注解，也不引入第二份接口文档。

查看方式和接口一览见 [`docs/api/README.md`](../../api/README.md)。
