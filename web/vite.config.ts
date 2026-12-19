import path from "node:path";

import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  // Proxy /api and /health to the backend in development so the browser stays
  // same-origin and auth cookies keep working.
  const apiTarget = env.DEV_API_PROXY_TARGET || "http://localhost:8080";

  return {
    plugins: [
      react(),
      // Automatic memoization via React Compiler 1.0 (through Babel).
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
    ],
    resolve: {
      alias: { "@": path.resolve(import.meta.dirname, "src") },
    },
    server: {
      port: 5173,
      // Listen on the LAN so phones on the same network can open the dev server.
      host: true,
      proxy: {
        "/api": apiTarget,
        "/health": apiTarget,
      },
    },
  };
});
