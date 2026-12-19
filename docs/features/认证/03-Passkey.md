# 03 · Passkey

> 状态：✅ 已上线
>
> 一句话：已有账号的用户可以注册 passkey（WebAuthn），之后不用钱包签名，直接用设备上的凭证登录。

## 1. 现在长什么样

Passkey 是已有账号的附加登录方式，不能用来注册账号。用户先用钱包登录，在 `/api/v1/passkeys` 下注册 passkey，之后在 `/api/v1/auth/passkey/*` 直接登录。得到的会话和令牌与钱包登录完全一样（见 [01-会话与令牌](01-会话与令牌.md)）。

注册和登录各分两步：第一步服务端发一个 challenge，第二步验证浏览器带回来的结果。两步之间的 challenge 存在服务端，取出即删，只能答一次；默认 5 分钟内有效（`passkey.challenge_ttl`）。

### 注册（要求登录）

1. `POST /api/v1/passkeys/registration/options` 返回创建 passkey 用的参数。服务端要求可发现凭证（discoverable credential），所以之后登录时不用先输入账号。
2. `POST /api/v1/passkeys` 提交浏览器创建的结果。服务端核对它答的是发给这个用户、还没答过的 challenge，再验来源、域名和证明，通过后保存。

`GET /api/v1/passkeys` 列出自己的 passkey，新的在前。`DELETE /api/v1/passkeys/{id}` 删除一个；用它登录过的会话不受影响，继续有效。

### 登录（不要求登录）

1. `POST /api/v1/auth/passkey/options` 返回登录用的参数，不需要提交任何账号标识。
2. `POST /api/v1/auth/passkey/login` 提交认证器的签名。服务端核对 challenge，按凭证 ID 找到 passkey，用存下的公钥验签。

验签通过之后：

- 认证器的签名计数器倒退了，说明这把钥匙可能被克隆，拒绝登录并记 WARN。
- 账号已停用时拒绝登录。
- 更新这个 passkey 的记录（计数器、备份状态、最后使用时间），开会话并签发令牌。

### 其它行为

- 前端把 `options` 接口返回的 `publicKey` 原样交给浏览器，把 `credential.toJSON()` 原样提交。
- 校验失败的具体原因只记日志，不返回给客户端。
- 登录的两个接口挂着更严的那条限流规则（见[限流](../限流/01-按IP限流.md)）。
- `passkey.rp_id` 是凭证绑定的域名，上线后改它会让已注册的 passkey 全部失效。`passkey.origins` 是允许发起注册和登录的页面。`passkey` 配置不合法时 server 拒绝启动。

## 2. 数据模型与代码入口

| 表 / 模块 | 位置 | 说明 |
| --- | --- | --- |
| `passkeys` 表 | `migrations/002_passkeys.sql` | `credential_id` 唯一，是登录时的查找键；`credential`（JSONB）存公钥、计数器和标志；用户删除时级联删除 |
| Redis `auth:challenge:<种类>:<挑战 ID>` | `internal/domain/auth/cache.go`、`internal/domain/passkey/cache.go` | 种类是 `passkey_register` 和 `passkey_login`，与钱包登录共用一个存储 |
| 领域定义 | `internal/domain/passkey/` | 实体、repository 接口 |
| 注册与登录的编排 | `internal/application/passkey/usecase.go` | |
| 数据访问 | `internal/infrastructure/persistence/postgres/passkey_repository.go`、`sqlc/queries/passkey.sql` | |
| HTTP 入口 | `internal/transport/http/handler/passkey_handler.go`、`router/passkey_routes.go` | |
| 配置 | `config/config.yaml` 的 `passkey` 段 | `rp_id`、`origins` 必须与前端的域名一致 |
| 测试 | `internal/application/passkey/usecase_test.go` | 用测试文件里的软件认证器走完整的注册和登录，不 mock WebAuthn 库 |

## 3. 待办与进度

现在没有排期的待办。

## 4. 关键决策

从已有文档迁来，当初定下的日期没有记录。

| 日期 | 决定 | 为什么，以及为什么不选另一种 |
| --- | --- | --- |
| 未记录 | Passkey 只是已有账号的附加登录方式，不是注册方式 | 未记录 |
| 未记录 | 校验失败的原因只记日志，不返回给客户端 | 未记录 |

## 5. 变更史

迁移之前的变更没有记录。

| 日期 | 语义上变了什么 |
| --- | --- |
