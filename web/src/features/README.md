# Features

Feature modules organized by **business domain**. Each subdirectory owns its domain's views, hooks and pure logic, and exposes them through a single `index.ts` barrel.

This document records the **splitting logic**: the rules that decide "where a piece of code belongs". Read it before changing the directory structure.

## Domains

| Domain     | Responsibility                                                                                                                                                 |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `home/`    | Home page: an introduction to the tech stack and a link to the example page                                                                                    |
| `example/` | Template domain: the example page (health check, persisted state, toast and clipboard). Copy it to start a new domain; remove it once the business is in place |

Adding a domain = copying the shape of `example/` and registering it in the table above.

## Structure

```
features/<domain>/
  components/   # The domain's view components (kebab-case)
  hooks/        # Composite hooks used only by this domain (use-*.ts)
  utils.ts      # The domain's pure logic (optional), with utils.test.ts
  index.ts      # Public entry point: re-export what others use from here only
  README.md     # Notes on the domain
```

From outside, always import through the barrel:

```ts
import { ExampleView } from "@/features/example";
```

Files inside a domain import each other by **relative path** (`./` `../`); across domains and shared layers, use **absolute paths** with `@/`.

## Splitting Logic: Where Does a Piece of Code Go?

### Components

- **Unrelated to the business, reusable by any domain** → `@/components/*` (`ui` / `common` / `layout` / `provider`).
- **Serves only one domain** → `features/<domain>/components/`.
- The test: as soon as it depends on specific business data / types, it belongs to a feature and must not stay in `components/`.
- Layouts that put several domains together (such as a sign-in button in the top bar) are assembled in `src/app/`.

### Hooks

- **Composite / orchestration hooks** (combining several queries + local state into one for a view, serving only this domain) → `features/<domain>/hooks/`. Example: `useHealthStatus`.
- **Raw server state hooks / cross-cutting infrastructure** → the shared `@/hooks/*`.
  - `@/hooks/queries/*`: the TanStack Query data layer (`useHealth`…), with shared query keys and cross-domain invalidation.
  - `@/hooks/use-now`: the global clock.

### Other Shared Layers (Never Split into Features)

`@/services` (APIs), `@/types` (cross-domain types), `@/lib` (infrastructure), `@/core`, `@/store`: these stay shared.

## Rules

- A feature **may** import: `@/components/*`, `@/hooks`, `@/store`, `@/types`, `@/lib`, `@/core`, `@/env`; read server state through query hooks in `@/hooks` rather than calling `@/services` directly.
- A feature **must not** import another feature. When two domains need to share something, move it up into a shared layer.
- `@/components/*` **never imports** `@/features/*` (dependencies point one way).
