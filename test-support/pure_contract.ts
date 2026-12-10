import { isAbsolute, relative, sep } from "node:path";

export const STATEFUL_SUFFIX = ".stateful.test.ts";

export type BreachKind = "process" | "network" | "filesystem" | "environment";

export interface Breach {
  readonly kind: BreachKind;
  readonly detail: string;
}

const ACTIONS: Readonly<Record<BreachKind, string>> = {
  process: "started a process",
  network: "used the network",
  filesystem: "wrote outside a temporary directory",
  environment: "changed the environment",
};

const ADVICE = `Rename the file to *${STATEFUL_SUFFIX}, or extract the logic it checks into a function a pure test can call.`;

export class PureContractViolation extends Error {
  readonly breaches: readonly Breach[];

  constructor(breaches: readonly Breach[]) {
    const described = breaches.map((breach) => `${ACTIONS[breach.kind]} (${breach.detail})`);
    super(`A pure test (its file is not *${STATEFUL_SUFFIX}) ${described.join(", ")}. ${ADVICE}`);
    this.name = "PureContractViolation";
    this.breaches = breaches;
  }
}

export function isInsideDirectory(path: string, directory: string): boolean {
  const fromDirectory = relative(directory, path);
  return (
    fromDirectory !== ".." && !fromDirectory.startsWith(`..${sep}`) && !isAbsolute(fromDirectory)
  );
}
