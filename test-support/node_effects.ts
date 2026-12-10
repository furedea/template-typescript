import childProcess from "node:child_process";
import dgram from "node:dgram";
import dns from "node:dns";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import module from "node:module";
import net from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

import { isInsideDirectory, type Breach, type BreachKind } from "./pure_contract.js";
import { PureGuard } from "./pure_guard.js";

// `call` names the guarded call as `label.name`, such as `fs.writeFileSync`.
type Inspect = (call: string, args: readonly unknown[]) => Breach | undefined;

interface GuardedCalls {
  readonly label: string;
  readonly owner: object;
  readonly names: readonly string[];
}

const PROCESS_STARTERS = [
  "spawn",
  "spawnSync",
  "exec",
  "execSync",
  "execFile",
  "execFileSync",
  "fork",
];

// Where a call that writes takes the path it writes, as argument indexes.
const FIRST = [0];
const SECOND = [1];
const BOTH = [0, 1];
const WRITTEN_ARGUMENTS: Readonly<Record<string, readonly number[]>> = {
  writeFile: FIRST,
  appendFile: FIRST,
  mkdir: FIRST,
  mkdtemp: FIRST,
  rm: FIRST,
  rmdir: FIRST,
  unlink: FIRST,
  truncate: FIRST,
  chmod: FIRST,
  chown: FIRST,
  utimes: FIRST,
  rename: BOTH,
  copyFile: SECOND,
  cp: SECOND,
  symlink: SECOND,
  link: SECOND,
};
const WRITE_CALLS = [...Object.keys(WRITTEN_ARGUMENTS), "open"];
const WRITE_FLAGS =
  fs.constants.O_WRONLY |
  fs.constants.O_RDWR |
  fs.constants.O_APPEND |
  fs.constants.O_CREAT |
  fs.constants.O_TRUNC;

// resolve4, resolveTxt, reverse and the like query the resolver without going through lookup.
const DNS_QUERY = /^(lookup|resolve|reverse)/;

const NETWORK_CALLS: readonly GuardedCalls[] = [
  { label: "net", owner: net, names: ["connect", "createConnection"] },
  { label: "net.Socket", owner: net.Socket.prototype, names: ["connect"] },
  { label: "net.Server", owner: net.Server.prototype, names: ["listen"] },
  { label: "tls", owner: tls, names: ["connect"] },
  { label: "http", owner: http, names: ["request", "get"] },
  { label: "https", owner: https, names: ["request", "get"] },
  { label: "dgram.Socket", owner: dgram.Socket.prototype, names: ["send", "bind"] },
  { label: "dns", owner: dns, names: dnsQueries(dns) },
  { label: "dns.promises", owner: dns.promises, names: dnsQueries(dns.promises) },
  {
    label: "dns.Resolver",
    owner: dns.Resolver.prototype,
    names: dnsQueries(dns.Resolver.prototype),
  },
  {
    label: "dns.promises.Resolver",
    owner: dns.promises.Resolver.prototype,
    names: dnsQueries(dns.promises.Resolver.prototype),
  },
  { label: "globalThis", owner: globalThis, names: ["fetch"] },
];

// Installs the guard on the Node modules, whose exports every importer shares, so code in
// node_modules is stopped as well as the code under test.
export function installPureGuard(): PureGuard {
  const guard = new PureGuard();
  guardProcessStarts(guard);
  guardNetwork(guard);
  guardFileWrites(guard);
  guardEnvironment(guard);
  module.syncBuiltinESMExports();
  return guard;
}

function guardProcessStarts(guard: PureGuard): void {
  const calls = { label: "child_process", owner: childProcess, names: PROCESS_STARTERS };
  guardMethods(guard, calls, unconditional("process"));
}

function guardNetwork(guard: PureGuard): void {
  const inspect = unconditional("network");
  for (const calls of NETWORK_CALLS) {
    guardMethods(guard, calls, inspect);
  }
}

function guardFileWrites(guard: PureGuard): void {
  const temporaryRoot = realLocation(tmpdir());
  const inspect: Inspect = (call, args) => {
    const name = call.slice(call.lastIndexOf(".") + 1);
    const outside = writtenPaths(name, args).find((path) => !isWritable(path, temporaryRoot));
    return outside === undefined ? undefined : { kind: "filesystem", detail: `${call} ${outside}` };
  };
  const syncNames = WRITE_CALLS.map((name) => `${name}Sync`);
  const names = [...WRITE_CALLS, ...syncNames, "createWriteStream"];
  guardMethods(guard, { label: "fs", owner: fs, names }, inspect);
  guardMethods(guard, { label: "fs.promises", owner: fs.promises, names: WRITE_CALLS }, inspect);
}

function guardEnvironment(guard: PureGuard): void {
  const forbidChange = (key: string | symbol): void => {
    guard.forbid(() => ({ kind: "environment", detail: `process.env.${String(key)}` }));
  };
  process.env = new Proxy(process.env, {
    set(target, key, value) {
      forbidChange(key);
      return Reflect.set(target, key, value);
    },
    deleteProperty(target, key) {
      forbidChange(key);
      return Reflect.deleteProperty(target, key);
    },
    defineProperty(target, key, descriptor) {
      forbidChange(key);
      return Reflect.defineProperty(target, key, descriptor);
    },
  });
}

function unconditional(kind: BreachKind): Inspect {
  return (call) => ({ kind, detail: call });
}

function guardMethods(guard: PureGuard, calls: GuardedCalls, inspect: Inspect): void {
  const { label, owner, names } = calls;
  for (const name of names) {
    const original: unknown = Reflect.get(owner, name);
    if (typeof original !== "function") {
      continue;
    }
    const guarded = function (this: unknown, ...args: unknown[]): unknown {
      guard.forbid(() => inspect(`${label}.${name}`, args));
      return Reflect.apply(original, this, args);
    };
    if (!Reflect.set(owner, name, guarded)) {
      throw new Error(`Cannot guard ${name}: the property is read-only.`);
    }
  }
}

function writtenPaths(name: string, args: readonly unknown[]): string[] {
  const indexes = name.startsWith("open")
    ? opensForWriting(args[1])
      ? FIRST
      : []
    : (WRITTEN_ARGUMENTS[name.replace(/Sync$/, "")] ?? FIRST);
  return indexes.flatMap((index) => pathOf(args[index]) ?? []);
}

function opensForWriting(flags: unknown): boolean {
  if (typeof flags === "string") {
    return /[wa+]/.test(flags);
  }
  return typeof flags === "number" && (flags & WRITE_FLAGS) !== 0;
}

function pathOf(argument: unknown): string | undefined {
  if (typeof argument === "string") {
    return argument;
  }
  if (argument instanceof Buffer) {
    return argument.toString();
  }
  return argument instanceof URL && argument.protocol === "file:"
    ? fileURLToPath(argument)
    : undefined;
}

function isWritable(path: string, temporaryRoot: string): boolean {
  const absolute = resolve(path);
  if (absolute === "/dev/null") {
    return true;
  }
  // The last component is not followed: removing a link removes the link, not its target.
  const location = join(realLocation(dirname(absolute)), basename(absolute));
  return isInsideDirectory(location, temporaryRoot);
}

function realLocation(path: string): string {
  if (fs.existsSync(path)) {
    return fs.realpathSync(path);
  }
  const parent = dirname(path);
  return parent === path ? path : join(realLocation(parent), basename(path));
}

function dnsQueries(owner: object): string[] {
  return Object.getOwnPropertyNames(owner).filter((name) => DNS_QUERY.test(name));
}
