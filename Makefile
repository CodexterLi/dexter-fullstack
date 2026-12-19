.PHONY: help \
        dev dev-worker dev-listener dev-web \
        run-server run-worker run-listener \
        build build-all clean \
        install-web build-web test-web gen-api docs-check \
        sqlc init-sql jwt-key new-domain test test-db fmt lint tidy install-tools \
        docker-server docker-worker docker-listener docker-web docker-all
.PHONY: contract-check style-check new-project check-new-project  # scaffold-only

# 所有二进制（cmd/ 下的入口）
BINS := server worker listener migrate

# 镜像命名与 CI 一致：<registry>/<prefix>/<unit>:<tag>。本地默认 localhost/dexter-full/<unit>:local，
# 可直接配合 deploy/<unit> 的 compose 使用：ECR_REGISTRY=localhost IMAGE_TAG=local docker compose up -d
IMAGE_REGISTRY ?= localhost
IMAGE_PREFIX ?= dexter-full
IMAGE_TAG ?= local

help:
	@echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
	@echo "  dexter-full 全栈项目命令（Go 后端 + web/ 前端）"
	@echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
	@echo ""
	@echo "🚀 开发（热重载，需 air）:"
	@echo "  make dev            - 启动 server（:8080）"
	@echo "  make dev-worker     - 启动 worker（定时任务）"
	@echo "  make dev-listener   - 启动 listener（链上监听）"
	@echo "  make dev-web        - 启动前端（Vite，:5173，/api 代理到 DEV_API_PROXY_TARGET，默认 :8080）"
	@echo ""
	@echo "▶️  直接运行（无热重载）:"
	@echo "  make run-server / run-worker / run-listener"
	@echo ""
	@echo "🏗️  编译:"
	@echo "  make build-all      - 编译全部二进制到 bin/"
	@echo "  make build BIN=server - 编译指定二进制"
	@echo ""
	@echo "🌐 前端（web/，pnpm）:"
	@echo "  make install-web    - 安装前端依赖"
	@echo "  make build-web      - 类型检查并构建到 web/dist"
	@echo "  make test-web       - 前端 lint + typecheck + test + 格式检查 + 生成类型是否过期"
	@echo "  make gen-api        - 改了 docs/api/openapi.yaml 后重新生成前端类型"
	@echo ""
	@echo "🧪 工具:"
	@echo "  make sqlc           - 生成 sqlc 数据访问代码"
	@echo "  make new-domain <名字> [复数] - 生成一个业务域的骨架（如 make new-domain order）"
	@echo "  make new-project NAME=shop DIR=../shop [MODULE=github.com/you/shop] - 从这个脚手架创建一个新项目"  # scaffold-only
	@echo "  make check-new-project - 在临时目录里建一个新项目，检查里面没有脚手架的痕迹"  # scaffold-only
	@echo "  make init-sql       - 执行 migrations/*.sql 初始化数据库（Go 实现）"
	@echo "  make jwt-key        - 生成一把令牌签名密钥（Ed25519），连同公钥和单行形式一起打印"
	@echo "  make test / fmt / lint / tidy（只管 Go 代码；前端用 make test-web）"
	@echo "  make test-db        - 起一个一次性的 PostgreSQL 容器，跑需要真实数据库的测试（repository、事务、启动）"
	@echo "  make contract-check - 比较 docs/api/contract.yaml 与同级目录下另外四个仓库的副本"  # scaffold-only
	@echo "  make style-check    - 比较和 dexter-go 共用的两篇代码规范（母本在 dexter-go）"  # scaffold-only
	@echo "  make docs-check     - 对着代码检查 docs/（用 dx-docs skill 的检查脚本，没装就跳过；make lint 也会跑）"
	@echo "  make install-tools  - 安装 air / sqlc / golangci-lint"
	@echo ""
	@echo "🐳 Docker:"
	@echo "  make docker-server / docker-worker / docker-listener - 构建 Go 镜像（cmd/<bin>/Dockerfile）"
	@echo "  make docker-web     - 构建前端镜像（web/Dockerfile，nginx 托管）"
	@echo "  make docker-all     - 构建全部镜像"
	@echo "  部署单元见 deploy/<unit>（traefik / server / worker / listener / web / postgres / redis）"

#━━━━━━━━━━━━━ 开发 ━━━━━━━━━━━━━
dev:
	@~/go/bin/air -c .air/server.toml

dev-worker:
	@~/go/bin/air -c .air/worker.toml

dev-listener:
	@~/go/bin/air -c .air/listener.toml

# Frontend dev server. When the server is not on :8080: DEV_API_PROXY_TARGET=http://localhost:18080 make dev-web
dev-web:
	@pnpm --dir web dev

#━━━━━━━━━━━━━ 直接运行 ━━━━━━━━━━━━━
run-server:
	@go run ./cmd/server -config config/config.yaml

run-worker:
	@go run ./cmd/worker -config config/config.worker.yaml

run-listener:
	@go run ./cmd/listener -config config/config.listener.yaml

#━━━━━━━━━━━━━ 编译 ━━━━━━━━━━━━━
build:
ifdef BIN
	@echo "📦 编译 $(BIN)..."
	@mkdir -p bin
	@go build -o bin/$(BIN) ./cmd/$(BIN)
	@echo "✅ bin/$(BIN)"
else
	@echo "用法: make build BIN=server|worker|listener|migrate"
endif

build-all:
	@echo "📦 编译全部二进制..."
	@mkdir -p bin
	@for b in $(BINS); do echo "  → $$b"; go build -o bin/$$b ./cmd/$$b || exit 1; done
	@echo "✅ 全部完成 → bin/"

clean:
	@rm -rf bin/ tmp/ web/dist/
	@echo "✅ 已清理 bin/ tmp/ web/dist/"

#━━━━━━━━━━━━━ 前端 ━━━━━━━━━━━━━
install-web:
	@pnpm --dir web install

build-web:
	@pnpm --dir web build

test-web:
	@pnpm --dir web gen:api:check
	@pnpm --dir web lint
	@pnpm --dir web typecheck
	@pnpm --dir web test
	@pnpm --dir web format:check

# Regenerates web/src/types/openapi.gen.ts from docs/api/openapi.yaml.
gen-api:
	@pnpm --dir web gen:api

# scaffold-only:begin
# Compares the code-standard chapters that the Go scaffolds share byte for byte (dexter-go holds
# the master, dexter-full a copy); absent siblings are skipped. make lint runs it too.
STYLE_SHARED := docs/dev/01-代码规范/03-命名与代码风格.md docs/dev/01-代码规范/06-注释测试与性能.md
style-check:
	@status=0; for repo in dexter-go dexter-full; do \
		[ -d "../$$repo/docs" ] || continue; \
		for f in $(STYLE_SHARED); do \
			cmp -s "$$f" "../$$repo/$$f" || { echo "❌ $$f differs from ../$$repo/$$f"; status=1; }; \
		done; \
	done; [ $$status -eq 0 ] && echo "✅ shared code-standard chapters match"; exit $$status
# scaffold-only:end

# scaffold-only:begin
# Compares docs/api/contract.yaml with the copies in sibling scaffold checkouts.
# The file must be byte-identical in every backend scaffold; absent siblings are skipped.
contract-check:
	@status=0; for repo in dexter-full dexter-go dexter-python dexter-vite dexter-frontend; do \
		f=../$$repo/docs/api/contract.yaml; \
		[ -f "$$f" ] || continue; \
		if cmp -s docs/api/contract.yaml "$$f"; then echo "✅ same as $$repo"; \
		else echo "❌ differs from $$f"; status=1; fi; \
	done; exit $$status
# scaffold-only:end

#━━━━━━━━━━━━━ 工具 ━━━━━━━━━━━━━
sqlc:
	@echo "🗄️  生成 sqlc 数据访问代码..."
	@~/go/bin/sqlc generate
	@echo "✅ sqlc 代码已生成"

# Generates a business domain: migration, sqlc queries, repository,
# application service, DTOs, handler, routes, tests and the OpenAPI entries
# (cmd/newdomain). The words after the target are its arguments; they are
# turned into no-op targets only for this command, so a mistyped target
# still fails everywhere else.
ifeq (new-domain,$(firstword $(MAKECMDGOALS)))
NEW_DOMAIN_ARGS := $(wordlist 2,$(words $(MAKECMDGOALS)),$(MAKECMDGOALS))
$(eval $(NEW_DOMAIN_ARGS):;@:)
endif
new-domain:
	@go run ./cmd/newdomain $(NEW_DOMAIN_ARGS)

# scaffold-only:begin
# Creates a new project from this scaffold in DIR: a copy of the working tree
# (nothing git ignores), renamed throughout, with a fresh git repository.
#   make new-project NAME=shop DIR=../shop [MODULE=github.com/you/shop] [TITLE="Shop"]
new-project:
	@test -f scripts/new_project.py || { echo "new-project runs in the scaffold; this project was created from it"; exit 1; }
	@python3 scripts/new_project.py --name "$(NAME)" --dir "$(DIR)" $(if $(MODULE),--module "$(MODULE)") $(if $(TITLE),--title "$(TITLE)")

# Creates a project in a temporary directory and fails if anything of the
# scaffold is left in it (scripts/new_project.py --check).
check-new-project:
	@python3 scripts/new_project.py --check
# scaffold-only:end

init-sql:
	@go run ./cmd/migrate -config config/config.yaml

# Prints a new Ed25519 token signing key (PEM on stdout; public key, key ID and the
# single-line form for JWT_PRIVATE_KEY on stderr). Write to a file: go run ./cmd/jwtkey -out <file>
jwt-key:
	@go run ./cmd/jwtkey -one-line

test:
	@go test ./...

# The repositories and the transaction manager are tested against a real
# PostgreSQL: a throwaway container, removed afterwards. `make test` skips
# these tests unless TEST_DATABASE_URL points at a server.
test-db:
	@./scripts/test-db.sh

fmt:
	@go fmt ./...
	@~/go/bin/golangci-lint fmt ./...

lint:
	@~/go/bin/golangci-lint run ./...
	@$(MAKE) --no-print-directory docs-check
	@$(MAKE) --no-print-directory check-new-project  # scaffold-only
	@$(MAKE) --no-print-directory style-check  # scaffold-only

tidy:
	@go mod tidy

install-tools:
	@go install github.com/air-verse/air@latest
	@go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest
	@go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@latest
	@echo "✅ 工具安装完成"

#━━━━━━━━━━━━━ Docker ━━━━━━━━━━━━━
docker-server:
	@docker build -f cmd/server/Dockerfile -t $(IMAGE_REGISTRY)/$(IMAGE_PREFIX)/server:$(IMAGE_TAG) .

docker-worker:
	@docker build -f cmd/worker/Dockerfile -t $(IMAGE_REGISTRY)/$(IMAGE_PREFIX)/worker:$(IMAGE_TAG) .

docker-listener:
	@docker build -f cmd/listener/Dockerfile -t $(IMAGE_REGISTRY)/$(IMAGE_PREFIX)/listener:$(IMAGE_TAG) .

# The web image builds from web/ (its own build context and web/.dockerignore).
docker-web:
	@docker build -f web/Dockerfile -t $(IMAGE_REGISTRY)/$(IMAGE_PREFIX)/web:$(IMAGE_TAG) web

docker-all: docker-server docker-worker docker-listener docker-web

# Checks docs/ against the code: the layout, paths that no longer exist, routes
# and business domains that have no document. It uses the checker of the
# dx-docs skill when that is installed for one of the agents, and is skipped
# otherwise, so a machine without the skill is not blocked.
DOCS_PY := $(firstword $(wildcard \
	$(HOME)/.claude/skills/dx-docs/scripts/docs.py \
	$(HOME)/.agents/skills/dx-docs/scripts/docs.py \
	$(HOME)/.gemini/config/skills/dx-docs/scripts/docs.py))

docs-check:
	@if [ -n "$(DOCS_PY)" ]; then python3 "$(DOCS_PY)" check --strict; \
	else echo "docs-check skipped: the dx-docs skill is not installed"; fi
