# CAD editor (Fusion 360 parity) — umbrella contract

Status: partial, implemented core. This file is the umbrella module
contract code links to; parity state and open clauses live in the
owning requirements checklist [`fusion360.md`](fusion360.md)
(627/749; parity deferred behind the client-working freeze, open
boxes are the BACKLOG inventory). Panel summary:
[`cad.md`](cad.md). Exact slice contracts:
[`cad-import.md`](cad-import.md), [`cad-export.md`](cad-export.md),
[`cad-viewport.md`](cad-viewport.md),
[`cad-viewport-interaction.md`](cad-viewport-interaction.md),
[`cad-sketch-geometry.md`](cad-sketch-geometry.md),
[`cad-sketch-planes.md`](cad-sketch-planes.md),
[`cad-sketch-dimensions.md`](cad-sketch-dimensions.md),
[`cad-bodies.md`](cad-bodies.md), [`cad-dress-up.md`](cad-dress-up.md),
[`cad-hole-thread.md`](cad-hole-thread.md),
[`cad-patterns.md`](cad-patterns.md),
[`cad-draft-combine.md`](cad-draft-combine.md),
[`cad-surfaces.md`](cad-surfaces.md), [`cad-form.md`](cad-form.md),
[`cad-history-depth.md`](cad-history-depth.md),
[`cad-accessibility-i18n.md`](cad-accessibility-i18n.md).

## Goal

Dockflow contains a complete parametric CAD editor: sketch → solid/surface/
form/sheet-metal modelling → assemblies with joints → simulation,
generative design, CAM, drawings, render, animation — one design document,
workspaces as panel modes, full Fusion 360 feature parity measured by
`.agents/requirements/fusion360.md`. The design document, its history, and every
computation live on the server; the client renders a tessellated viewport
and captures input (ADR-0017 server-processing rule).

## Panel contract

- Panel id `cad`, per-design tabs `cad:<designId>`, component
  `packages/client/src/panels/CadPanel.tsx`. Lazy chunk + idle prefetch like every panel; the 3D
  viewport library loads only inside the CAD chunk.
- Content-focused panel, no secondary header. Tools live in the titlebar via the hook/contribution systems:
  - Global toolbar focused-target actions (`useToolbarFocus`): active
    workspace command groups (Sketch / Solid / Surface / Form / Sheet Metal /
    Assemble / Inspect), selection-dependent actions first.
  - Context menu target-aware: viewport entities declare
    `data-ctx-type="cad-face" | "cad-edge" | "cad-body" | "cad-component" |
    "cad-sketch-entity"` with ids; providers register per type.
  - Keybindings via the registry (`packages/client/src/lib/keybindings.ts`), Fusion-default
    preset, rebindable, conflict-checked.
  - Omnibar contributions: every CAD command searchable, designs searchable.
  - Status contributions: solver state (DOF / fully constrained), recompute
    state, units, active component, job progress (sim/CAM/render).
- In-panel content surfaces (allowed, they are content): browser tree
  (components/bodies/sketches/joints), timeline strip, feature dialog
  (inspector), parameters table, viewport canvas. Browser tree and timeline
  follow main-sidebar styling/behaviour; both dockable to secondary areas.
- Save via File menu / Cmd+S; autosave + recovery snapshots server-side;
  revisioned save queue + `baseUpdatedAt` precondition (ADR-0027 pattern);
  account-epoch guard on every async completion.
- Everything persists localStorage (view state, camera, workspace layout)
  + Postgres per account (design document in `cad_designs`, versions, libraries).
- i18n EN/CS/SK from the first slice: every string through i18next,
  locale-aware units/numbers. Accessibility from the first slice: keyboard
  operation, accessible tree/timeline, colour-independent state
  ([`cad-accessibility-i18n.md`](cad-accessibility-i18n.md)).
- Performance budgets: typing/dimension entry < 50 ms to paint,
  sketch drag echoes locally at frame rate, panel open instant from
  prefetched chunk, viewport library outside the shell bundle.
- tRPC router `cad` (`packages/server/src/cad.ts` plus the
  `packages/server/src/cad-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.

## Parametric document model

### Core idea

The document is a **feature program**, not a bag of geometry. Authoritative
state = ordered feature list + parameters + component structure. Solid
geometry is a derived cache: recompute replays features through the kernel
and stores tessellation + mass properties per feature. This mirrors
Fusion's timeline and makes versioning, configurations, and collaboration
tractable: diffs and merges operate on features, not B-rep bytes.
Types live in `packages/client/src/lib/cad-types.ts` (import-free,
server-safe); all slice fields are additive/optional so old designs
parse unchanged, and bounded zod in `packages/server/src/cad-input.ts`
validates the document at the boundary.

- **Expressions everywhere a number appears.** Dimensions, feature inputs,
  joint limits, pattern counts reference user/model parameters by name;
  unit-aware evaluation server-side; circular references rejected with the
  cycle named.
- **Topological naming**: references to faces/edges must survive
  upstream edits. Unresolvable references put the feature into a
  named error state with a re-pick UI (parity §9,
  [`cad-history-depth.md`](cad-history-depth.md) lost-reference repair).
- **Dependency graph**: derived from references + parameter usage +
  component structure (`featureDependencies`). Recompute walks from
  the earliest dirty feature; parameter edits dirty only features
  whose expressions reach that parameter.
- **Timeline marker**: features after the marker are excluded from
  recompute (rolled-back state); editing an early feature recomputes the
  suffix. Suppression is a per-feature flag honoured by recompute,
  configurations, and drawings.
- **Direct modelling** = features too, so history stays uniform.
  History-off designs capture from current state when history turns
  on ([`cad-history-depth.md`](cad-history-depth.md)).
- **Configurations** override parameter values, suppression flags,
  materials, and child-component choice per row; active configuration is a
  recompute input, never a document fork.
- **Assemblies**: component instances carry transform + optional joint set;
  joints are features in the parent timeline; joint solve runs after
  component recompute, before tessellation assembly. External components
  reference another design + pinned version; update = re-pin + recompute.
- **Persistence**: Postgres `cad_designs` (document JSON, bounded-JSON zod
  validation), versions, libraries (materials/tools/rules per account), job
  records for sim/CAM/render/generative.

### Recompute pipeline (server)

1. Validate document + expressions; build dependency graph.
2. Walk features in timeline order; each feature executes against the
   kernel (B-rep op) or solver (sketch) and yields B-rep result,
   mass properties, diagnostics (ok / warning / error). A pre-feature
   shape snapshot is kept per feature id (untrim restore).
3. Tessellate bodies at viewport quality; per-body properties
   (volume/area/centroid/inertia/bbox) ride the result.
4. Stream results to the client; the client reconciles optimistic echo.

Failure semantics: a failing feature keeps the previous body visible
with an error state and names the cause (reference lost, boolean
failure, solver conflict). The document always saves; errors are
states, not data loss. The kernel result is authoritative: the
viewport shows the recomputed body, and a failed feature reports its
diagnostic instead of silently keeping stale geometry.

## Sketch solver

- Sketch = entities (line/arc/circle/ellipse/spline/conic/point/text) +
  constraints (parity §3 full list) + dimensions (driving/driven).
- Solver: planegcs (FreeCAD PlaneGCS WASM) server-side
  (`packages/server/src/cad/planegcs-solve.ts`), falling back
  whole-solve to the custom Levenberg-Marquardt solver over entity
  parameters (`packages/client/src/lib/cad/solve-sketch.ts`) when a
  constraint has no faithful planegcs mapping or the WASM solve
  fails — never partial. Warm-started from current positions so
  dragging stays continuous and predictable.
- Drag protocol: client echoes the dragged entity locally at frame rate and
  streams pointer positions (throttled, latest-wins); server solves and
  returns solved entity positions; client reconciles. Under-constrained
  drags move the least-constrained DOF.
- Diagnostics are first-class outputs: DOF count, redundant set,
  conflicting set, fully-constrained flag. Sketch solving precedes
  solid recompute; conflicts surface as diagnostics, never as silent
  constraint drops.
- Profiles (closed regions, islands) derived server-side after each solve;
  projected geometry enters the sketch as reference entities.

## B-rep kernel strategy

- One kernel owns all solid/surface geometry: booleans, fillets/chamfers,
  shell, draft, sweep/loft, thicken, stitch, STEP/IGES/SAT exchange,
  tessellation, mass properties. Feature implementations are thin,
  uniform wrappers: inputs → kernel op → named result.
- The kernel is server-side OpenCascade (OCCT) in a Python worker
  (`packages/server/src/cad/kernel.py`, ADR-0029): separate process,
  crash-isolated, memory/time capped per job. A kernel crash fails one
  recompute with a named error; the API process and document stay intact.
- Determinism: same document + same kernel version ⇒ identical mass
  properties.
- Precision contract: modelling tolerance stated per operation; STEP
  round-trip tolerance asserted by harness (parity §20).

## Server-processing split

| Concern | Server | Client |
| --- | --- | --- |
| Document, history, parameters | authoritative, Postgres | view model + optimistic echo |
| Sketch solver | solves, diagnostics | drag echo, glyph/dimension rendering |
| B-rep kernel | all modelling ops, worker pool | — |
| Tessellation | mesh generation, LOD tiers, diffs | GPU render, picking against mesh ids |
| Mass properties / measure / inspect | computed from B-rep | display, markers |
| Simulation / generative | meshing + solve jobs, result fields | contour rendering from streamed fields |
| CAM | toolpaths, simulation, post-processing | toolpath line rendering, stock preview |
| Drawings | view projection, dimension values, PDF/DWG | sheet rendering, annotation placement input |
| Render | deterministic server rasterizer jobs | progressive preview display |
| Import/export | all format conversion | file pick, download |

- **Viewport**: three.js in the CAD chunk; shaded + edges, picking,
  section planes, sketch overlay ([`cad-viewport.md`](cad-viewport.md)).
- **Jobs**: simulation, generative, CAM generation, render, batch export
  run as server jobs with progress/cancel; results attach to the design
  version they ran against.

## File formats and fidelity

Exact import/export contracts: [`cad-import.md`](cad-import.md),
[`cad-export.md`](cad-export.md). The fidelity rule: every format row
gets a round-trip fixture before its parity box flips — export →
re-import → volume, area, centroid, topology counts compared within
stated tolerance. Proprietary-format status is stated honestly in
the owning contract; formats whose writer is a dependency decision
are catalogued with an honest status and refused plainly, never
faked. Fusion `.f3d/.f3z` interchange runs through STEP (geometry/
structure/colours) plus DXF for sketches/flat patterns; the native
design document carries full parametric history for designs authored
or rebuilt here.

## Verification

- **Fixture corpus**: canonical parts with reference values — bracket, housing with fillets/shell, gear blank,
  sheet-metal enclosure, assembly with joints — each with volume, surface
  area, centroid, inertia, and (where relevant) flat-pattern dimensions
  recorded from analytic calculation or Fusion itself.
- **Mass-properties gate**: every kernel/solver change runs the corpus;
  deviation beyond stated tolerance (default 1e-6 relative volume on
  analytic fixtures) fails the run.
- **Sketch-solver harness**: constraint sets with known solutions;
  DOF/redundant/conflict classification asserted, drag paths replayed.
- **Feature-matrix harness**: each feature kind on canonical inputs.
- **Round-trip harness**: STEP/DXF/STL export → import → geometry
  comparison; native save → load → identical recompute hashes.
- **Simulation harness**: cantilever beam + plate-with-hole vs analytic
  deflection/stress; mesh-convergence trend asserted.
- **CAM harness**: toolpath bounds inside stock, simulated stock-removal
  volume vs model, gouge check clean on fixtures.
- **Headless client checks**: panel opens, viewport renders fixture part,
  sketch drag + dimension edit round-trips through server.
- `.dev/scripts/cad-smoke.ts` and `.dev/scripts/cad-solver-smoke.ts`
  exercise the kernel, solver and MCP projection; a parity box flips
  only on end-to-end verification.

## Hard limits and the supported path through each

- **Proprietary F3D history**: interchange runs through STEP/DXF at
  geometry/structure fidelity; the native design document carries
  full parametric history.
- **Generative design compute**: topology optimisation runs on the
  server job queue — outcome count and resolution scale with server
  capacity, jobs are cancellable and resumable, results attach to
  design versions.
- **CAM post processors**: posts are per-controller code generators;
  each post verifies against fixture G-code before its box flips.
- **Native CAD formats** (SolidWorks/Inventor/CATIA/NX/Creo): geometry
  arrives via STEP/Parasolid/SAT interchange at fixture-asserted fidelity;
  feature history rebuilds in the timeline from base features.
- **Electronics design**: schematic/layout authoring lives in the linked
  electronics tool; Dockflow owns the mechanical side — board outline,
  3D PCB fit, keep-outs, cooling — with two-way sync (parity §16).
- **Kernel robustness ceiling**: fillet/boolean edge cases follow the
  chosen kernel's capability; failures surface as named feature errors
  with last-good geometry preserved.
