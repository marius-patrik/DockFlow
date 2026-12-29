# CAD verification harness (Fusion parity §20) — contract

Slice 18. No new dependencies, no profile special cases. Stacked on
slice 17 (`agent/cad-parity-slice17`, §18/§19) so merging slice 18
lands both.

## Goal

Every §20 box flips only on a named, runnable check with a stated
tolerance. The harness is product surface, not test-only code: the
same engine backs the panel Verification section, the
`cad.verification*` tRPC procedures (auto-MCP, so agents run the
identical regression), the unit tests and `.dev/scripts/cad-smoke.ts`
(which `.dev/scripts/verify.ts` runs with every other smoke — the
regression-on-kernel/solver-change path).

## Engine — `packages/client/src/lib/cad/verification.ts` (pure, server-safe)

Types:

```ts
interface CadVerificationCheck {
  id: string;            // stable, e.g. 'fixture.bracket.volume'
  harness: CadHarnessId; // fixtures|mass|step|feature-matrix|assembly|
                         // sheet-metal|simulation|cam|drawing|sketch-solver
  label: string;
  pass: boolean;
  expected: number | string;
  actual: number | string;
  tolerance: string;     // human-stated, e.g. '±0.1% relative'
  detail: string;        // named verification / analytic source
}
interface CadVerificationReport {
  checks: CadVerificationCheck[];
  summary: { total: number; passed: number; failed: number;
             kernelAvailable: boolean; ranAt: string };
}
```

- `CAD_FIXTURES`: known parts as real `CadDesign` documents with
  analytic reference volume/area/centroid and a per-fixture relative
  tolerance — L-bracket (joined plates), housing (shelled box, open
  top), gear blank with bore (cylinder minus through hole),
  sheet-metal tray (flange + edge flange; reference from the
  developed blank, volume = blank area × thickness).
- `CAD_FEATURE_MATRIX`: canonical input per §4 feature kind with an
  analytic expected volume (extrude rect/circle, revolve, primitives
  box/cylinder/sphere/cone/torus, hole, counterbore hole, shell,
  mirror, rectangular pattern, scale, move-copy, split, pipe, loft,
  sweep). Kinds without a closed-form volume (fillet/chamfer/draft/
  coil/…) assert direction + bounds instead of a fake exact value.
- `compareMassProperties(fixture, mass)` → volume/area/centroid
  checks within the fixture tolerance.
- `compareStepRoundTrip(before, after)` → volume/area/bbox checks
  (export → re-import; topology compared via bbox + area, stated).
- Pure harnesses, each returning checks with analytic expectations:
  - `sheetMetalHarness()` — bend allowance/deduction vs hand-computed
    constants; flat-pattern blank extents vs developed length.
  - `simulationHarness()` — cantilever 100×10×10 steel, 100 N tip:
    analytic deflection PL³/3EI and root stress Mc/I; voxel hex-8
    locking is stated, so deflection/stress assert a documented band
    around analytic and reactions assert exact balance.
  - `camHarness()` — canonical face/pocket/contour/drill setup:
    toolpath bounds inside stock, stock-removal volume in
    (0, stock volume), zero gouge cells, zero rapid-in-stock.
  - `drawingHarness()` — driven dimension text equals the model
    parameter distance; view geometry spans the model bbox at scale;
    hole callout diameter equals the hole feature.
  - `assemblyHarness()` — joint limit clamping at both ends,
    motion-link ratio propagation, interference volume of two
    overlapping boxes vs analytic overlap (bbox overlap function;
    kernel compound interference asserted in smoke).
  - `sketchSolverHarness()` — constrained rectangle solves to the
    reference coordinates (the §20 box already checked; now named
    in the same report).
- `runPureVerification()` aggregates the pure harnesses (no kernel).
- `verificationCatalogue()` lists fixtures, matrix kinds and
  harnesses for the panel/agents without running anything.

## Server — `cad.verificationCatalogue` / `cad.verificationRun`

`verificationRun` runs the pure harnesses plus, when the OCCT kernel
is installed: every fixture recompute vs reference mass, every
feature-matrix design recompute vs expected volume, STEP
export → import round-trip on the bracket fixture, and kernel
assembly interference on two overlapping component boxes. Kernel
absence is reported in the summary (`kernelAvailable: false`) with
the pure checks still running — never a silent pass. Input is an
optional harness filter (bounded enum list); output is the report.
Both procedures auto-project as MCP tools.

## Panel — Verification section

Sidebar section (content, like the other CAD sections): Run button,
summary line (passed/total, kernel state), per-harness check list
with pass/fail icon + text (colour-independent, §18), expected vs
actual and tolerance per check, fixture catalogue readout. Strings
EN/CS/SK (`cadVerify.*`).

## Verification of the harness itself

- `.dev/tests/unit/cad-verification.test.ts`: fixture references are
  self-consistent (analytic recomputation), pure harnesses all pass,
  a deliberately wrong mass fails `compareMassProperties`, report
  summary maths, catalogue completeness (every §20 harness present).
- `.dev/scripts/cad-smoke.ts`: full `verificationRun` equivalent via the
  kernel directly — all checks pass, MCP projection includes
  `dockflow_cad_verificationCatalogue/Run`.
- Parity §20 boxes flip with the named check ids as evidence.
