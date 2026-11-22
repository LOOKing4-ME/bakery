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
      // Spec gates (SPEC-identity.md, SPEC-storefront.md, SPEC-bakery-admin.md, SPEC-custom-order.md, SPEC-notifications.md, SPEC-payments.md, SPEC-reviews.md, SPEC-platform-admin.md): each module stays at or above 85% (payments and platform-admin: 90%, they move money).
      thresholds: {
        "src/modules/identity/**": { lines: 85, statements: 85, functions: 85, branches: 85 },
        "src/modules/storefront/**": { lines: 85, statements: 85, functions: 85, branches: 85 },
        "src/modules/bakery-admin/**": { lines: 85, statements: 85, functions: 85, branches: 85 },
        "src/modules/custom-order/**": { lines: 85, statements: 85, functions: 85, branches: 85 },
        "src/modules/notifications/**": { lines: 85, statements: 85, functions: 85, branches: 85 },
        "src/modules/payments/**": { lines: 90, statements: 90, functions: 90, branches: 90 },
        "src/modules/reviews/**": { lines: 85, statements: 85, functions: 85, branches: 85 },
        "src/modules/platform-admin/**": { lines: 90, statements: 90, functions: 90, branches: 90 },
      },
    },
  },
});
