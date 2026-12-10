import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { STATEFUL_SUFFIX } from "./pure_contract.js";

// Runs the unit project's setup against files that break the pure contract, in a child vitest: a
// breach fails the test that causes it, so it cannot be observed from a pure test.
type Placement = "test" | "beforeAll" | "top level";

interface Violation {
  readonly title: string;
  readonly breach: string;
  readonly body: string;
  readonly placement?: Placement;
}

interface Outcome {
  readonly status: string;
  readonly message: string;
}

const VIOLATIONS: readonly Violation[] = [
  {
    title: "starts a process with spawnSync",
    breach: "started a process",
    body: `cp.spawnSync(process.execPath, ["--version"]);`,
  },
  {
    title: "starts a process with execSync",
    breach: "started a process",
    body: `cp.execSync("node --version");`,
  },
  {
    title: "starts a process and catches the violation",
    breach: "started a process",
    body: `try { cp.spawnSync(process.execPath, ["--version"]); } catch { /* swallowed */ }`,
  },
  {
    title: "starts a process in beforeAll and catches the violation",
    breach: "started a process",
    body: `try { cp.spawnSync(process.execPath, ["--version"]); } catch { /* swallowed */ }`,
    placement: "beforeAll",
  },
  {
    title: "starts a process at the top level of the file and catches the violation",
    breach: "started a process",
    body: `try { cp.spawnSync(process.execPath, ["--version"]); } catch { /* swallowed */ }`,
    placement: "top level",
  },
  {
    title: "connects with net.connect",
    breach: "used the network",
    body: `net.connect(1, "127.0.0.1").on("error", () => {}).destroy();`,
  },
  {
    title: "requests with http.get",
    breach: "used the network",
    body: `http.get("http://127.0.0.1:1/").on("error", () => {}).destroy();`,
  },
  {
    title: "requests with fetch",
    breach: "used the network",
    body: `fetch("http://127.0.0.1:1/").catch(() => {});`,
  },
  {
    title: "queries DNS with dns.resolve4",
    breach: "used the network",
    body: `dns.resolve4("invalid.invalid", () => {});`,
  },
  {
    title: "queries DNS with dns.promises.resolve4",
    breach: "used the network",
    body: `dns.promises.resolve4("invalid.invalid").catch(() => {});`,
  },
  {
    title: "queries DNS with a dns.Resolver",
    breach: "used the network",
    body: `new dns.Resolver().resolve4("invalid.invalid", () => {});`,
  },
  {
    title: "writes a file outside the temporary directory",
    breach: "wrote outside a temporary directory",
    body: `fs.writeFileSync(outside + "/file", "");`,
  },
  {
    title: "makes a directory outside the temporary directory",
    breach: "wrote outside a temporary directory",
    body: `fs.mkdirSync(outside + "/directory");`,
  },
  {
    title: "opens a file for writing outside the temporary directory",
    breach: "wrote outside a temporary directory",
    body: `fs.closeSync(fs.openSync(outside + "/opened", "w"));`,
  },
  {
    title: "writes a file outside the temporary directory with fs.promises",
    breach: "wrote outside a temporary directory",
    body: `return fs.promises.writeFile(outside + "/promised", "");`,
  },
  {
    title: "sets an environment variable",
    breach: "changed the environment",
    body: `process.env.PURE_GUARD_PROBE = "1";`,
  },
  {
    title: "deletes an environment variable",
    breach: "changed the environment",
    body: `delete process.env.PURE_GUARD_PROBE;`,
  },
];

const GUARDED_CONFIG = "guarded.config.mjs";
const UNGUARDED_CONFIG = "unguarded.config.mjs";
const SETUP_FILE = join(import.meta.dirname, "..", "vitest.unit.setup.ts");
const VITEST_BIN = join(
  dirname(createRequire(import.meta.url).resolve("vitest/package.json")),
  "vitest.mjs",
);

let directory = "";
let guarded = new Map<string, Outcome>();
let unguarded = new Map<string, Outcome>();

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), "pure-guard-e2e-"));
  mkdirSync(join(directory, "tmp"));
  mkdirSync(join(directory, "outside"));
  VIOLATIONS.forEach((violation, index) => {
    writeFileSync(join(directory, `violation_${index}.test.mjs`), fixtureSource(violation));
  });
  writeFileSync(join(directory, GUARDED_CONFIG), configSource([SETUP_FILE]));
  writeFileSync(join(directory, UNGUARDED_CONFIG), configSource([]));
  guarded = runVitest(GUARDED_CONFIG);
  unguarded = runVitest(UNGUARDED_CONFIG);
}, 60_000);

afterAll(() => {
  rmSync(directory, { recursive: true, force: true });
});

it.each(VIOLATIONS)("a pure test that $title fails and says how to fix it", (violation) => {
  const outcome = guarded.get(violation.title);

  expect(outcome?.status).toBe("failed");
  expect(outcome?.message).toContain(violation.breach);
  expect(outcome?.message).toContain(STATEFUL_SUFFIX);
});

it.each(VIOLATIONS)("a test that $title passes without the pure guard", (violation) => {
  expect(unguarded.get(violation.title)?.status).toBe("passed");
});

function fixtureSource({ title, body, placement = "test" }: Violation): string {
  const name = JSON.stringify(title);
  const cases: Record<Placement, string> = {
    test: `test(${name}, () => {\n${body}\n});`,
    beforeAll: `beforeAll(() => {\n${body}\n});\ntest(${name}, () => {});`,
    "top level": `${body}\ntest(${name}, () => {});`,
  };
  return [
    `import cp from "node:child_process";`,
    `import dns from "node:dns";`,
    `import fs from "node:fs";`,
    `import http from "node:http";`,
    `import net from "node:net";`,
    `const outside = process.env.PURE_GUARD_OUTSIDE;`,
    cases[placement],
  ].join("\n");
}

function configSource(setupFiles: readonly string[]): string {
  const test = { include: ["*.test.mjs"], globals: true, setupFiles };
  return `export default ${JSON.stringify({ test })};`;
}

function runVitest(config: string): Map<string, Outcome> {
  const result = spawnSync(
    process.execPath,
    [
      VITEST_BIN,
      "run",
      "--root",
      directory,
      "--config",
      join(directory, config),
      "--reporter=json",
    ],
    {
      encoding: "utf8",
      timeout: 45_000,
      env: {
        ...process.env,
        TMPDIR: join(directory, "tmp"),
        PURE_GUARD_OUTSIDE: join(directory, "outside"),
      },
    },
  );
  return parseOutcomes(result.stdout);
}

function parseOutcomes(report: string): Map<string, Outcome> {
  const outcomes = new Map<string, Outcome>();
  const parsed: unknown = JSON.parse(report);
  for (const file of recordsOf(parsed, "testResults")) {
    for (const test of recordsOf(file, "assertionResults")) {
      const messages = Array.isArray(test["failureMessages"]) ? test["failureMessages"] : [];
      outcomes.set(String(test["title"]), {
        status: String(test["status"]),
        message: messages.map(String).join("\n"),
      });
    }
  }
  return outcomes;
}

function recordsOf(value: unknown, key: string): Record<string, unknown>[] {
  const items = isRecord(value) ? value[key] : undefined;
  return Array.isArray(items) ? items.filter(isRecord) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
