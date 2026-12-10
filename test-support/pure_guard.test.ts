import type { Breach } from "./pure_contract.js";
import { PureContractViolation } from "./pure_contract.js";
import { PureGuard } from "./pure_guard.js";

const BREACH: Breach = { kind: "network", detail: "net.connect" };

it("a guard that is not enabled allows every effect without inspecting it", () => {
  const guard = new PureGuard();
  const inspect = vi.fn<() => Breach>(() => BREACH);

  guard.forbid(inspect);

  expect(inspect).not.toHaveBeenCalled();
});

it("an enabled guard throws a violation for a breach and allows an effect without one", () => {
  const guard = new PureGuard();
  guard.enable();

  guard.forbid(() => undefined);

  expect(() => {
    guard.forbid(() => BREACH);
  }).toThrow(PureContractViolation);
});

it("taking the breaches returns them even when the code under test caught the throw", () => {
  const guard = new PureGuard();
  guard.enable();
  try {
    guard.forbid(() => BREACH);
  } catch {
    // The code under test swallows the violation; the guard still reports it.
  }

  expect(guard.takeBreaches()).toEqual([BREACH]);
  expect(guard.takeBreaches()).toEqual([]);
});

it("a disabled guard allows an effect again but keeps the breaches already recorded", () => {
  const guard = new PureGuard();
  guard.enable();
  try {
    guard.forbid(() => BREACH);
  } catch {
    // Recorded before the throw.
  }
  guard.disable();

  guard.forbid(() => BREACH);

  expect(guard.takeBreaches()).toEqual([BREACH]);
});
