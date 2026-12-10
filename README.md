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

- `pnpm run test` runs the Vitest suite, including property-based tests written with fast-check
    through `@fast-check/vitest` (`it.prop([...arbitraries])(name, predicate)`).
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
