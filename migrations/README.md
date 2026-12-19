# migrations/

本目录维护 PostgreSQL schema，是空库初始化（`make init-sql`）和 sqlc 生成（`make sqlc`）的 schema 来源。

## 目录职责

| 路径 | 用途 | 自动执行 |
| --- | --- | --- |
| `NNN_description.sql` | 按编号排列的 schema SQL，供初始化和 sqlc 读取 | `make init-sql` |
| `seed/` | 可选的系统种子数据 | 否 |
| `upgrades/` | 已部署数据库的一次性升级、回填或修复脚本 | 否 |

`cmd/migrate`（`make init-sql`）只读取本目录顶层的 `*.sql`，按文件名字典序执行，
不会递归执行 `seed/` 或 `upgrades/`；`sqlc.yaml` 同样只读取顶层 SQL。

## 当前 schema

| 文件 | 对象 | 说明 |
| --- | --- | --- |
| `001_init.sql` | `users`、`update_updated_at_column()` | 钱包用户以及更新时间触发器 |
| `002_passkeys.sql` | `passkeys` | 用户注册的 passkey（WebAuthn 凭证） |
| `003_api_keys.sql` | `api_keys` | 用户创建的 API Key（程序访问用的凭证） |

- `users.id` 使用应用层生成的 UUIDv7（`UUID` 类型）。
- `users.wallet_address` 是钱包用户的唯一标识（小写存储）。
- `passkeys.credential_id` 是 WebAuthn 凭证 ID（唯一，登录时按它查）；`passkeys.credential` 是凭证记录（公钥、签名计数器、标志位）的 JSON，
  由应用层整体读写，数据库不解析。用户删除时级联删除。
- `api_keys.key` 是公开的 key 标识（唯一，`dk_` 前缀）；secret 只存 bcrypt 哈希（`secret_hash`），明文只在创建时返回一次。用户删除时级联删除。

## 初始化数据库

```bash
make init-sql                                   # 使用 config/config.yaml 的 database 段
DATABASE_HOST=db.internal DATABASE_PASSWORD=... make init-sql   # 环境变量覆盖
```

本仓库的迁移文件**自带 `BEGIN; ... COMMIT;` 且可重复执行**（`IF NOT EXISTS`、`CREATE OR REPLACE`），
所以对同一个库重复执行 `make init-sql` 是安全的。但它不是带版本记录的迁移工具：
对已部署数据库的结构变更与数据回填，请走 `upgrades/`。

## 修改 schema

1. 新增下一个 `NNN_description.sql`（三位零填充编号，英文下划线描述），保持事务包裹与可重复执行。
2. 为表和非显然字段补充英文 `COMMENT ON TABLE` / `COMMENT ON COLUMN`（会进入 sqlc 生成代码的注释）。
3. 同步修改 `internal/infrastructure/persistence/sqlc/queries/` 下的查询。
4. 运行 `make sqlc`，再运行 `make fmt`、`make lint` 和 `make test`。
5. 如果数据库已经部署，另外准备 `upgrades/` 脚本并按发布流程人工执行。

不要只修改 sqlc 生成文件；`queries/*.sql` 和本目录的 schema SQL 才是生成输入。

## SQL 约定

- SQL 注释和数据库对象注释的语言跟代码注释的语言约定（见代码规范开头）；Markdown 文档使用中文。
- 表名、列名和索引名使用 `snake_case`；主键默认使用应用层生成的 UUIDv7（`UUID` 类型，标准库 `uuid.NewV7()`）。
- 时间字段使用 `TIMESTAMPTZ`，创建时间默认 `NOW()`；金额禁止使用浮点类型。
- 外键删除策略必须显式选择 `CASCADE`、`RESTRICT` 或 `SET NULL`。
- 唯一性和业务约束尽量交给 PostgreSQL 保证，不只依赖应用层校验。
- 密码、API Secret、私钥和 token 不得以明文进入 schema、seed 或升级脚本。
