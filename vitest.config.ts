import { defineConfig } from "vitest/config";

const TEST_DIRECTORIES = ["src", "test-support"];
const STATEFUL_TESTS = TEST_DIRECTORIES.map((directory) => `${directory}/**/*.stateful.test.ts`);

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: TEST_DIRECTORIES.flatMap((directory) => [
            `${directory}/**/*.test.ts`,
            `${directory}/**/*.spec.ts`,
          ]),
          exclude: STATEFUL_TESTS,
          setupFiles: ["vitest.setup.ts", "vitest.unit.setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "stateful",
          include: STATEFUL_TESTS,
          setupFiles: ["vitest.setup.ts"],
        },
      },
    ],
  },
});
