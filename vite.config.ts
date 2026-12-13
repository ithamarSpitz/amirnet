import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/amirnet/" : "/",
  plugins: [react()],
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    passWithNoTests: true,
    // PGlite databases take several seconds to start when agents run in parallel.
    testTimeout: 30000,
    hookTimeout: 30000,
    // Tests cover the Writing screen; production hides it unless VITE_SHOW_WRITING=true.
    env: { VITE_SHOW_WRITING: "true" },
  },
}));
