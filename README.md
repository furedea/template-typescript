# Project Name

## Checks

- `nix fmt` formats every file and `treefmt <file>` formats one file, with the modules of
    [treefmt-config](https://github.com/furedea/treefmt-config). oxfmt and the oxlint run there come
    from nixpkgs; `nix flake check` fails on an unformatted file or a lint error.
- `pnpm run typecheck` runs type-aware oxlint and the type check with the oxlint and tsgolint
    versions in `package.json`; `pnpm run knip` finds unused files, exports, and dependencies.
- The devShell installs the prek hooks from `prek.toml`: treefmt, typecheck, and knip before a
    commit, and commitlint on the message.

## Testing

- `pnpm run test:pure` runs the pure tests and `pnpm run test` runs every test, as CI does;
    `pnpm run test:stateful` runs only the stateful tests, and `pnpm run test:stateful -- <file>` one
    of them. The pre-commit hook runs the pure tests.
- A test is pure unless its file is named `*.stateful.test.ts`. The `unit` project in
    `vitest.config.ts` runs the pure tests with `vitest.unit.setup.ts`, which fails a test that
    starts a process, uses the network, writes outside a temporary directory, or changes
    `process.env`, even when the test catches the error. The check is on from the top-level code of
    the file through its `beforeAll` and `afterAll` hooks. A test that needs one of those goes in a
    `*.stateful.test.ts` file, which runs in the `stateful` project without the check, or the logic
    it checks moves into a function a pure test can call. The check replaces the Node modules'
    functions, so it does not see effects of a native addon.
- `oxc/no-barrel-file` in `.oxlintrc.json` rejects a file that re-exports with `export *`.
- Property-based tests use fast-check through `@fast-check/vitest`
    (`it.prop([...arbitraries])(name, predicate)`).
- `pnpm exec stryker run` runs mutation testing with StrykerJS on `src/`, as configured in
    `stryker.config.json`. Scope a run with `--mutate "src/<module>.ts"` or
    `--mutate "src/<module>.ts:<start>-<end>"`; `--incremental` reruns only mutants whose code or
    covering tests changed since the previous run.
- `pnpm exec stryker run --dryRunOnly` runs only the initial test run, which checks the
    configuration without mutating.
- Survivors appear in the clear-text output and in `reports/mutation/mutation.html`.
- In CI, `mutation.yml` runs StrykerJS on all of `src/` every week and keeps the survivors in one
    Issue (`Surviving mutants: typescript`); the `mutation-diff` job of `ci.yml` mutates the source
    files that a pull request changes and comments the survivors. That job is advisory and not
    part of `all-green`.
