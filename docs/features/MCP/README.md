# MCP

给 AI agent 的 Model Context Protocol 端点、它的工具，以及用户把访问权授给客户端的 OAuth 授权。对应 `internal/transport/mcp`、`internal/application/oauth` 和 `internal/domain/oauth`。

## 篇目

| 篇 | 内容 | 状态 |
| --- | --- | --- |
| [01-端点与工具](01-端点与工具.md) | `POST /mcp`、两种凭证、现有的工具 | ✅ 已上线 |
| [02-OAuth授权](02-OAuth授权.md) | server 作为 `/mcp` 的授权服务器：发现、同意页、令牌、客户端的识别 | ✅ 已上线 |
