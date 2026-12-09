import { fc, it } from "@fast-check/vitest";

import { greeting, main } from "./index.js";

const SALUTATION = "Hello, ";
const MARK = "!";

test("main prints the greeting for the world", () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

  main();

  expect(log).toHaveBeenCalledWith("Hello, world!");
  log.mockRestore();
});

it.prop([fc.string()])("greeting keeps any name intact between salutation and mark", (name) => {
  const text = greeting(name);

  expect(text.startsWith(SALUTATION)).toBe(true);
  expect(text.endsWith(MARK)).toBe(true);
  expect(text.slice(SALUTATION.length, -MARK.length)).toBe(name);
});
