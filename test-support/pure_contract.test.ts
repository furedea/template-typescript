import { isInsideDirectory, PureContractViolation, STATEFUL_SUFFIX } from "./pure_contract.js";

it.each([
  ["a file in the directory", "/tmp/work/file.txt", true],
  ["the directory itself", "/tmp/work", true],
  ["a file in a nested directory", "/tmp/work/a/b/file.txt", true],
  ["a sibling that shares the name prefix", "/tmp/work-other/file.txt", false],
  ["the parent directory", "/tmp", false],
  ["a file outside the directory", "/home/user/file.txt", false],
])("isInsideDirectory judges %s", (_name, path, expected) => {
  expect(isInsideDirectory(path, "/tmp/work")).toBe(expected);
});

it("a violation names what each breach did and how to fix the test", () => {
  const violation = new PureContractViolation([
    { kind: "process", detail: "child_process.spawn" },
    { kind: "environment", detail: "process.env.HOME" },
  ]);

  expect(violation.message).toContain("started a process (child_process.spawn)");
  expect(violation.message).toContain("changed the environment (process.env.HOME)");
  expect(violation.message).toContain(STATEFUL_SUFFIX);
  expect(violation.message).toContain("extract the logic");
});
