.PHONY: help \
        dev dev-worker dev-listener dev-web \
        run-server run-worker run-listener \
        build build-all clean \
        install-web build-web test-web gen-api docs-check \
        sqlc init-sql jwt-key new-domain test test-db fmt lint tidy install-tools \
        docker-server docker-worker docker-listener docker-web docker-all
.PHONY: contract-check style-check new-project check-new-project  # scaffold-only

# All binaries (the entry points under backend/cmd/)
BINS := server worker listener migrate

# Image names match CI: <registry>/<prefix>/<unit>:<tag>. The local default is localhost/dexter-full/<unit>:local,
# which works directly with the compose files in deploy/<unit>: ECR_REGISTRY=localhost IMAGE_TAG=local docker compose up -d
IMAGE_REGISTRY ?= localhost
IMAGE_PREFIX ?= dexter-full
IMAGE_TAG ?= local

help:
	@echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
	@echo "  dexter-full full-stack project commands (backend/ Go + web/ frontend)"
	@echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
	@echo ""
	@echo "🚀 Development (hot reload, needs air):"
	@echo "  make dev            - Start the server (:8080)"
	@echo "  make dev-worker     - Start the worker (scheduled jobs)"
	@echo "  make dev-listener   - Start the listener (on-chain listener)"
	@echo "  make dev-web        - Start the frontend (Vite, :5173, /api proxied to DEV_API_PROXY_TARGET, default :8080)"
	@echo ""
	@echo "▶️  Run directly (no hot reload):"
	@echo "  make run-server / run-worker / run-listener"
	@echo ""
	@echo "🏗️  Build:"
	@echo "  make build-all      - Build all binaries into backend/bin/"
	@echo "  make build BIN=server - Build one binary"
	@echo ""
	@echo "🌐 Frontend (web/, pnpm):"
	@echo "  make install-web    - Install the frontend dependencies"
	@echo "  make build-web      - Type-check and build into web/dist"
	@echo "  make test-web       - Frontend lint + typecheck + test + format check + stale generated types check"
	@echo "  make gen-api        - Regenerate the frontend types after changing docs/api/openapi.yaml"
	@echo ""
	@echo "🧪 Tools:"
	@echo "  make sqlc           - Generate the sqlc data access code"
	@echo "  make new-domain <name> [plural] - Generate the skeleton of a business domain (e.g. make new-domain order)"
	@echo "  make new-project NAME=shop DIR=../shop [MODULE=github.com/you/shop] - Create a new project from this scaffold"  # scaffold-only
	@echo "  make check-new-project - Create a new project in a temporary directory and check it carries no trace of the scaffold"  # scaffold-only
	@echo "  make init-sql       - Run migrations/*.sql to initialize the database (implemented in Go)"
	@echo "  make jwt-key        - Generate a token signing key (Ed25519) and print it with its public key and single-line form"
	@echo "  make test / fmt / lint / tidy (Go code only; for the frontend use make test-web)"
	@echo "  make test-db        - Start a throwaway PostgreSQL container and run the tests that need a real database (repositories, transactions, startup)"
	@echo "  make contract-check - Compare docs/api/contract.yaml with the copies in the four other repositories in sibling directories"  # scaffold-only
	@echo "  make style-check    - Compare the two code style guide files shared with dexter-go (the master copy is in dexter-go)"  # scaffold-only
	@echo "  make docs-check     - Check docs/ against the code (uses the dx-docs skill's checker, skipped when it is not installed; make lint runs it too)"
	@echo "  make install-tools  - Install air / sqlc / golangci-lint"
	@echo ""
	@echo "🐳 Docker:"
	@echo "  make docker-server / docker-worker / docker-listener - Build a Go image (backend/cmd/<bin>/Dockerfile)"
	@echo "  make docker-web     - Build the frontend image (web/Dockerfile, served by nginx)"
	@echo "  make docker-all     - Build all images"
	@echo "  Deployment units are in deploy/<unit> (traefik / server / worker / listener / web / postgres / redis)"

#━━━━━━━━━━━━━ Development ━━━━━━━━━━━━━
dev:
	@cd backend && ~/go/bin/air -c .air/server.toml

dev-worker:
	@cd backend && ~/go/bin/air -c .air/worker.toml

dev-listener:
	@cd backend && ~/go/bin/air -c .air/listener.toml

# Frontend dev server. When the server is not on :8080: DEV_API_PROXY_TARGET=http://localhost:18080 make dev-web
dev-web:
	@pnpm --dir web dev

#━━━━━━━━━━━━━ Run directly ━━━━━━━━━━━━━
run-server:
	@cd backend && go run ./cmd/server -config config/config.yaml

run-worker:
	@cd backend && go run ./cmd/worker -config config/config.worker.yaml

run-listener:
	@cd backend && go run ./cmd/listener -config config/config.listener.yaml

#━━━━━━━━━━━━━ Build ━━━━━━━━━━━━━
build:
ifdef BIN
	@echo "📦 Building $(BIN)..."
	@mkdir -p backend/bin
	@cd backend && go build -o bin/$(BIN) ./cmd/$(BIN)
	@echo "✅ backend/bin/$(BIN)"
else
	@echo "Usage: make build BIN=server|worker|listener|migrate"
endif

build-all:
	@echo "📦 Building all binaries..."
	@mkdir -p backend/bin
	@cd backend && for b in $(BINS); do echo "  → $$b"; go build -o bin/$$b ./cmd/$$b || exit 1; done
	@echo "✅ All done → backend/bin/"

clean:
	@rm -rf backend/bin/ backend/tmp/ web/dist/
	@echo "✅ Cleaned backend/bin/ backend/tmp/ web/dist/"

#━━━━━━━━━━━━━ Frontend ━━━━━━━━━━━━━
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

#━━━━━━━━━━━━━ Tools ━━━━━━━━━━━━━
sqlc:
	@echo "🗄️  Generating the sqlc data access code..."
	@cd backend && ~/go/bin/sqlc generate
	@echo "✅ sqlc code generated"

# Generates a business domain: migration, sqlc queries, repository,
# application service, DTOs, handler, routes, tests and the OpenAPI entries
# (backend/cmd/newdomain). The words after the target are its arguments; they are
# turned into no-op targets only for this command, so a mistyped target
# still fails everywhere else.
ifeq (new-domain,$(firstword $(MAKECMDGOALS)))
NEW_DOMAIN_ARGS := $(wordlist 2,$(words $(MAKECMDGOALS)),$(MAKECMDGOALS))
$(eval $(NEW_DOMAIN_ARGS):;@:)
endif
new-domain:
	@cd backend && go run ./cmd/newdomain $(NEW_DOMAIN_ARGS)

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
	@cd backend && go run ./cmd/migrate -config config/config.yaml -dir ../migrations

# Prints a new Ed25519 token signing key (PEM on stdout; public key, key ID and the
# single-line form for JWT_PRIVATE_KEY on stderr). Write to a file: cd backend && go run ./cmd/jwtkey -out <file>
jwt-key:
	@cd backend && go run ./cmd/jwtkey -one-line

test:
	@cd backend && go test ./...

# The repositories and the transaction manager are tested against a real
# PostgreSQL: a throwaway container, removed afterwards. `make test` skips
# these tests unless TEST_DATABASE_URL points at a server.
test-db:
	@./scripts/test-db.sh

fmt:
	@cd backend && go fmt ./...
	@cd backend && ~/go/bin/golangci-lint fmt ./...

lint:
	@cd backend && ~/go/bin/golangci-lint fmt --diff ./...
	@cd backend && ~/go/bin/golangci-lint run ./...
	@$(MAKE) --no-print-directory docs-check
	@$(MAKE) --no-print-directory check-new-project  # scaffold-only
	@$(MAKE) --no-print-directory style-check  # scaffold-only

tidy:
	@cd backend && go mod tidy

install-tools:
	@go install github.com/air-verse/air@latest
	@go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest
	@go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@latest
	@echo "✅ Tools installed"

#━━━━━━━━━━━━━ Docker ━━━━━━━━━━━━━
docker-server:
	@docker build -f backend/cmd/server/Dockerfile -t $(IMAGE_REGISTRY)/$(IMAGE_PREFIX)/server:$(IMAGE_TAG) backend

docker-worker:
	@docker build -f backend/cmd/worker/Dockerfile -t $(IMAGE_REGISTRY)/$(IMAGE_PREFIX)/worker:$(IMAGE_TAG) backend

docker-listener:
	@docker build -f backend/cmd/listener/Dockerfile -t $(IMAGE_REGISTRY)/$(IMAGE_PREFIX)/listener:$(IMAGE_TAG) backend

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
