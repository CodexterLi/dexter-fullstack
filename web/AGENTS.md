# Project Agent Guide — web (dexter-full frontend)

The frontend of dexter-full: a client-only Vite + React + TypeScript SPA, a pnpm project of its own inside the repository (all frontend code is in `web/`).
The backend is the Go service in the same repository (`../`, its rules are in `../AGENTS.md` and `../docs/dev/01-代码规范/`); the two sides connect through the conventions below.
To change any of these conventions, change the frontend and the backend together in the same change:

- The API is at `/api/v1/*`, JSON fields are snake_case, and entity IDs are UUID strings.
- The login state is kept in HttpOnly cookies (`access_token` / `refresh_token`); the refresh endpoint is `POST /api/v1/auth/refresh`.
- The error body is `{"error": {"code", "message", "status", "details"}}`, following Google's API error model: `code` is the HTTP status code, `status` is the canonical status name, and `details[].reason` is the stable name of the specific cause (defined in `../pkg/core/errors/codes.go`). Branch and translate on `reason`, not on `message`.
- The health check is `GET /health`, which returns `{"status": "ok" | "degraded", "checks": {...}}`, and 503 when a dependency is unavailable.
- CSRF is blocked by the backend based on where the request comes from; the frontend sends no token (see API Conventions).

## Structure

- Source code goes in `src/`; `public/` stays in the root of `web/`.
- `src/app/` is the app shell: `app.tsx` (providers + router), `router.tsx`, `layouts/`, `routes/` (thin route components that only parse parameters and compose features), `globals.css`.
- Source files import each other through `@/*`, an alias for `src/*` (keep `tsconfig.app.json`, `vite.config.ts` and `vitest.config.ts` consistent).
- Browser-visible environment variables are read only in `src/env.ts`, declared in `src/vite-env.d.ts`, and kept in sync with `.env.example`.

## Module Boundaries

- `src/lib/api/` holds only API infrastructure: the request client, interceptors, error normalization, name conversion.
- Business API calls go in `src/services/` (one file per backend resource, each exporting an `xxxService` object).
- Types shared across modules go in `src/types/`; types that belong to one domain stay next to that domain.
- The single source of truth for the API is `../docs/api/openapi.yaml`. `src/types/openapi.gen.ts` is generated from it by `pnpm gen:api` (never edit it by hand; it is excluded from ESLint / Prettier);
  every hand-written type that corresponds to a backend schema must be registered in `src/types/contract.ts`, which checks at compile time that it equals the generated type exactly once the keys are converted to camelCase.
- Constants shared with the backend (the API prefix, the health check path, authentication paths such as refresh, the common error reasons) live in `src/lib/api/contract.ts`; the request layer and the services refer to them from there instead of writing literals.
  `src/lib/api/contract.test.ts` reads `../docs/api/contract.yaml` and checks it item by item: the prefix matches `x-contract.api-prefix`, every path and method called is in the contract's `paths`,
  `ERROR_REASONS` matches `x-contract.errors.reasons`, and the contract's field names and pagination parameter names survive the name conversion unchanged. The server's own reasons (see the table at the top of `openapi.yaml`) are defined in the features that use them.
- `src/core/` holds app-level capabilities, currently i18n; wallets, configuration, notifications and the like go here later too.
- `src/lib/` holds reusable utilities unrelated to the business (`cn`, time formatting, clipboard).
- `src/hooks/` holds hooks shared across modules; the React Query request state wrappers go in `src/hooks/queries/`, with the query keys collected in `keys.ts`.
- Shared hooks are imported through the barrel (`@/hooks`); files inside `src/hooks/` import each other by relative path, not through the barrel.
- `src/store/` holds Zustand UI state shared across modules; server data lives in React Query and is not copied into the store.
- `src/features/` holds modules organized by business domain, see `src/features/README.md`.
- `src/components/` is unrelated to the business: `ui/` (design system), `layout/`, `common/`, `provider/`. Components never import features; when several domains have to be put together, assemble them in `src/app/`.

## Features

- Components and hooks that belong to one domain go in `src/features/<domain>/`.
- Every domain has the same shape: `components/`, `hooks/`, an optional `utils.ts` (with `utils.test.ts`), an `index.ts` barrel, `README.md`.
- Import a domain through its barrel (`@/features/<domain>`); features must not import other features, and `src/components/` never imports from `src/features/` (enforced by ESLint).
- A feature may import `@/components/*`, `@/lib`, `@/core`, `@/hooks`, `@/store`, `@/types`, `@/env`; read server state through query hooks in `@/hooks` rather than calling `@/services` directly.
- Whatever several domains need moves up into a shared layer.
- `src/features/example/` is the template domain: copy it, rename it, and once the real business is in place, remove it as its README describes.

## Naming

- File names are kebab-case (enforced by `src/lib/structure.test.ts`), e.g. `theme-toggle.tsx`, `use-health-status.ts`.
- React components are exported in PascalCase, e.g. `ThemeToggle`.
- TypeScript variables and functions are camelCase.
- Use snake_case only for external conventions: backend payloads, URL parameters, cookies or persisted data.

## API Conventions

- Backend payloads are converted only in the API layer: `request` converts camelCase ↔ snake_case automatically (request bodies, query parameters, response bodies).
- `request` sends cookies by default and no CSRF token: the backend blocks cross-origin write requests based on where they come from (`Sec-Fetch-Site` / `Origin`). Same-origin deployment (the default: in development Vite proxies `/api`, in production traefik routes by path) needs no configuration; when the SPA and the API are on different origins, the SPA's origin must be listed in the backend's `cors.allowed_origins`, or write requests get 403.
- On 401, `/api/v1/auth/refresh` is called once to refresh the session and the original request is replayed; concurrent 401s share one refresh. Sign-in, refresh and similar endpoints pass `skipAuthRefresh: true`.
- Every failure is normalized into `ApiErrorClass` (`detail` / `status` / `reason`). `reason` is the cause the backend gives (such as `USER_NOT_FOUND`; check it with `isApiErrorReason`; the common ones are `ERROR_REASONS` in `src/lib/api/contract.ts`); network-level failures have `status` 0 and no `reason`.
- Third-party APIs get an instance of their own: `createRequest(baseURL, { withCredentials: false, transformCase: false, refreshOnUnauthorized: false })`.
- Backend entity IDs are UUID strings typed `ApiId`, treated as opaque values: not converted to numbers and not used for sorting.
- Prices and amounts use `DecimalString` (a string); don't convert them to floats for calculations.
- React Query hooks don't go in `src/lib/api/`; they go in `src/hooks/queries/`.

## i18n

- Translations live in `src/core/i18n/locales/` (default zh-CN, plus en-US); `types.ts` defines the `Translations` structure, and both languages must have the same fields.
- All text shown to users goes through `useI18n().t`; messages with parameters are written as functions (e.g. `updatedAt: (time) => ...`).
- The language the user picked is stored in the `locale` cookie.

## Style

- Tailwind CSS 4 + shadcn-style components (Radix + cva); design tokens such as colors and radii are defined in `src/app/globals.css` (light in `:root`, dark in `.dark`).
- Themes use `next-themes` (the `class` strategy, following the system by default); new components use only tokens (`bg-card`, `text-muted-foreground`…), never hard-coded colors.
- Mobile first: layouts work at phone widths, and edge-to-edge areas handle the safe areas with `pt-safe` / `pb-safe`.

## Routing

- The home page loads with the main bundle; every other page is split by route with `lazy` in `router.tsx`; unknown paths go back to the home page.
- Features used by lazy-loaded pages must not be imported by the home page, or they end up in the main bundle (the `home` domain reaches `/example` only through a link).

## Comments & Docs

- Everything in `web/` is in English, including code comments (JSDoc / TSDoc) and Markdown files such as this one; only the documents under `../docs/` are in Chinese, and the Chinese UI strings live in `src/core/i18n/locales/` (see the language convention in the repository root `AGENTS.md`).

## Verification

- After a change, run `pnpm lint`, `pnpm typecheck` and `pnpm test`; after changing routes, aliases or configuration, run `pnpm build` too.
- Before committing, run `pnpm format` (or `pnpm format:check`).
- When the backend API changed (`../docs/api/openapi.yaml` has changes), run `pnpm gen:api` first (`make gen-api` in the root); `pnpm gen:api:check` checks that the generated file is not stale.
- From the repository root, `make test-web` (stale generated types check + lint + typecheck + test + format check) and `make build-web` run everything in one go.
- When the API conventions change (paths, fields, error codes, cookies), run the backend's checks too: see `../AGENTS.md`.
- `make upgrade` upgrades every dependency to its latest version, but TypeScript is held at 6.x by `pnpm.updateConfig.ignoreDependencies` in `package.json`: `typescript-eslint` doesn't support TypeScript 7 yet, and with it `pnpm lint` fails outright. Remove that setting once it does. After upgrading, run `make check` and `pnpm build`.
