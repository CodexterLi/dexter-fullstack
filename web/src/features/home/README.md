# Home

The **home page** domain: introduces the tech stack the project comes with and links to the example page. When the business work starts, turn it into your own home page.

## Structure

- `components/` — `WelcomeView` (the home page content).
- `index.ts` — public entry point; import it through `@/features/home`.

## Conventions

- The home page loads with the main bundle (it is not lazy-loaded in `src/app/router.tsx`), so keep it light; put heavy content in lazy-loaded routes.
- It doesn't import other features: the example page is reached only through the route link `/example`, so the whole `example` domain stays in the lazy-loaded chunk.
