# Features

按**业务域**组织的功能模块。每个子目录拥有该域的视图、hooks、纯逻辑，并通过唯一的 `index.ts` barrel 对外暴露。

这份文档记录**拆解逻辑**——即"一段代码应该放哪"的判定规则。改动目录结构前先读这里。

## Domains

| 域         | 职责                                                                                   |
| ---------- | -------------------------------------------------------------------------------------- |
| `home/`    | 首页：技术栈介绍与示例页入口                                                           |
| `example/` | 模板域：示例页（健康检查、持久化状态、toast 与剪贴板）。复制它开始新域，做完业务后删掉 |

新增一个域 = 复制 `example/` 的形状，并在上表登记。

## Structure

```
features/<domain>/
  components/   # 该域的视图组件（kebab-case）
  hooks/        # 仅该域使用的组合 hook（use-*.ts）
  utils.ts      # 该域的纯逻辑（可选），配 utils.test.ts
  index.ts      # 公共入口 —— 只从这里 re-export 对外的东西
  README.md     # 域内说明
```

对外一律通过 barrel 引入：

```ts
import { ExampleView } from "@/features/example";
```

域内文件之间用**相对路径**（`./` `../`）；跨域、跨共享层用 `@/` **绝对路径**。

## 拆解逻辑：一段代码放哪？

### 组件

- **业务无关、任意域可复用** → `@/components/*`（`ui` / `common` / `layout` / `provider`）。
- **只服务某个域** → `features/<域>/components/`。
- 判据：它一旦开始依赖具体业务数据 / 类型，就属于 feature，不许留在 `components/`。
- 需要把多个域拼在一起的布局（例如顶栏里的登录按钮）在 `src/app/` 组装。

### Hooks

- **组合 / 编排 hook**（为某个视图把多个查询 + 本地状态揉成一个，只服务本域）→ `features/<域>/hooks/`。例：`useHealthStatus`。
- **原始服务端状态 hook / 跨切面基础设施** → 共享的 `@/hooks/*`。
  - `@/hooks/queries/*` —— TanStack Query 数据层（`useHealth`…），共享 query key、跨域失效。
  - `@/hooks/use-now` —— 全局时钟。

### 其它共享层（都不拆进 feature）

`@/services`（接口）、`@/types`（跨域领域类型）、`@/lib`（基础设施）、`@/core`、`@/store`——保持共享。

## Rules

- 一个 feature **可以** import：`@/components/*`、`@/hooks`、`@/services`、`@/store`、`@/types`、`@/lib`、`@/core`、`@/env`。
- 一个 feature **不得** import 另一个 feature 的内部文件。两域要共享，把它上提到共享层。
- `@/components/*` 永远**不 import** `@/features/*`（依赖方向单向）。
