import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// What the guard stops is checked in node_effects.stateful.test.ts, which has to run vitest in a
// child process: a breach fails the test that causes it, even when the test expects the exception.

it("a pure test can write and remove files inside a temporary directory", () => {
  const directory = fs.mkdtempSync(join(tmpdir(), "pure-guard-"));
  const file = join(directory, "nested", "file.txt");

  fs.mkdirSync(join(directory, "nested"));
  fs.writeFileSync(file, "content");
  const content = fs.readFileSync(file, "utf8");
  fs.rmSync(directory, { recursive: true });

  expect(content).toBe("content");
  expect(fs.existsSync(directory)).toBe(false);
});

it("a pure test can read files and the environment", () => {
  expect(fs.readFileSync(import.meta.filename, "utf8")).toContain("a pure test can read");
  expect(process.env["PATH"]).toBeTypeOf("string");
});
