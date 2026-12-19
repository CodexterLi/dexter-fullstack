# migrations/upgrades/

存放已部署数据库的一次性升级脚本：存量数据回填、约束切换、危险变更前置检查等。

新增脚本时在这里登记：

| 脚本 | 用途 |
| --- | --- |
| `20261124_add_passkeys.sql` | 给 passkey 登录上线之前初始化的库补 `passkeys` 表（内容与 `002_passkeys.sql` 相同，可重复执行） |
| `20261125_add_api_keys.sql` | 给 API Key 上线之前初始化的库补 `api_keys` 表（内容与 `003_api_keys.sql` 相同，可重复执行） |

## 与顶层 migrations 的边界

- 顶层 `NNN_description.sql` 描述空库初始化到当前结构所需的 schema，也是 sqlc 的输入。
- `upgrades/YYYYMMDD_description.sql` 只服务已经存在的数据，不会被 `make init-sql` 或 `make sqlc` 读取。
- schema 变化时不能只写 upgrade，必须同时保证顶层 migrations 能把空库初始化到当前结构。

## 脚本要求

- 命名 `YYYYMMDD_description.sql`，同日多个加两位序号（`20260812_01_...`）。
- 头部用英文写清 Purpose / Preconditions / Rollback / Validation。
- 默认 `BEGIN; ... COMMIT;`；尽量幂等；破坏性变更先检查存量数据，无法安全判断时 `RAISE EXCEPTION`。
- 大表回填评估锁、WAL、批次大小；不记录任何连接串、密码或真实用户信息。
- 新代码依赖新结构时，先升级数据库，再发布应用；在发布记录中登记每个环境的执行情况。
