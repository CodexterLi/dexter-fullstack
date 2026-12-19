import type { HealthStatus } from "@/types";

export interface Translations {
  // Locale meta
  locale: {
    localName: string;
  };

  // Common
  common: {
    appName: string;
    loading: string;
    retry: string;
    back: string;
    copy: string;
    copied: string;
    copyFailed: string;
    updatedAt: (time: string) => string;
    switchTheme: string;
    switchLanguage: string;
  };

  // Navigation
  nav: {
    home: string;
    example: string;
  };

  // Home
  home: {
    title: string;
    subtitle: string;
    stackTitle: string;
    stack: {
      build: string;
      ui: string;
      data: string;
      state: string;
      quality: string;
    };
    exampleEntry: string;
    exampleEntryDesc: string;
  };

  // Example feature (template: rename or delete with src/features/example)
  example: {
    title: string;
    description: string;
    health: {
      title: string;
      hint: string;
      status: Record<HealthStatus, string>;
      checks: string;
      refresh: string;
    };
    counter: {
      title: string;
      hint: string;
      increment: string;
      reset: string;
      resetDone: string;
    };
    apiBase: {
      title: string;
      sameOrigin: string;
    };
  };
}
