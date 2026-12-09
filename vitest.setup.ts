import { fc } from "@fast-check/vitest";

// Stryker selects tests by name, and @fast-check/vitest puts each run's random seed in the name of
// a property test, so a fixed seed under Stryker keeps those names identical across its runs.
if (process.env.STRYKER_MUTATOR_WORKER !== undefined) {
  fc.configureGlobal({ seed: 0 });
}
