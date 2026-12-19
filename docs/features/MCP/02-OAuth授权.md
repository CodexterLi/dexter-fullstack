# 02 · OAuth授权

> 状态：✅ 已上线
>
> 一句话：server 自己是 `/mcp` 的 OAuth 2.1 授权服务器，用户在同意页上把访问权授给某个客户端，客户端拿到只能打开 `/mcp` 的令牌。

## 1. 现在长什么样

按 MCP 授权规范（2026-07-28）实现：只有公开客户端，授权码加 PKCE（`S256`），没有动态注册端点。`mcp.oauth.enabled` 关着时这些端点都不存在。

### 一次授权的经过

1. 客户端不带令牌访问 `/mcp`，得到 401 和 `WWW-Authenticate`，顺着 `/.well-known/oauth-protected-resource/mcp` 和 `/.well-known/oauth-authorization-server` 发现授权端点和令牌端点。
2. 客户端把用户的浏览器带到 `GET /oauth/authorize`。浏览器里没有登录会话时，授权端点把它带到 `mcp.oauth.login_url`，附 `return_to`（授权请求的完整地址），登录后回来。登录页登录成功后跳回 `return_to`，并且只在它以 `<mcp.oauth.issuer>/oauth/authorize?` 开头时跳，否则登录页就成了开放重定向。
3. 服务端校验请求，记下它，渲染同意页。用户的决定经 `POST /oauth/authorize` 提交。
4. 用户同意后，浏览器带着授权码回到客户端的 `redirect_uri`。
5. 客户端在 `POST /oauth/token` 用授权码换令牌，之后可以用 refresh token 续期。

### 客户端是谁

- 配置里登记的客户端（`mcp.oauth.clients`）优先。
- 否则把 `client_id` 当成一份 Client ID Metadata Document 的 HTTPS 地址去取（`mcp.oauth.client_metadata_documents` 控制是否接受）。取的时候只连公网地址，不跟随重定向，限 5 秒、5 KB；取到的结果缓存在 Redis，时长跟随文档的 `Cache-Control`，最短 5 分钟、最长 24 小时，文档没说时 1 小时。
- 文档取不到时，没有缓存的客户端暂时无法授权：授权端点答 503 的提示页，令牌端点答 503 / `temporarily_unavailable`。
- 本机 DNS 把域名解析成保留地址（代理的 fake-IP），或者部署环境没有外网时，文档取不到：把客户端登记进 `mcp.oauth.clients`，`client_id` 就写那个文档地址，不要放宽地址检查。

### 校验

- `redirect_uri` 必须是 https，或者回环地址的 http；与登记的逐字符相同，回环地址不比端口。
- scope 只有 `mcp`。PKCE 只接受 `S256`。
- `client_id` 或 `redirect_uri` 不对时返回错误页，不跳转。其它错误带着 `error` 跳回 `redirect_uri`。
- 待用户确认的请求保存 10 分钟，授权码保存 1 分钟。两者都取出即删：同意页只能答一次，只有它展示给的那个用户能答；授权码只能试一次，无论成败，并且必须由申请它的客户端、用同一个 `redirect_uri` 和正确的 `code_verifier` 来换。

### 授权就是会话

- 一次授权是用户的一个会话，和登录走同一个会话内核、同一个会话存储（见[认证/01-会话与令牌](../认证/01-会话与令牌.md)）。吊销、refresh token 只能用一次、`logout-all` 的规则与浏览器会话完全一样。
- 令牌用同一把密钥签。`token_type` 是 `mcp_access` / `mcp_refresh`，`aud` 是 `<issuer>/mcp`，带 `client_id` 和 `scope`。它只能打开 `/mcp`：普通接口不认它，浏览器的会话令牌也进不了 `/mcp`。
- 这种令牌只接受本服务自己签发的，`jwt.trusted_public_keys` 对它无效。

### 响应与配置

- 令牌端点的错误体是 RFC 6749 的 `{"error", "error_description"}`，不是统一错误体。同意页是服务端渲染的 HTML，页面上的值全部转义。
- 授权端点除了通用的限流规则，还挂着更严的那一条；令牌端点只挂通用的（见[限流](../限流/01-按IP限流.md)）。
- `mcp.oauth.issuer` 是 API 对外的地址，只有协议和主机，release 模式必须 https；`login_url` 必须是绝对地址。配置不对时 server 拒绝启动。

## 2. 数据模型与代码入口

| 表 / 模块 | 位置 | 说明 |
| --- | --- | --- |
| Redis `auth:challenge:<种类>:<ID>` | `internal/domain/auth/cache.go`、`internal/domain/oauth/oauth.go` | 种类是 `oauth_request`（待确认的请求）和 `oauth_code`（授权码） |
| Redis `oauth:client:<client_id 的 SHA-256>` | `internal/domain/oauth/cache.go` | 取到的客户端元数据 |
| 规则 | `internal/domain/oauth/` | 客户端与 `redirect_uri` 的校验、PKCE、scope、错误码 |
| 三步编排 | `internal/application/oauth/usecase.go` | 校验并记下请求、按用户的决定发授权码、换令牌；也给 `/mcp` 验令牌 |
| 客户端解析 | `internal/infrastructure/external/clientmetadata/` | 取、校验、缓存 Client ID Metadata Document |
| HTTP 入口 | `internal/transport/http/handler/oauth_handler.go`、`oauth_pages.go`，`dto/oauth/`，`router/router.go` | 发现文档、同意页、令牌端点 |
| `/mcp` 的认证 | `internal/transport/http/middleware/mcp_auth.go` | |
| 配置与启动时的校验 | `config/config.yaml` 的 `mcp.oauth` 段、`internal/bootstrap/oauth.go` | |
| 接口约定里的部分 | `docs/api/contract.yaml` | 端点的名字和 PKCE 的测试向量，`TestContract_MCPOAuth` 对照 |
| 测试 | `internal/application/oauth/usecase_test.go`、`internal/domain/oauth/oauth_test.go`、`internal/transport/http/handler/oauth_handler_test.go`、`internal/infrastructure/external/clientmetadata/clientmetadata_test.go` | 客户端解析的测试用本地假服务，不访问外网 |

## 3. 待办与进度

| 事项 | 状态 | 说明 |
| --- | --- | --- |
| 前端登录页 | ⬜ | `web/` 还没有登录页：`mcp.oauth.login_url` 默认指向的 `/login` 会被前端路由带回首页，授权走不到同意页。做登录页时按第 1 节的规则处理 `return_to` |

## 4. 关键决策

从已有文档迁来，当初定下的日期没有记录。

| 日期 | 决定 | 为什么，以及为什么不选另一种 |
| --- | --- | --- |
| 未记录 | 一次授权就是一个会话，不另写一套 | 吊销、refresh token 单次使用、`logout-all` 直接沿用会话内核的规则 |
| 未记录 | MCP 的令牌有自己的类型和 `aud`，不复用 `access` | 令牌只开一扇门：会话令牌进不了 `/mcp`，MCP 令牌也进不了普通接口 |
| 未记录 | `client_id` 或 `redirect_uri` 不对时不跳转 | 不把浏览器送到没验证过的地址 |
| 未记录 | 没有动态注册端点，客户端靠预先登记或 Client ID Metadata Document 表明身份 | 未记录 |
| 未记录 | 凭证问题答 401，会话存储的故障答 500 | 把故障答成 401，客户端会在故障期间扔掉有效的令牌 |

## 5. 变更史

迁移之前的变更没有记录。

| 日期 | 语义上变了什么 |
| --- | --- |
