# dexter-full 代码规范

> 本规范是 dexter-full 的统一代码标准，管的是 **Go 后端**（仓库根目录）；
> 前端在 `web/`，规范见 [`web/AGENTS.md`](../../../web/AGENTS.md)，两边的边界见 1.6。
> 分层、错误、响应等约定与 `dexter-go` 保持一致，差异集中在第 1、2 章；第 4、5 章和第 10–12 章两边逐字节相同。 <!-- scaffold-only -->
> 这里是**单 module、多二进制、进程内共享**，没有服务拆分和 gRPC。
> 基础风格基于 [Google Go Style Guide](https://google.github.io/styleguide/go/) 和 [Uber Go Style Guide](https://github.com/uber-go/guide/blob/master/style.md)。
>
> **语言约定**：`docs/` 下的文档用中文（包括 `docs/api/openapi.yaml` 里的说明文字）；其他一律英文：代码注释（GoDoc、行内注释、TODO、SQL 注释和数据库对象注释、Makefile/YAML/shell 注释，以及 `web/` 里的 JSDoc / TSDoc）、Makefile、脚本、配置、`AGENTS.md`、`docs/` 以外的 README 和提交信息。根目录的 `README.md` 为英文，`README.zh-CN.md` 是它的中文镜像，两份保持同步。API 响应中的人类可读文案一律英文。例外：界面的中文文案（`web/src/core/i18n/locales/`）和从 `docs/api/` 生成的文件。
>
> 这条约定对脚手架和用它建出来的新项目都适用，已经确定，不用问。 <!-- scaffold-only -->
> <!-- project-only: 这条约定已经确定，不用问。 -->
>
> **规范与代码不一致时**：要么改代码，要么改本文，两者必须同步，不允许「文档一套、代码一套」。

## 分篇

规范按章分成几篇，章号和小节号在各篇之间连续：别处写「规范 3.8」「6.4」时，按下表找到它所在的那一篇。
第 4、5 章和第 10–12 章是与写法有关、和项目结构无关的部分，在 Go 的两个脚手架里逐字节相同（母本在 `dexter-go`，这里是副本，`make style-check` 比对）。 <!-- scaffold-only -->

| 章 | 所在的篇 |
| --- | --- |
| 1. 项目结构、2. 包拆分规范 | [01-项目结构与包拆分](01-项目结构与包拆分.md) |
| 3. 分层架构 | [02-分层架构](02-分层架构.md) |
| 4. 命名规范、5. 代码风格 | [03-命名与代码风格](03-命名与代码风格.md) |
| 6. HTTP 与 API 规范 | [04-HTTP与API](04-HTTP与API.md) |
| 7. 数据库与缓存、8. 日志规范、9. 配置规范 | [05-数据日志与配置](05-数据日志与配置.md) |
| 10. 注释规范、11. 测试规范、12. 性能 | [06-注释测试与性能](06-注释测试与性能.md) |
| 13. 工具链 | [07-工具链](07-工具链.md) |
| 14. 每次改动的检查清单、15. 参考 | 本篇 |

## 14. 每次改动的检查清单

提交前逐条确认（AI 编码助手每次改动后都要按此自查）：

1. **分层**：新代码放在 1.2 的正确目录；依赖方向符合 3.1，入站适配器没有直接持有 DB / Redis / repository 实现。
2. **命名**：包名、文件名、类型名、构造函数、import 别名符合第 4 章。
3. **导入**：三组，顺序为标准库 / 本项目 / 第三方。
4. **错误与响应**：错误被检查并包装；HTTP 出口走 `pkg/http/response`，业务错误走 `c.Error(err)`。
5. **配置与密钥**：没有硬编码地址、密钥；新增配置已同步到 YAML、部署配置和文档。
6. **生成文件**：改了 schema 或查询 → `make sqlc`；没有手改生成文件，也没有遗留过期的生成文件。
7. **注释**：导出符号有 GoDoc（语言按开头的语言约定），复杂流程有步骤注释。
8. **测试**：新逻辑有测试，修 bug 有回归测试。
9. **校验**：`make fmt`、`make lint`、`go build ./...`、`go test ./...` 全部通过；动了 `web/` 时再跑 `make test-web` 和 `make build-web`。
10. **前后端契约**：改了接口路径、字段、错误 reason、Cookie 或健康检查格式时，先改了 `docs/api/openapi.yaml`，后端同步测试通过，并已 `make gen-api`、同步 `web/`（见 1.6、6.4）。
11. **文档**：改动了架构、命令、目录或接口时，同步更新 `README.md` 与 `README.zh-CN.md`（英文、中文两份都要更新）、`AGENTS.md`、`docs/architecture.md` 和本文；前端约定变了同步 `web/AGENTS.md`。

## 15. 参考

- [Google Go Style Guide](https://google.github.io/styleguide/go/)
- [Uber Go Style Guide](https://github.com/uber-go/guide/blob/master/style.md)
- [Effective Go](https://go.dev/doc/effective_go)
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments)
- [Google API Design Guide — Errors](https://cloud.google.com/apis/design/errors)
