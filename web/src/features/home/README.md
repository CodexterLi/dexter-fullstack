# Home

**首页**域：介绍项目自带的技术栈，并链接到示例页。开始做业务时直接改成自己的首页。

## Structure

- `components/` — `WelcomeView`（首页内容）。
- `index.ts` — 公共入口；通过 `@/features/home` 引入。

## Conventions

- 首页随主包加载（`src/app/router.tsx` 里不是懒加载），保持轻量；重的内容放到懒加载的路由里。
- 不 import 其它 feature：示例页只通过路由链接 `/example` 进入，这样 `example` 域整体留在懒加载 chunk 里。
