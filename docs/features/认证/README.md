# 认证

用户怎么证明自己是谁，登录之后的会话和令牌怎么签发、续期、吊销。对应 `internal/application/session`（会话内核）、`internal/application/wallet`、`internal/application/passkey`，领域定义在 `internal/domain/auth` 和 `internal/domain/passkey`。

## 篇目

| 篇 | 内容 | 状态 |
| --- | --- | --- |
| [01-会话与令牌](01-会话与令牌.md) | 会话、JWT、续期、登出、签名密钥 | ✅ 已上线 |
| [02-钱包登录](02-钱包登录.md) | Sign-In with Ethereum：取待签消息、验签、首次登录自动建号 | ✅ 已上线 |
| [03-Passkey](03-Passkey.md) | WebAuthn：已有账号注册 passkey，之后用它直接登录 | ✅ 已上线 |
