# Example

The **example** domain, which is also the template for new business domains: copy the whole directory, rename it, then delete what you don't need. Once the real business work starts, delete it along with the files listed below.

## Structure

- `components/` — `ExampleView` (the example page), and its three cards: `HealthCard` (backend health check), `CounterCard` (Zustand persistence), `ApiBaseCard` (clipboard + toast).
- `hooks/` — `useHealthStatus`: combines the shared `useHealth` query with this domain's display rules into the state the card needs.
- `utils.ts` — pure logic: query result → `HealthStatus` (503 means some dependencies are unavailable, any other failure means unreachable), dependencies sorted by name; unit tests in `utils.test.ts`.
- `index.ts` — public entry point; import it through `@/features/example`.

## Delete Together with the Example

- `src/app/routes/example.tsx` and the `example` route in `src/app/router.tsx`, the navigation item in `src/components/layout/top-bar.tsx`
- `src/store/use-example-counter.ts`
- The `example` strings in `src/core/i18n/locales/*`, and the link to `/example` in `src/features/home`
- When the health check is no longer needed: `src/services/health.ts`, `src/hooks/queries/use-health.ts`, `src/types/health.ts`

## Conventions

- Data comes only from the query hooks in `@/hooks` (`useHealth`); components don't call `@/services` directly.
- The response format of `GET /health`: `{"status": "ok" | "degraded", "checks": {...}}`, where `checks` says whether each dependency is reachable; HTTP 503 when a dependency fails.
