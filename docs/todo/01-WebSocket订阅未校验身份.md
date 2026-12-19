# 01 · WebSocket订阅未校验身份

> 状态：⏸ 搁置（决定的日期未记录）

## 什么问题

`GET /ws?user_id=<id>` 只读查询参数里的 `user_id`，就把连接挂到这个用户的通知频道上，不校验连接的人是不是这个用户（`internal/transport/websocket/handler.go`）。握手在 server 的 `http.ServeMux` 上直接处理，不经过 Gin，所以登录认证的中间件管不到它；握手时接受任何来源（`OriginPatterns: ["*"]`）。

后果：任何能连到 `/ws` 的人，填别人的用户 ID 就能收到发给那个用户的通知。

## 什么时候必须回来处理

下面两件事里先到的那一件之前：

- 在 `deploy/traefik/dynamic.yaml` 里把 `/ws` 对外路由；
- 第一条真实的通知开始发布。

## 为什么现在可以不管

- `deploy/traefik/dynamic.yaml` 默认不把 `/ws` 转给 server，公网连不到它。
- 现在没有代码发通知：通知的管道已经装好，但没有发布方（[architecture.md](../architecture.md#跨进程通知) 第 6 节）。

## 真要做有哪些选项

已有文档只写了「上线前必须补齐」，没有写怎么补。下面两个选项是整理这份文档时列的，还没有评估过。

| 选项 | 做法 | 代价 |
| --- | --- | --- |
| 握手时验登录态 | 握手请求在同源部署下会带上 `access_token` Cookie：验它，用户 ID 取自通过认证的会话，不再读 `user_id` 参数；同时把接受的来源收紧到 `cors.allowed_origins` | 只适用于拿得到 Cookie 的浏览器客户端 |
| 一次性票据 | 客户端先带登录态调一个接口换一张短时、只能用一次的票据，握手时带上它 | 多一个接口和一种存在 Redis 里的状态；跨源或非浏览器的客户端也能用 |
