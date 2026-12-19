# deploy/postgres/

自建 PostgreSQL 的单机部署单元，与 `server/`、`worker/`、`listener/`、`web/`、`traefik/` 平级：独立 compose、独立启停、独立数据卷。
适用于不使用 RDS 等托管数据库、直接在应用服务器上以 Docker 运行数据库的场景。
结构与 `dexter-go/deploy/postgres` 一致。 <!-- scaffold-only -->

## 文件

| 文件 | 用途 |
| --- | --- |
| `docker-compose.yaml` | `postgres:latest` 容器、命名卷 `dexter-full-postgres-data`、健康检查、仅回环端口映射 |
| `.env.example` | 密钥模板；服务器上手写为 `.env`，compose 启动时读取 |
| `initdb/` | 挂载到 `/docker-entrypoint-initdb.d`，其中的 `*.sql` / `*.sh` 仅在数据卷为空时按文件名顺序执行一次 |

## 首次部署

1. 确认 `dexter-full-network` 已存在（先启动 `deploy/traefik`，或手动 `docker network create dexter-full-network`）。
2. 在服务器的 `/srv/dexter-full/postgres/` 下手写 `.env`（`.env.example` 被部署 rsync 排除，不会同步到服务器）：

   ```dotenv
   POSTGRES_USER=postgres
   POSTGRES_PASSWORD=<strong-password>
   POSTGRES_DB=dexter_full
   POSTGRES_PORT=5432
   ```

   密码中的 `$` 需写成 `$$`（compose 会做变量插值）。
3. 可选：把 `migrations/*.sql` 复制到 `initdb/`，首次启动时自动建表；也可以启动后再初始化（见下一节）。
4. 启动并等待健康检查通过：

   ```bash
   cd /srv/dexter-full/postgres && docker compose up -d --wait
   ```

5. 把密码同步到 `deploy/server/config.yaml`、`deploy/worker/config.yaml`、`deploy/listener/config.yaml` 的 `database.password`
   （同网络内用服务名 `postgres` 访问，`require_auth: "scram-sha-256"`），然后按正常流程发布应用单元。

## 初始化 schema

`initdb/` 只在数据卷为空时执行一次，之后放入的文件不会再跑。已运行的库用以下任一方式初始化：

```bash
# 在服务器上直接通过容器执行（不依赖本机 psql）；迁移文件可重复执行
for f in migrations/*.sql; do
  docker exec -i dexter-full-postgres psql -U postgres -d dexter_full -v ON_ERROR_STOP=1 < "$f"
done
```

```bash
# 本机通过 SSH 隧道 + make init-sql（cmd/migrate，按文件名顺序执行 migrations/*.sql）
ssh -L 5432:127.0.0.1:5432 ec2-user@<host>
DATABASE_PASSWORD=<password> DATABASE_REQUIRE_AUTH=scram-sha-256 make init-sql
```

迁移文件自带事务、可重复执行；已部署库的数据回填与修复走 `migrations/upgrades/`，见 `migrations/README.md`。

## 访问方式

| 来源 | 地址 | 说明 |
| --- | --- | --- |
| `server` / `worker` / `listener` 容器 | `postgres:5432` | 同在 `dexter-full-network`，用 compose 服务名 |
| 服务器本机 | `127.0.0.1:5432` | 端口只绑定回环地址，不对公网暴露 |
| 开发机 | SSH 隧道 | `ssh -L 5432:127.0.0.1:5432 ec2-user@<host>` |

容器内 `docker exec dexter-full-postgres psql -U postgres` 走 Unix socket，镜像默认对本地连接 `trust`，无需密码；
来自网络的连接一律 `scram-sha-256`。

## 日常运维

```bash
docker compose logs -f                                                                     # 查看日志
docker exec dexter-full-postgres pg_dump -U postgres -Fc dexter_full > dexter_full.dump     # 逻辑备份
docker exec -i dexter-full-postgres pg_restore -U postgres -d dexter_full --clean --if-exists < dexter_full.dump  # 恢复
```

需要按机器规格调参时，取消 compose 中 `command:` 注释块，用 `-c key=value` 覆盖服务器参数，`docker compose up -d` 后生效，不需要重新初始化。

## 版本与升级

- 镜像使用 `postgres:latest`（当前为 18.x）。PostgreSQL 数据目录不跨大版本兼容：`docker compose pull` 拉到新的大版本后，
  容器会因数据目录版本不匹配而无法启动。**升级大版本前先备份**，再用 `pg_dump`/`pg_restore` 或 `pg_upgrade` 迁移；
  小版本升级（如 18.6 → 18.7）直接 `pull` + `up -d`。
- 18+ 镜像把 `PGDATA` 放在 `/var/lib/postgresql/<major>/docker`，compose 因此把卷挂到父目录 `/var/lib/postgresql`。
  不要改回 `/var/lib/postgresql/data`，18+ 镜像会拒绝启动。
- `POSTGRES_INITDB_ARGS=--data-checksums` 只在首次初始化时生效。

## 与 CI 的关系

- `.github/workflows/deploy.yml` 只把 `deploy/` rsync 到服务器（排除 `.env`、`.env.example`、`README.md`），不会启动或重启本目录的容器；
  所有启停、升级由人工执行。
- 数据在命名卷 `dexter-full-postgres-data` 中，不在本目录，rsync `--delete` 不会影响数据。手动放进 `initdb/` 的文件会在下一次同步时被删除，
  但 `initdb/` 本来只在首次初始化时执行，无实际影响。
