# Example

**示例**域，也是新业务域的模板：复制整个目录、改名，再把用不到的删掉。真正开始做业务后，连同下面列出的文件一起删除。

## Structure

- `components/` — `ExampleView`（示例页），以及它的三张卡片：`HealthCard`（后端健康检查）、`CounterCard`（Zustand 持久化）、`ApiBaseCard`（剪贴板 + toast）。
- `hooks/` — `useHealthStatus`：把共享的 `useHealth` 查询和本域的展示规则合成卡片需要的状态。
- `utils.ts` — 纯逻辑：查询结果 → `HealthStatus`（503 视为部分依赖不可用，其他失败视为无法连接）、依赖按名称排序；单测见 `utils.test.ts`。
- `index.ts` — 公共入口；通过 `@/features/example` 引入。

## 删除示例时一起删

- `src/app/routes/example.tsx` 与 `src/app/router.tsx` 里的 `example` 路由，`src/components/layout/top-bar.tsx` 里的导航项
- `src/store/use-example-counter.ts`
- `src/core/i18n/locales/*` 里的 `example` 文案，`src/features/home` 里指向 `/example` 的入口
- 不再需要健康检查时：`src/services/health.ts`、`src/hooks/queries/use-health.ts`、`src/types/health.ts`

## Conventions

- 数据只从 `@/hooks` 的查询 hook 取（`useHealth`），不在组件里直接调 `@/services`。
- `GET /health` 的响应格式：`{"status": "ok" | "degraded", "checks": {...}}`，`checks` 是各依赖是否可达；有依赖失败时 HTTP 503。
