import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.mjs"],
    environment: "node",
    // Two tests run thousands of random cases, and reach the usual 5 s when the computer is busy.
    testTimeout: 20_000,
  },
});
