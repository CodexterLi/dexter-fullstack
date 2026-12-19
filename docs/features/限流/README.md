# 限流

按客户端 IP 限制请求的频率。对应 `internal/transport/http/middleware/rate_limit.go` 和 `internal/infrastructure/persistence/redisstore/rate_limiter.go`。

## 篇目

| 篇 | 内容 | 状态 |
| --- | --- | --- |
| [01-按IP限流](01-按IP限流.md) | 两条规则、超限怎么回答、Redis 出故障时怎么办、客户端 IP 从哪来 | ✅ 已上线 |
