import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    // Component files opt into happy-dom via `// @vitest-environment happy-dom`.
    // Default node keeps auth/store unit tests cheap on low-RAM machines.
    environment: "node",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    css: false,
    exclude: ["node_modules", ".next"],
    pool: "forks",
    fileParallelism: false,
    maxWorkers: 1,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      "@ragscope/shared-types": path.resolve(
        __dirname,
        "../../packages/shared-types/src/index.ts"
      ),
    },
  },
});
