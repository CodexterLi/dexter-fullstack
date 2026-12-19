# web (dexter-full frontend)

The frontend of dexter-full: a client-only Vite + React + TypeScript SPA, a pnpm project of its own inside the repository.
It holds only the general skeleton: the app shell and routing, the API client, data fetching, state, i18n, themes, code quality tools and the nginx image, with no business code.
The backend is the Go service in the same repository; the overall description is in [`../README.md`](../README.md).

## Tech Stack

- **Build**: Vite 8 + React 19 + TypeScript (strict), React Compiler (Babel)
- **Styling**: Tailwind CSS 4, shadcn-style components (Radix + cva), next-themes light and dark themes, the Inter font
- **Data**: axios (wrapped in `createRequest`: name conversion, refresh on 401, normalized errors) + TanStack Query
- **State and routing**: Zustand, React Router (lazy loading by route)
- **Quality**: ESLint (with the React Hooks / React Compiler rules), Prettier, Vitest
- **Package manager**: pnpm (version pinned by `packageManager` in `package.json`)

The engineering conventions are in [`AGENTS.md`](AGENTS.md), and the rules for splitting business domains in [`src/features/README.md`](src/features/README.md).

## Quick Start

In the repository root:

```bash
make install-web    # pnpm install
make dev            # Go server :8080 (in another terminal; start PostgreSQL / Redis first as the root README describes)
make dev-web        # http://localhost:5173, reachable directly from phones on the LAN
```

You can also run `pnpm install` and `pnpm dev` directly in `web/`. In development Vite proxies `/api` and `/health` to the Go server,
so the browser sees one origin, which the login cookies need. When the server is not at `http://localhost:8080`:

```bash
DEV_API_PROXY_TARGET=http://localhost:18080 make dev-web
```

Or `cp .env.example .env` and change `DEV_API_PROXY_TARGET`. It runs without a backend too; the example page's health check then shows "Unreachable".

## Common Commands

| Command (in `web/`)                 | Purpose                                                   | Root equivalent  |
| ----------------------------------- | --------------------------------------------------------- | ---------------- |
| `pnpm dev`                          | Dev server                                                | `make dev-web`   |
| `pnpm build`                        | Type check + production build → `dist/`                   | `make build-web` |
| `pnpm preview`                      | Preview `dist/` locally                                   |                  |
| `pnpm lint`                         | ESLint                                                    | `make test-web`  |
| `pnpm typecheck`                    | TypeScript (`tsc -b`, covering app code and config files) | `make test-web`  |
| `pnpm test`                         | Vitest unit tests (`src/**/*.test.ts`)                    | `make test-web`  |
| `pnpm format` / `pnpm format:check` | Prettier format / check                                   | `make test-web`  |
| `pnpm gen:api`                      | Generate the API types from `../docs/api/openapi.yaml`    | `make gen-api`   |
| `pnpm gen:api:check`                | Check that the generated types are not stale              | `make test-web`  |

`web/Makefile` provides shortcuts with the same names; `make check` runs lint, typecheck, test, the generated types check and the format check in turn (the same as `make test-web` in the root).
Where the API types come from and how they are checked: Module Boundaries in `AGENTS.md`, and [`../docs/dev/02-改接口.md`](../docs/dev/02-改接口.md).
`make upgrade` upgrades the dependencies to their latest versions; TypeScript is held at 6.x (`typescript-eslint` doesn't support 7 yet); why, and how to lift it, is in `AGENTS.md`.

## Project Structure

```
web/
├── public/                 # Static assets (favicon)
└── src/
    ├── app/                # App shell: providers + router, root layout, thin route components, globals.css
    ├── components/         # Business-neutral: ui (design system) / layout / common / provider
    ├── core/               # App-level capabilities: i18n (Chinese / English)
    ├── features/           # Business domains: home (home page) / example (template domain, example page)
    ├── hooks/              # Hooks shared across modules; queries/ is the React Query data layer
    ├── lib/                # General utilities: api (axios wrapper), time, clipboard, cn
    ├── services/           # Business APIs: health
    ├── store/              # Zustand: example counter (persisted)
    ├── types/              # Shared types: API errors and request options, health; openapi.gen.ts (generated) + contract.ts (contract check)
    └── env.ts              # Browser-visible environment variables
```

## Pages

| Route      | Content                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`        | Home page: an introduction to the tech stack and a link to the example page (loads with the main bundle)                                    |
| `/example` | Example page (lazy-loaded): backend health check (`GET /health`), a persisted Zustand counter, copying the API base URL (toast + clipboard) |

## Starting on the Business

1. Change `name` in `package.json`, the title and description in `index.html`, `appName` in `src/core/i18n/locales/*`, `public/favicon.svg` and `BrandLogo`.
2. Change the prefix of persisted keys such as the one in `src/store/use-example-counter.ts` (`dexter-full.`).
3. Copy `src/features/example/` to start the first business domain, then remove the example as its README describes.

## Deployment

The `Dockerfile` builds in two stages (the build context is `web/`): a Node stage runs `pnpm build` on the build machine's native platform (the output is platform-independent, so building an ARM64 image doesn't go through QEMU),
then nginx serves `dist/` (see `nginx.conf`: long caching for `/assets/`, every other path falls back to `index.html` without caching).

```bash
make docker-web     # run in the repository root; produces localhost/dexter-full/web:local
```

Production runs on one domain: `deploy/traefik` sends `/api` and `/health` to the server and every other path to this image (`deploy/web`); `VITE_API_BASE_URL` stays empty
so that the login cookies work on the shared origin. When a cross-origin deployment is really needed, set `VITE_API_BASE_URL` before the build and add the frontend's origin to the backend's `cors.allowed_origins`.
