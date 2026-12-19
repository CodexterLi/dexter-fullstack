/**
 * Browser-visible configuration. VITE_-prefixed values are bundled into the client,
 * so never put secrets here. Dev-server-only variables (such as DEV_API_PROXY_TARGET)
 * are read in vite.config.ts.
 */
export const env = {
  /** Backend base URL used as the axios baseURL; empty = same origin (Vite proxies /api in dev). */
  VITE_API_BASE_URL: import.meta.env.VITE_API_BASE_URL ?? "",
};
