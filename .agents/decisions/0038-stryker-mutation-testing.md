# ADR-0038: Stryker mutation testing on critical modules

- Status: Proposed — awaiting maintainer dependency approval
  (PLAN row 17, Issue #327). Everything approval-independent is
  already in place; approval is the only remaining step.
- Date: 2026-12-29

## Context

The autonomy plan names mutation testing as the verification layer
that catches tests which pass without asserting behaviour
(own-tests-pass ≠ correct). Readiness already landed:

- `.dev/scripts/mutation-status.ts` — status/config adapter behind
  `bun run test:mutation`; while the dependency is absent it exits 2
  stating approval is needed and claims no score. Declared is not
  installed: the adapter probes `node_modules`, fails closed when
  the package or its local bin is missing, and never falls back to
  `bun x stryker` (an unapproved, unpinned registry fetch).
- `stryker.config.json` — checked-in config, unit-tested identical
  to the adapter's `mutationConfig()`, every mutate pattern
  resolving to real files.
- `.github/workflows/mutation.yml` — nightly + manual dispatch,
  gated on package presence; scheduled runs report the
  not-installed state, manual dispatch fails closed, and the same
  workflow runs Stryker once the package exists.
- Scope principle: pure, deterministic logic where a surviving
  mutant means a silently wrong answer (keychain crypto, context
  bus core, sheet calculation model, CAD sketch solver,
  keybindings/code-profile parsers and serializers, server
  DWG/image-provider validators), each with fast targeted tests.
  The score is reported, never gated: no thresholds, no ratchet.

## Approval ask (exact)

Approve adding one devDependency to the root `package.json`:

- `@stryker-mutator/core` — latest stable at approval time
  (StrykerJS 10 line; needs Node ≥ 22 at runtime, already wired in
  the workflow). The `command` test runner ships inside core, so
  no runner package is needed for `bun test`.

That is the whole ask. On approval, the landing slice is:
`bun add -d @stryker-mutator/core`, run `bun run test:mutation`
once locally (heavy-gated) to prove the first real report, remove
PLAN row 17, and flip this ADR to Accepted.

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
- **Optional extra, not in this ask:**
  `@stryker-mutator/typescript-checker` discards type-invalid
  mutants before running tests (faster, fewer false survivors) at
  the cost of a second package pinned to the core version. Add it
  later only if the first real runs show type-invalid mutants
  dominating.
- **Alternative — decline:** the readiness wiring stays dormant
  and honest (exit 2, no score) at near-zero carrying cost; the
  verification stack simply keeps its current top layer.

## Decision

Pending maintainer approval of the ask above.
