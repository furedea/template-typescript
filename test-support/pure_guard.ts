import { PureContractViolation, type Breach } from "./pure_contract.js";

export class PureGuard {
  readonly #breaches: Breach[] = [];
  #active = false;

  enable(): void {
    this.#active = true;
  }

  disable(): readonly Breach[] {
    this.#active = false;
    return this.#breaches.splice(0);
  }

  // Records the breach before throwing, so a test fails even when the code under test catches the
  // exception.
  forbid(inspect: () => Breach | undefined): void {
    if (!this.#active) {
      return;
    }
    const breach = inspect();
    if (breach === undefined) {
      return;
    }
    this.#breaches.push(breach);
    throw new PureContractViolation([breach]);
  }
}
