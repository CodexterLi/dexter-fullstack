# deploy/redis/

自建 Redis 的单机部署单元，与 `server/`、`worker/`、`listener/`、`web/`、`traefik/` 平级：独立 compose、独立启停、独立数据卷。
适用于不使用 ElastiCache 等托管缓存、直接在应用服务器上以 Docker 运行 Redis 的场景。
结构与 `dexter-go/deploy/redis` 一致。 <!-- scaffold-only -->

## 文件

| 文件 | 用途 |
| --- | --- |
| `docker-compose.yaml` | `redis:7-alpine` 容器、命名卷 `dexter-full-redis-data`、ACL 用户注入、健康检查、仅回环端口映射 |
| `redis.conf` | 持久化（RDB + AOF）、内存策略、网络参数；不含任何密钥 |
| `.env.example` | 密钥模板；服务器上手写为 `.env`，compose 启动时读取 |

## 首次部署

1. 确认 `dexter-full-network` 已存在（先启动 `deploy/traefik`，或手动 `docker network create dexter-full-network`）。
2. 在服务器的 `/srv/dexter-full/redis/` 下手写 `.env`（`.env.example` 被部署 rsync 排除，不会同步到服务器）：

   ```dotenv
   REDIS_USER=admin
   REDIS_PASSWORD=<strong-password>
   REDIS_PORT=6379
   ```

   密码中的 `$` 需写成 `$$`（compose 会做变量插值）。
3. 启动并等待健康检查通过：

   ```bash
   cd /srv/dexter-full/redis && docker compose up -d --wait
   ```

4. 把用户名和密码同步到 `deploy/server/config.yaml`、`deploy/worker/config.yaml`、`deploy/listener/config.yaml` 的 `redis.username` / `redis.password`
   （同网络内用服务名 `redis` 访问），然后按正常流程发布应用单元。

## 认证模型

- 使用 Redis 6+ ACL：内置 `default` 用户被关闭，`REDIS_USER` 拥有全部 key、频道和命令权限，对应各单元配置里的 `redis.username` / `redis.password`。
- 用户和密码通过 compose `command` 以 `--user ...` 指令注入，密钥只存在于 `.env`，`redis.conf` 可以安全提交到仓库。
- 健康检查用 `redis-cli --user $REDIS_USER ping`，密码来自容器环境变量 `REDISCLI_AUTH`，不出现在命令行里。

## 访问方式

| 来源 | 地址 | 说明 |
| --- | --- | --- |
| `server` / `worker` / `listener` 容器 | `redis:6379` | 同在 `dexter-full-network`，用 compose 服务名 |
| 服务器本机 | `127.0.0.1:6379` | 端口只绑定回环地址，不对公网暴露 |
| 开发机 | SSH 隧道 | `ssh -L 6379:127.0.0.1:6379 ec2-user@<host>` |

容器内交互式访问（密码自动取自 `REDISCLI_AUTH`）：

```bash
docker exec -it dexter-full-redis redis-cli --user admin
```

## 持久化与内存

- `redis.conf` 同时开启 RDB 快照和 AOF（`appendfsync everysec`），Redis Streams 中未消费的消息在重启后仍然保留。
- `maxmemory-policy noeviction` 且默认不设 `maxmemory`：Streams 和缓存 key 不应被静默淘汰。需要限制内存时，先评估机器规格并配好监控，
  再在 `redis.conf` 中打开 `maxmemory`。

## 日常运维

```bash
docker compose logs -f                                                      # 查看日志
docker exec dexter-full-redis redis-cli --user admin INFO persistence        # 查看持久化状态
docker exec dexter-full-redis redis-cli --user admin BGSAVE                  # 手动触发快照
docker run --rm -v dexter-full-redis-data:/data -v "$PWD":/backup alpine \
  tar czf /backup/redis-data.tgz -C /data .                                  # 备份数据卷
```

- 修改 `redis.conf` 后：`docker compose up -d --force-recreate`（配置以只读方式挂载，`CONFIG REWRITE` 不可用，属预期行为）。
- 轮换密码：改 `.env` 后 `docker compose up -d` 重建容器，再同步更新各单元的 `config.yaml`。

## 与 CI 的关系

- `.github/workflows/deploy.yml` 只把 `deploy/` rsync 到服务器（排除 `.env`、`.env.example`、`README.md`），不会启动或重启本目录的容器；
  `redis.conf` 的改动会被同步，但需要人工 `up -d --force-recreate` 才生效。
- 数据在命名卷 `dexter-full-redis-data` 中，不在本目录，rsync `--delete` 不会影响数据。
