import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Only the sources. `dist` holds build output, and anything test-shaped that
    // ends up there is a stale duplicate of a suite that already ran.
    include: ["src/**/*.test.ts"],
  },
});
