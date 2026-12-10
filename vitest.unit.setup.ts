import { afterAll, afterEach } from "vitest";

import { installPureGuard } from "./test-support/node_effects.js";
import { PureContractViolation } from "./test-support/pure_contract.js";

// Every test in the unit project is pure; a test that needs a process, the network, a write outside
// a temporary directory, or an environment change belongs in the stateful project. The guard stays
// on for the whole file, so the file's top-level code and its beforeAll and afterAll hooks are held
// to the contract too; each test reports the breaches recorded since the previous one.
const guard = installPureGuard();
guard.enable();

afterEach(failOnBreaches);

afterAll(() => {
  guard.disable();
  failOnBreaches();
});

function failOnBreaches(): void {
  const breaches = guard.takeBreaches();
  if (breaches.length > 0) {
    throw new PureContractViolation(breaches);
  }
}
