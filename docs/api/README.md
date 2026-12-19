# api · 接口文档

[`openapi.yaml`](openapi.yaml) 是 server HTTP 接口的**唯一事实来源**（OpenAPI 3.0.3），覆盖当前注册的全部路由。
接口的路径、参数、响应字段、错误 reason 都以它为准；后端的路由与 DTO、前端的类型都要和它一致，不一致时测试失败。
handler 上不写 swag 注解，也没有第二份接口文档。

[`contract.yaml`](contract.yaml) 把对外契约里必须稳定的部分写成机器能读的形式，后端和前端（`web/`）的契约测试都按它检查。
它是各后端脚手架（`dexter-full`、`dexter-go`、`dexter-python`）共同遵守的约定，前端脚手架 `dexter-vite`、`dexter-frontend` 按它对接；这五个仓库里的副本逐字节相同。 <!-- scaffold-only -->
它管：错误体（Google 错误模型）与健康检查的结构、共用的错误 reason、Cookie 名、请求 ID 头、链路追踪头、校验失败与限流的回答方式、分页参数与外壳、
可选功能（API Key、passkey、MCP）的路径、共有的认证路径（含 `logout-all`）、令牌的签名方式与字段（含公钥接口的路径与响应体）、会话与 refresh token 的规则、钱包登录消息的格式。
每个后端用自己的测试对照自己那份，所以「各后端是否一致」不靠人工比对。 <!-- scaffold-only -->

- 增、改、删任何接口，都在同一次改动里更新 `openapi.yaml`。顺序和有哪些检查见 [dev/02-改接口](../dev/02-改接口.md)。
- 字段表不手写。md 只写 `openapi.yaml` 表达不了的：调用之后会发生什么、顺序、幂等、省略和 `null` 的区别。现在这些都写在各接口自己的 `description` 里，所以这个目录下还没有按调用方分的包。

## 通用约定

写在 `openapi.yaml` 开头的 `info.description` 里，这里不重写：接口前缀、字段命名、ID 与时间的格式、错误体与 reason 表、登录态与令牌、会话与 refresh token、CSRF、限流、校验失败、分页、请求 ID、链路追踪。
每个接口调用之后会发生什么、哪些东西只能用一次，写在该接口自己的 `description` 里。

其它服务用 `GET /.well-known/jwks.json` 里的公钥验签时，要检查算法、签名、`iss`、`exp` 和 `token_type`。

## 怎么看

- **VS Code**：装 _OpenAPI (Swagger) Editor_ 或 _Redocly_ 插件，直接打开 `openapi.yaml` 预览。
- **本地 Swagger UI**（不上传文件到外部网站）：

  ```bash
  docker run --rm -p 8081:8080 -e SWAGGER_JSON=/spec/openapi.yaml -v "$PWD/docs/api:/spec" swaggerapi/swagger-ui
  ```

  然后打开 <http://localhost:8081>。

## 接口一览

| 方法 | 路径 | 分组 | 说明 | 鉴权 |
| --- | --- | --- | --- | --- |
| GET | `/` | system | 服务名与版本 | 无 |
| GET | `/health` | system | PostgreSQL / Redis 探测，任一失败 503 | 无 |
| GET | `/.well-known/jwks.json` | auth | 验签用的公钥（JWK Set） | 无 |
| POST | `/mcp` | mcp | 给 AI agent 的 MCP 端点；`mcp.enabled` 打开时才有 | API Key 或 OAuth 授权的令牌 |
| GET | `/.well-known/oauth-protected-resource`、`/.well-known/oauth-protected-resource/mcp` | mcp | `/mcp` 的资源元数据（RFC 9728） | 无 |
| GET | `/.well-known/oauth-authorization-server` | mcp | 授权服务器元数据（RFC 8414） | 无 |
| GET / POST | `/oauth/authorize` | mcp | 授权端点：同意页（HTML）与用户的决定 | 登录（Cookie），没登录跳登录页 |
| POST | `/oauth/token` | mcp | 令牌端点：授权码或 refresh token 换令牌；错误体是 `{error, error_description}` | 无（公开客户端，靠 PKCE） |
| GET | `/ws/stats` | websocket | WebSocket 连接数 | 无 |
| GET | `/ws?user_id=` | websocket | 通知推送（WebSocket 升级） | 无（待补） |
| POST | `/api/v1/auth/wallet/nonce` | auth | 获取钱包登录要签名的消息（Sign-In with Ethereum） | 无 |
| POST | `/api/v1/auth/wallet/login` | auth | 钱包登录，Cookie 下发 token；首次登录自动注册 | 无 |
| POST | `/api/v1/auth/passkey/options` | auth | 取 passkey 登录用的参数 | 无 |
| POST | `/api/v1/auth/passkey/login` | auth | passkey 登录，Cookie 下发 token | 无 |
| POST | `/api/v1/auth/logout` | auth | 结束当前会话并清除认证 Cookie；不要求令牌仍有效 | 无 |
| POST | `/api/v1/auth/logout-all` | auth | 结束当前用户的全部会话 | 登录 |
| POST | `/api/v1/auth/refresh` | auth | 用 `refresh_token` Cookie 换新 token；refresh token 只能用一次 | Cookie |
| GET | `/api/v1/auth/me` | auth | 当前用户 | 登录 |
| POST | `/api/v1/passkeys/registration/options` | passkeys | 取创建 passkey 用的参数 | 登录 |
| POST | `/api/v1/passkeys` | passkeys | 注册 passkey | 登录 |
| GET | `/api/v1/passkeys` | passkeys | 列出当前用户的 passkey | 登录 |
| DELETE | `/api/v1/passkeys/{id}` | passkeys | 删除 passkey | 登录 |
| POST | `/api/v1/api-keys` | api-keys | 创建 API Key（secret 只在这次响应里出现） | 登录 |
| GET | `/api/v1/api-keys` | api-keys | 列出当前用户的 API Key（不含 secret） | 登录 |
| PUT | `/api/v1/api-keys/{id}/revoke` | api-keys | 吊销 API Key | 登录 |
| DELETE | `/api/v1/api-keys/{id}` | api-keys | 删除 API Key | 登录 |
| GET | `/api/v1/users/me` | users | 当前用户 | 登录 |
| GET | `/api/v1/users/{id}` | users | 按 ID 查用户 | 登录 |

「登录」指 `access_token` Cookie（优先）或 `Authorization: Bearer <access_token>`。
