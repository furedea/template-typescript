import { afterEach, beforeEach } from "vitest";

import { installPureGuard } from "./test-support/node_effects.js";
import { PureContractViolation } from "./test-support/pure_contract.js";

// Every test in the unit project is pure; a test that needs a process, the network, a write outside
// a temporary directory, or an environment change belongs in the stateful project.
const guard = installPureGuard();

beforeEach(() => {
  guard.enable();
});

afterEach(() => {
  const breaches = guard.disable();
  if (breaches.length > 0) {
    throw new PureContractViolation(breaches);
  }
});
