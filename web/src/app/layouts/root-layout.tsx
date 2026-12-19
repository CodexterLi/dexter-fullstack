import { Outlet, ScrollRestoration } from "react-router";

import { TopBar } from "@/components/layout/top-bar";

/**
 * Root layout: sticky top bar plus a centered content column.
 * Layouts that combine several features are assembled here, because `components/` must not
 * import features.
 */
export function RootLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="pb-safe mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <ScrollRestoration />
    </div>
  );
}
