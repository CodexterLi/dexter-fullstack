# migrations/seed/

预留给运行所必需、且适合用 SQL 表达的系统种子数据。当前 schema 不依赖任何内置数据，因此暂无 SQL 文件。

`make init-sql` 不会执行本目录；需要时在 schema 初始化后显式执行，例如：

```bash
docker compose exec -T postgres psql -U postgres -d dexter_full -v ON_ERROR_STOP=1 < migrations/seed/001_description.sql
```

收录标准：所有环境都需要、不依赖部署环境或真实用户、可幂等重复执行（`ON CONFLICT ...`）、不含任何敏感值。
示例用户、测试钱包、演示 API Key、线上数据修复都不属于这里（后者放 `../upgrades/`）。
