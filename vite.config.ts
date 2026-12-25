import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/amirnet/" : "/",
  plugins: [react()],
  build: {
    // Each country's content is one chunk, loaded on its own: Japan's is the largest
    // (about 537 kB, 117 kB gzip) and cannot shrink without splitting content that is
    // always used together. Everything else is far below this.
    chunkSizeWarningLimit: 600,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    setupFiles: ["src/test/setup.ts"],
    passWithNoTests: true,
    // PGlite databases take several seconds to start when agents run in parallel.
    testTimeout: 30000,
    hookTimeout: 30000,
    // Tests cover the Writing screen; production hides it unless VITE_SHOW_WRITING=true.
    env: { VITE_SHOW_WRITING: "true" },
  },
}));
