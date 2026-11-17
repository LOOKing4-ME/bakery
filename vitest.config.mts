import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    setupFiles: ["./test/setup.ts"],
    // Integration tests share one Postgres database; run files sequentially.
    fileParallelism: false,
    coverage: {
      provider: "v8",
      include: ["src/modules/**", "src/lib/**"],
      exclude: ["**/*.test.ts"],
    },
  },
});
