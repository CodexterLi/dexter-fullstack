import type { Translations } from "./types";

export const enUS: Translations = {
  // Locale meta
  locale: {
    localName: "English",
  },

  // Common
  common: {
    appName: "Dexter Full",
    loading: "Loading...",
    retry: "Retry",
    back: "Back",
    copy: "Copy",
    copied: "Copied",
    copyFailed: "Copy failed",
    updatedAt: (time) => `Updated at ${time}`,
    switchTheme: "Switch theme",
    switchLanguage: "Switch language",
  },

  // Navigation
  nav: {
    home: "Home",
    example: "Example",
  },

  // Home
  home: {
    title: "Dexter Full",
    subtitle:
      "The frontend: Vite + React + TypeScript with routing, data fetching, state, i18n and theming wired up, served by the Go backend in the same repository.",
    stackTitle: "Stack",
    stack: {
      build: "Vite 8 + React 19 + TypeScript (strict), React Compiler",
      ui: "Tailwind CSS 4, shadcn-style components (Radix + cva), light and dark themes",
      data: "axios (createRequest wrapper) + TanStack Query",
      state: "Zustand, React Router (lazy routes)",
      quality: "ESLint, Prettier, Vitest, nginx image for deployment",
    },
    exampleEntry: "Open the example",
    exampleEntryDesc: "Backend health check, persisted Zustand state, toasts and clipboard",
  },

  // Example feature
  example: {
    title: "Example",
    description:
      "Shows how the layers fit together: services → hooks/queries → feature → route. Copy it to start a new domain.",
    health: {
      title: "Backend health",
      hint: "GET /health, refreshed every 30 seconds; Vite proxies it to DEV_API_PROXY_TARGET in development.",
      status: {
        checking: "Checking",
        ok: "Healthy",
        degraded: "Degraded",
        unreachable: "Unreachable",
      },
      checks: "Dependencies",
      refresh: "Refresh",
    },
    counter: {
      title: "Counter",
      hint: "Zustand + persist: the value survives a reload (localStorage).",
      increment: "Add one",
      reset: "Reset",
      resetDone: "Counter reset",
    },
    apiBase: {
      title: "API base URL",
      sameOrigin:
        "VITE_API_BASE_URL is empty: requests go to this origin, and Vite proxies /api in development.",
    },
  },
};
