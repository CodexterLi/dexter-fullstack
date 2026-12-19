/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend API base URL; empty means same origin. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
