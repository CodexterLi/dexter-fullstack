# Shortcuts for working inside web/. The repository root Makefile wraps the common ones
# (make dev-web / install-web / build-web / test-web / docker-web).
install:
	pnpm install

dev:
	pnpm dev

build:
	pnpm build

lint:
	pnpm lint

typecheck:
	pnpm typecheck

test:
	pnpm test

format:
	pnpm format

gen-api:
	pnpm gen:api

check: lint typecheck test
	pnpm gen:api:check
	pnpm format:check

upgrade:
	pnpm update --latest
	pnpm update --latest --dev
