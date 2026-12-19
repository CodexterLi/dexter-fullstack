# web（dexter-full 前端）

dexter-full 的前端：Vite + React + TypeScript 的纯客户端 SPA，是仓库里独立的 pnpm 项目。
只包含通用骨架：应用壳与路由、API 客户端、数据请求、状态、国际化、主题、代码质量工具和 nginx 镜像，不带业务代码。
后端是同仓库的 Go 服务，整体说明见 [`../README.md`](../README.md)。

## 技术栈

- **构建**：Vite 8 + React 19 + TypeScript（strict），React Compiler（Babel）
- **样式**：Tailwind CSS 4，shadcn 风格组件（Radix + cva），next-themes 明暗主题，Inter 字体
- **数据**：axios（`createRequest` 封装：命名转换、401 续期、错误归一）+ TanStack Query
- **状态与路由**：Zustand，React Router（按路由懒加载）
- **质量**：ESLint（含 React Hooks / React Compiler 规则）、Prettier、Vitest
- **包管理**：pnpm（版本由 `package.json` 的 `packageManager` 固定）

工程约定见 [`AGENTS.md`](AGENTS.md)，业务域的拆分规则见 [`src/features/README.md`](src/features/README.md)。

## 快速开始

在仓库根目录：

```bash
make install-web    # pnpm install
make dev            # Go server :8080（另开终端；先按根 README 起好 PostgreSQL / Redis）
make dev-web        # http://localhost:5173 ，局域网手机可直接访问
```

也可以直接在 `web/` 里用 `pnpm install`、`pnpm dev`。开发时 `/api`、`/health` 由 Vite 代理到 Go server，
浏览器视角是同源，登录 Cookie 才能生效。server 不在 `http://localhost:8080` 时：

```bash
DEV_API_PROXY_TARGET=http://localhost:18080 make dev-web
```

或者 `cp .env.example .env` 后改 `DEV_API_PROXY_TARGET`。没有后端也能跑起来，示例页的健康检查会显示「无法连接」。

## 常用命令

| 命令（在 `web/` 下）                | 用途                                           | 根目录等价命令   |
| ----------------------------------- | ---------------------------------------------- | ---------------- |
| `pnpm dev`                          | 开发服务器                                     | `make dev-web`   |
| `pnpm build`                        | 类型检查 + 生产构建 → `dist/`                  | `make build-web` |
| `pnpm preview`                      | 本地预览 `dist/`                               |                  |
| `pnpm lint`                         | ESLint                                         | `make test-web`  |
| `pnpm typecheck`                    | TypeScript（`tsc -b`，覆盖应用代码与配置文件） | `make test-web`  |
| `pnpm test`                         | Vitest 单元测试（`src/**/*.test.ts`）          | `make test-web`  |
| `pnpm format` / `pnpm format:check` | Prettier 格式化 / 检查                         | `make test-web`  |
| `pnpm gen:api`                      | 从 `../docs/api/openapi.yaml` 生成接口类型     | `make gen-api`   |
| `pnpm gen:api:check`                | 检查生成的类型没有过期                         | `make test-web`  |

`web/Makefile` 提供同名快捷命令，`make check` 依次跑 lint、typecheck、test、生成类型检查和格式检查（即根目录的 `make test-web`）。
接口类型的来源和校验方式见 `AGENTS.md` 的 Module Boundaries 与 [`../docs/dev/02-改接口.md`](../docs/dev/02-改接口.md)。
`make upgrade` 把依赖升到最新版；TypeScript 固定在 6.x（`typescript-eslint` 还不支持 7），原因和解除方式见 `AGENTS.md`。

## 项目结构

```
web/
├── public/                 # 静态资源（favicon）
└── src/
    ├── app/                # 应用壳：providers + router、根布局、薄路由组件、globals.css
    ├── components/         # 业务中立：ui（设计系统）/ layout / common / provider
    ├── core/               # 应用级能力：i18n（中 / 英）
    ├── features/           # 业务域：home（首页）/ example（模板域，示例页）
    ├── hooks/              # 跨模块 hooks；queries/ 为 React Query 数据层
    ├── lib/                # 通用工具：api（axios 封装）、time、clipboard、cn
    ├── services/           # 业务 API：health
    ├── store/              # Zustand：示例计数器（持久化）
    ├── types/              # 跨模块类型：API 错误与请求选项、health；openapi.gen.ts（生成）+ contract.ts（契约校验）
    └── env.ts              # 浏览器可见的环境变量
```

## 页面

| 路由       | 内容                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `/`        | 首页：技术栈介绍与示例页入口（随主包加载）                                                             |
| `/example` | 示例页（懒加载）：后端健康检查（`GET /health`）、Zustand 持久化计数器、复制 API 基址（toast + 剪贴板） |

## 开始做业务

1. 改 `package.json` 的 `name`、`index.html` 的标题与描述、`src/core/i18n/locales/*` 里的 `appName`、`public/favicon.svg` 与 `BrandLogo`。
2. 改 `src/store/use-example-counter.ts` 等持久化 key 的前缀（`dexter-full.`）。
3. 复制 `src/features/example/` 开始第一个业务域，然后按它的 README 删掉示例。

## 部署

`Dockerfile` 两阶段构建（构建上下文是 `web/`）：Node 阶段在构建机原生平台上 `pnpm build`（产物与平台无关，构建 ARM64 镜像时不经 QEMU），
再由 nginx 托管 `dist/`（见 `nginx.conf`：`/assets/` 长缓存，其余路径回落 `index.html` 且不缓存）。

```bash
make docker-web     # 在仓库根目录执行，产出 localhost/dexter-full/web:local
```

生产是同域部署：`deploy/traefik` 把 `/api`、`/health` 转给 server、其余路径转给本镜像（`deploy/web`），`VITE_API_BASE_URL` 保持为空，
登录 Cookie 才能同源生效。确实要跨域部署时，在构建前设置 `VITE_API_BASE_URL`，并把前端的 origin 加进后端的 `cors.allowed_origins`。
