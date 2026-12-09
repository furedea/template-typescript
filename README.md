# Project Name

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
