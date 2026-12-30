# ADR-0038: Stryker mutation testing on critical modules

- Status: Accepted — maintainer approved the dependency
  2026-12-30; `@stryker-mutator/core` is a root devDependency
  (installed 10.3.0, `^10.3.0` in `package.json`).
- Date: 2026-12-29, accepted 2026-12-30

## Context

The autonomy plan names mutation testing as the verification layer
that catches tests which pass without asserting behaviour
(own-tests-pass ≠ correct). The wiring in place:

- `.dev/scripts/mutation-status.ts` — status/config adapter behind
  `bun run test:mutation`; extra CLI arguments forward to Stryker
  (for example `--concurrency` on a many-core host, which changes
  wall time, never the score). If the dependency is ever removed
  it exits 2 stating that plainly and claims no score. Declared is not
  installed: the adapter probes `node_modules`, fails closed when
  the package or its local bin is missing, and never falls back to
  `bun x stryker` (an unapproved, unpinned registry fetch).
- `stryker.config.json` — checked-in config, unit-tested identical
  to the adapter's `mutationConfig()`, every mutate pattern
  resolving to real files.
- `.github/workflows/mutation.yml` — nightly + manual dispatch;
  the package-presence gate is a fail-closed guard (scheduled runs
  report the not-installed state, manual dispatch fails closed)
  and the workflow runs Stryker and uploads the JSON report.
- Scope principle: pure, deterministic logic where a surviving
  mutant means a silently wrong answer (keychain crypto, context
  bus core, sheet calculation model, CAD sketch solver,
  keybindings/code-profile parsers and serializers, server
  DWG/image-provider validators), each with fast targeted tests.
  The score is reported, never gated: no thresholds, no ratchet.

## Decision

One devDependency in the root `package.json`:

- `@stryker-mutator/core` — StrykerJS 10 line, needs Node ≥ 22 at
  runtime (wired in the workflow). The `command` test runner ships
  inside core, so no runner package is needed for `bun test`. The
  scoped test command bails on the first failure (`--bail=1`): a
  mutant is killed by the first failing test, so pass/fail
  semantics are exact (pass only when every scoped test passes)
  at a fraction of the wall time for killed mutants.

## Trade-offs

- **Runtime cost:** the command runner reruns the scoped test
  command per mutant with no coverage analysis, so a run is
  mutants × scoped-suite time — nightly, never per-PR. The scope
  stays small and principled for exactly this reason; widening it
  is a deliberate decision, not a default.
- **Install footprint:** one devDependency tree (Stryker core and
  its transitive deps) in every checkout and CI install, for a
  nightly-only job.
- **Signal quality:** surviving mutants list untested behaviours
  in the highest-risk pure logic; equivalent mutants are noise a
  reader triages. No score threshold means the report informs,
  never blocks.
- **Optional extra, not in this decision:**
  `@stryker-mutator/typescript-checker` discards type-invalid
  mutants before running tests (faster, fewer false survivors) at
  the cost of a second package pinned to the core version. Add it
  later only if real runs show type-invalid mutants dominating.
