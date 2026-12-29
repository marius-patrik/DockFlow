# Plan + contract: CAD editor (Fusion 360 parity)

Status: slice 1 landed 2026-12-27 (sketch+extrude, OCCT worker, STEP,
panel, MCP tools; ADR-0029); slice 2 landed 2026-12-27 (constraint
solver: LM over entity parameters in `packages/client/src/lib/cad/solve-sketch.ts`,
`cad.solveSketch`, solve-before-recompute, diagnostics, dimensions);
slice 3 landed 2026-12-27 (solid core: primitives box/cylinder/sphere/
cone/torus, revolve, extrude symmetric/two-sided/intersect, fillet/
chamfer by edge selector all/vertical/horizontal, shell inside/outside
with top/bottom opening, draft of vertical faces, hole simple/
counterbore/countersink with through-all + drill point, mirror about
origin planes, rectangular/circular body patterns with suppressed
instances, non-uniform scale, move/copy, parameters + expressions
resolved server-side, timeline suppress/reorder/delete + feature
inspector, inertia in mass properties; failing features record an
error state and keep the previous body; 45 parity boxes checked,
verified by analytic volumes in `.dev/scripts/cad-smoke.ts`); slice 4 landed
2026-12-27 (sweep along 3D polyline path, loft through scaled sketch
sections at heights with ruled option, coil with taper/section
shape/handedness, hollow pipe along path, split body by origin plane
keep both/positive/negative, extrude taper angle, revolve symmetric;
49 parity boxes checked, analytic smoke volumes); slice 5 landed
2026-12-27 (construction plane offset/angle/three-points/midplane
hosting sketches via `planeId`, construction axis/point, reference
geometry in every recompute + panel browser with visibility; surface
extrude/revolve/loft, patch, offset surface, reverse normal, stitch
closed shell to solid, unstitch, thicken inside/outside/both; extrude
thin-wall, through-all and to-object extents, rib/web, offset/replace/
split face, spotface hole; splitter Build fix so split keep-both truly
splits; 71 parity boxes checked, analytic smoke volumes/areas); slice 6
landed 2026-12-27 (sheet metal §7: design rule + built-in material rule
library, base flange, edge flange multi-edge with bend position/relief/
corner treatment, hem closed/open/teardrop/rolled, contour flange along
a straight edge, bend feature from flat distance, sheet punch
circle/slot/rectangle, unfold feature flattening all bends to the blank
solid; flat-pattern engine `packages/client/src/lib/cad/sheet-metal.ts` — bend
allowance/deduction + table, developed blank outline, bend lines,
extents/area/mass, DXF OUTLINE/BEND_UP/BEND_DOWN layers, bend-table CSV,
stock nesting, feasibility warnings — via `cad.sheetMetalFlatPattern` /
`cad.sheetMetalRules` auto-MCP and the panel Sheet Metal menu + sidebar
section; 86 parity boxes checked, analytic smoke volumes, flat pattern
agrees with unfold blank); slice 7 landed
2026-12-27 (assemblies §8: component definitions with own feature
programs, external referenced + derived definitions resolved from saved
designs at recompute, instance hierarchy with ground/suppress/phantom,
copy instance vs independent, replace/restructure; joints rigid/
revolute/slider/cylindrical/pin-slot/planar/ball with as-built offset,
limits/rest, drive, motion-link ratio coupling, over-constraint
diagnostics in `packages/client/src/lib/cad/assembly.ts`; OCCT compound with exact
interference volumes + clearances, assembly mass/BOM/exploded
transforms via `cad.assemblyAnalysis` auto-MCP; panel Assembly section;
110 parity boxes checked, analytic interference/clearance smoke); slice 8
landed 2026-12-27 (parametric history §9: timeline marker rollback +
feature groups, warning feature states (redundant sketch constraints,
stale configuration references), delete-with-reference-healing,
recompute-all; parameters with unit/comment/favourite, search/sort,
model-parameter listing with renames, unit-aware + conditional
expressions (`1in + 2.5cm`, lazy `if(...)`, unit-mismatch errors),
dependency-order resolution with named circular-reference errors,
parameter CSV import/export; configurations as a design table —
parameter/suppression/component-choice variants with part numbers,
snapshot capture, CSV import/export, applied server-side at recompute
in `packages/client/src/lib/cad/history.ts`; panel History section; `cad.deleteFeature`
/ `modelParameters` / parameter+configuration CSV / `snapshotConfiguration`
/ `recomputeAll` auto-MCP; 127 parity boxes checked, analytic
configuration/marker volumes in smoke + unit tests); slice 9 landed
2026-12-27 (materials & appearance §10: 34-entry physical library —
density/yield/ultimate/E/Poisson/thermal — and 33-entry appearance
library — PBR colour/roughness/metalness/reflectivity/texture — in
`packages/client/src/lib/cad/materials.ts`; assign per body/component with live mass,
custom copies with property editors, per-face overrides, appearance-
follows-material sync, decals + reference canvases with two-point
calibration, configuration material/appearance variants; viewport
renders the resolved appearance incl. face groups/textures/decals/
canvases; `cad.materialLibrary/appearanceLibrary/assignMaterial/
copyMaterial/assignAppearance/copyAppearance/resolveAppearance/
massAnalysis/calibrateCanvas` auto-MCP; 139 parity boxes checked,
analytic mass/calibration smoke + unit tests); slice 10 landed
2026-12-27 (simulation §11: voxel hex-8 FEA over the recomputed mesh
in `packages/client/src/lib/cad/simulation.ts` — static/nonlinear-secant/modal/
thermal steady+transient/thermal-stress/buckling/fatigue/shape-
optimisation studies stored on the design, face/sphere selectors,
force/pressure/moment/gravity/remote/bearing/temperature/heat loads,
fixed/pinned/frictionless/prescribed constraints, penalty contacts +
bolt/pin/spring/rigid connectors, per-study feature suppression,
mesh quality + convergence, probe/reactions/safety factor, study
comparison, PDF report; panel Simulation section;
`cad.simulationStudyTypes/Solve/Convergence/Compare/Probe/Report`
auto-MCP; 161 parity boxes checked, cantilever/thermal/modal
analytic unit tests + smoke); slice 11 landed 2026-12-27
(generative design §12: SIMP topology optimisation in
`packages/client/src/lib/cad/generative.ts` over the §11 FEA stack — density-scaled
re-solves, optimality-criteria update, preserve/obstacle selectors,
load cases sharing the simulation setup, manufacturing filters
(additive overhang support, milling tool-access + min tool radius,
casting/die draw monotonicity), material candidates with cost/kg,
minimise-mass/maximise-stiffness objectives with safety-factor
target, one ranked outcome per material × method with mass/
stiffness/stress/safety/cost/manufacturability + SVG thumbnail;
server job registry with progress/cancel/outcome count, outcome
filter + mass/stiffness/cost scatter, outcome-to-design as grouped
run-length box features; panel Generative section;
`cad.generativeMethods/Solve/Start/Job/Cancel/Filter/Scatter/
OutcomeToDesign` auto-MCP; 173 parity boxes checked, unit tests +
cad-smoke generative checks); slice 12 landed 2026-12-27
(CAM §13 setup/tooling + 2D milling: setups per design with
stock box/cylinder/from-body + offsets, WCS origin + axis mapping,
fixture/avoid bounds, machine definitions mill/turn/mill-turn with
travel limits; tool library end/ball/bull-nose/drill/tap/chamfer/
V-bit/turning/boring with geometry/flutes/material/holder/stick-out,
custom tools + JSON import/export, cutting-data presets per tool ×
workpiece material, operation templates; server toolpath generation
in `packages/client/src/lib/cad/cam.ts` — face, trochoidal adaptive clearing, pocket
rough/finish/ramp, contour compensation/leads/tabs, slot, internal
thread milling, bore, engrave, trace, chamfer, drill/peck/chip-break/
ream/bore/counterbore/tap cycles — as a cancellable job with stale
hash flagging; heightmap stock-removal simulation with gouge/holder/
rapid/fixture checks in `packages/client/src/lib/cad/cam-post.ts`; Fanuc/Haas/Mazak/
GRBL/Marlin posts with canned cycles where supported, program number/
comments/tool-change/coolant options, HTML setup sheet, machining
time estimates; panel CAM section with toolpath preview + remaining-
stock heightmap; `cad.camLibrary/Generate/Start/Job/Cancel/Simulate/
Post/SetupSheet/ImportTools/ExportTools` auto-MCP; 201 parity boxes
checked, unit tests + cad-smoke CAM checks); slice 13 landed
2026-12-27 (CAM §13 completion: 3D milling strategies in
`packages/client/src/lib/cad/cam-surface.ts` — adaptive rest, horizontal, parallel/
contour/scallop/pencil/radial/spiral/morphed-spiral/flow/steep-and-
shallow/flat finishing, 3+2 indexed planes, swarf, simultaneous
multi-axis contour with tool-axis limits + holder-risk reporting, over
analytic/heightfield target surfaces; external thread milling;
turning in `packages/client/src/lib/cad/cam-turning.ts` — lathe setup (chuck/stock/
spindle limit/sub-spindle), grooving-aware roughing, finishing,
groove/parting, multi-start thread turning with infeed strategies,
centreline drill/bore, live-tool face/cross drilling, sub-spindle
transfer, probing cycles + work-offset solver; additive/cutting/
inspection in `packages/client/src/lib/cad/cam-additive.ts` — FFF/SLA/SLS/metal
machines, orientation optimisation, support pillars, slicing, 3MF
part+supports, laser/plasma/waterjet kerf-compensated cutting +
sheet nesting, deviation inspection + per-operation stock
verification; posts emit A/B/C rotary, lathe X/Z + G50/G76, probe
macros; panel operation kinds + additive/cutting/inspection section;
`cad.camAdditive/camCutting/camInspection/camProbeOffset` auto-MCP;
230 parity boxes checked, unit tests + cad-smoke checks); slice 14 landed
2026-12-27 (Drawings §14: drawings persist with the design — sheets
ISO/ASME A0–A4/ANSI/custom, multiple sheets, title blocks bound to design
properties + custom fields, border/zones, revision table, print-calibration
bar; base/projected/section full-half-offset/detail/auxiliary/break/
broken-out/exploded/flat-pattern views projected server-side from the
recompute mesh with hidden-line classification, tangent-edge classes,
shaded faces, centre marks/lines, thread cosmetics, interference notes,
sketch overlay, hatch pattern/angle/scale; driven dimensions linear/
ordinate/diameter/radius/angle/arc-length/baseline/chain with symmetric/
deviation/limits/ISO-fit tolerances, general tolerance block, override
flagging, hole callouts; GD&T frames, datum symbols, surface texture,
weld symbols, leader/balloon notes with property fields, revision clouds;
BOM structured/parts-only grouped/sorted with balloon renumber, hole and
bend tables; out-of-date model-hash flag + update; vector PDF, layered
DXF and SVG export, 1:1 print verification; panel Drawings section with
sheet preview; `cad.drawingLibrary/Generate/Export/RenumberBalloons/
PrintCheck` auto-MCP; 269 parity boxes checked, unit tests + cad-smoke
drawing checks); slice 15 landed 2026-12-27 (Render & Animation §15:
render scenes + storyboards persist with the design; deterministic
server rasterizer — physical appearance/per-face overrides, procedural
+ custom-image environments, rotation/exposure/background, ground
shadow catcher + planar reflections, focal-length camera + depth of
field, resolution presets/custom, transparent background,
supersampling, textured decal/canvas quads; batch render queue with
progress/cancel, turntable MP4/WebM/PNG-sequence, render gallery;
storyboard transform/explode/camera/visibility/joint actions with
easing, joint capture, trail lines, timeline scrub frame preview,
MP4/WebM publish via ffmpeg, storyboard-driven drawing exploded
views; `cad.render*`/`cad.animation*` auto-MCP; panel Render &
animation section; 294 parity boxes checked, unit tests 10/10 +
cad-smoke render/publish checks); slice 16 landed 2026-12-27
(Electronics §16 + Customisation/Keyboard/API §17: linked PCB in the
design document — outline from sketch/body face/.kicad_pcb import,
components as bodies, keep-outs, enclosure fit + wall clearance,
pull outline back to Edge.Cuts, cooling handoff to a §11 thermal
study, STEP/IDF ECAD exchange, scope stated in-product;
customisation persists with the design — toolbar pins per workspace,
shortcut bar (S), marking menus, Fusion-default keybindings in the
shell registry (rebindable, conflict-checked, gated to the CAD
panel), mouse presets, preferences, add-in manifests, sandboxed
Python-style script console, macro record/replay, batch plan,
viewport colours follow theme stack with CAD overrides;
`cad.electronics*`/`cad.customisation*`/`cad.scriptRun`/
`cad.macroScript`/`cad.batchPlan` auto-MCP; panel Electronics +
Customisation sections; 317 parity boxes checked, unit tests 15/15
+ cad-smoke checks); slice 17 landed 2026-12-27 (Accessibility §18
complete + i18n §19 core, contract
`.agents/notes/plans/cad-accessibility-i18n.md`: prefs + design/component/
render alt text persist with the design, colour-independent state
descriptors, viridis/cividis/monochrome colour maps with labelled
legends, viewport WCAG contrast check + high-contrast palette,
EN/CS/SK announcements wired to feature/recompute/solver live
regions, accessible browser-tree/timeline model with roving
tabindex + typeahead, reduced-motion turntable/storyboard fps,
large targets + text scale; locale number/date/plural/dimension
formatting, terminology catalogue, localised keyboard help +
diagnostics, live language switch; `cad.accessibility*` auto-MCP;
panel Accessibility section, EN/CS/SK `cadA11y.*` strings; 335
parity boxes checked, unit tests 13/13 + cad-smoke checks); slice 18
landed 2026-12-27 (Verification §20 complete, contract
`.agents/notes/plans/cad-verification.md`: fixture corpus bracket/housing/
gear-blank/sheet-tray with analytic volume/area/centroid references,
mass-properties + STEP round-trip + 19-kind feature-matrix kernel
harnesses, pure assembly/sheet-metal/simulation/CAM/drawing/
sketch-solver harnesses with stated tolerances, every check named
with analytic source; `cad.verificationCatalogue/Run` auto-MCP,
panel Verification section EN/CS/SK; 346 parity boxes checked,
unit tests 7/7 + cad-smoke verification checks all exact).
Remaining depth: exact-curve OCCT
HLR, DWG binary writing, revision rows bound to version history,
true HDRI image-based lighting, gallery share links, per-instance
mesh attribution for component-level animation rendering; CAM B-rep
face/profile picking, body-mesh additive slicing.
Implementation tracked in
`.agents/notes/requirements/fusion360.md` (720 items). Positive statements only;
this file is the contract the code is built against. **Every dependency
choice below is flagged for the maintainer** — recommendations carry trade-offs and
land only after that decision (repo rule: discuss dependencies first).

## Goal

Dockflow contains a complete parametric CAD editor: sketch → solid/surface/
form/sheet-metal modelling → assemblies with joints → simulation,
generative design, CAM, drawings, render, animation — one design document,
workspaces as panel modes, full Fusion 360 feature parity measured by
`.agents/notes/requirements/fusion360.md`. The design document, its history, and every
computation live on the server; the client renders a tessellated viewport
and captures input (ADR-0017 server-processing rule).

## Panel contract

- Panel id `cad`, per-design tabs `cad:<designId>` (Document-panel pattern:
  `document:<path>`). Lazy chunk + idle prefetch like every panel; the 3D
  viewport library loads only inside the CAD chunk.
- Content-focused panel, no secondary header (maintainer rule). Tools live in
  the titlebar via the hook/contribution systems:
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
  + Postgres per account (design document, versions, libraries).
- i18n EN/CS/SK from the first slice: every string through i18next,
  locale-aware units/numbers. Accessibility from the first slice: keyboard
  operation, accessible tree/timeline, colour-independent state.
- Performance budgets (repo rule): typing/dimension entry < 50 ms to paint,
  sketch drag echoes locally at frame rate, panel open instant from
  prefetched chunk, viewport library outside the shell bundle.

## Parametric document model

### Core idea

The document is a **feature program**, not a bag of geometry. Authoritative
state = ordered feature list + parameters + component structure. Solid
geometry is a derived cache: recompute replays features through the kernel
and stores tessellation + mass properties per feature. This mirrors
Fusion's timeline and makes versioning, configurations, and collaboration
tractable: diffs and merges operate on features, not B-rep bytes.

### Types (contract sketch, `packages/client/src/lib/cad-types.ts`, import-free, server-safe)

```ts
type CadDesign = {
  id: string; name: string; units: UnitSystem; standard: 'iso' | 'asme';
  orientation: 'y-up' | 'z-up';
  parameters: Parameter[];            // user parameters (§9 parity)
  configurations: Configuration[];    // variant table
  root: ComponentDef;                 // component tree
  materials: MaterialAssignment[]; appearances: AppearanceAssignment[];
  studies: SimStudy[]; setups: CamSetup[]; drawings: DrawingRef[];
  storyboards: Storyboard[]; version: number; // schema version
};

type ComponentDef = {
  id: string; name: string;
  origin: Transform;
  timeline: Feature[];                // this component's history
  children: ComponentInstance[];      // nested components
  joints: Joint[];
  sheetMetalRuleId?: string;
};

type Feature = {
  id: string; kind: FeatureKind;      // 'sketch' | 'extrude' | 'revolve' |
                                      // 'sweep' | 'loft' | 'fillet' | ...
  name: string; suppressed: boolean;
  inputs: Record<string, FeatureInput>; // dims (expressions), refs, options
  dependsOn: string[];                // feature ids (derived, cached)
};

type FeatureInput =
  | { type: 'expression'; expr: string }        // "wall * 2 + 5mm"
  | { type: 'reference'; ref: EntityRef }       // face/edge/body/sketch
  | { type: 'value'; value: unknown };          // enums, booleans, points

type EntityRef = {
  featureId: string;
  entity: 'face' | 'edge' | 'vertex' | 'body' | 'profile' | 'plane';
  topoName: string;                   // stable topological name, see below
};
```

- **Expressions everywhere a number appears.** Dimensions, feature inputs,
  joint limits, pattern counts reference user/model parameters by name;
  unit-aware evaluation server-side; circular references rejected with the
  cycle named.
- **Topological naming** is the known hard problem of parametric CAD:
  references to faces/edges must survive upstream edits. Contract: every
  kernel result face/edge carries a persistent name derived from its
  generating feature + generation rule (e.g. `extrude7:side:profileEdge3`,
  `fillet2:blend:edgeA-edgeB`). References store the topo name; recompute
  resolves names against the new result; unresolvable references put the
  feature into a named error state with a re-pick UI (parity §9). Name
  generation rules are per-feature-kind and covered by the feature-matrix
  harness.
- **Dependency graph**: `dependsOn` derived from references + parameter
  usage + component structure. Recompute = topological walk from the
  earliest dirty feature; clean prefix results come from cache. Parameter
  edit dirties only features whose expressions reach that parameter.
- **Timeline marker**: features after the marker are excluded from
  recompute (rolled-back state); editing an early feature recomputes the
  suffix. Suppression is a per-feature flag honoured by recompute,
  configurations, and drawings.
- **Direct modelling** = features too: press-pull/offset/delete-face record
  as `directEdit` features in the timeline, so history stays uniform.
  History-off designs store a single `base` feature per body plus direct
  edits; turning history on starts capturing from current state.
- **Configurations** override parameter values, suppression flags,
  materials, and child-component choice per row; active configuration is a
  recompute input, never a document fork.
- **Assemblies**: component instances carry transform + optional joint set;
  joints are features in the parent timeline; joint solve runs after
  component recompute, before tessellation assembly. External components
  reference another design + pinned version; update = re-pin + recompute.
- **Persistence**: Postgres `cad_designs` (document JSON, bounded-JSON zod
  validation like other opaque inputs), `cad_versions` (snapshot per save),
  `cad_libraries` (materials/tools/rules per account), job tables for
  sim/CAM/render/generative. Geometry caches (B-rep blobs, tessellation)
  in server file storage keyed by feature-result hash — content-addressed,
  so unchanged features never recompute or re-tessellate.

### Recompute pipeline (server)

1. Validate document + expressions; build dependency graph.
2. Walk dirty features in topological order; each feature executes against
   the kernel (B-rep op) or solver (sketch) and yields: B-rep result,
   topo-name map, mass properties, diagnostics (ok / warning / error).
3. Tessellate changed bodies at viewport quality; diff against client's
   known mesh hashes.
4. Stream results: feature states first (timeline colours), then mesh
   diffs, then mass properties. Client reconciles optimistic echo.
5. Cache every feature result by hash(inputs + upstream hashes).

Failure semantics: a failing feature stops its downstream branch, keeps
last-good geometry visible with an error badge, and names the cause
(reference lost, boolean failure, solver conflict). The document always
saves; errors are states, not data loss.

## Sketch solver

- Sketch = entities (line/arc/circle/ellipse/spline/conic/point/text) +
  constraints (parity §3 full list) + dimensions (driving/driven).
- Solver = geometric constraint solver over entity parameters: numeric
  Newton / Levenberg-Marquardt on the constraint Jacobian, warm-started
  from current positions so dragging stays continuous and predictable.
- Drag protocol: client echoes the dragged entity locally at frame rate and
  streams pointer positions (throttled, latest-wins); server solves and
  returns solved entity positions; client reconciles. Under-constrained
  drags move the least-constrained DOF (solver minimises displacement from
  drag-start pose subject to constraints + cursor target).
- Diagnostics are first-class outputs: DOF count, redundant set,
  conflicting set, fully-constrained flag — computed from Jacobian rank.
- Profiles (closed regions, islands) derived server-side after each solve;
  profile identity is stable across small edits (region signature from
  bounding entity ids) so extrude references survive sketch tweaks.
- Projected geometry enters the sketch as reference entities bound to
  topo names; recompute re-projects before solving.

## B-rep kernel strategy

- One kernel owns all solid/surface geometry: booleans, fillets/chamfers,
  shell, draft, sweep/loft, thicken, stitch, STEP/IGES/SAT exchange,
  tessellation, mass properties. Feature implementations are thin,
  uniform wrappers: inputs → kernel op → named result.
- Kernel calls run in a **server worker pool** (separate processes,
  crash-isolated, memory/time capped per job — caps-before-buffering rule
  applies to import files and job outputs). A kernel crash fails one
  recompute with a named error; the API process and document stay intact.
- Determinism: same document + same kernel version ⇒ identical mass
  properties; kernel version recorded per design version so upgrades are
  auditable and re-verifiable against the fixture corpus.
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
| Render | path-traced jobs | progressive preview display |
| Import/export | all format conversion | file pick, download |

- **Viewport client tiers**: (1) full WebGL viewport — shaded + edges,
  picking, section planes, sketch overlay; (2) reduced tier for weak GPUs —
  lower tessellation LOD, no shadows/AO, same picking contract; (3) static
  tier — server-rendered images + browser tree for view-only share links.
  Tier selection is automatic with a manual override setting; all tiers
  consume the same mesh-diff protocol.
- **Tessellation pipeline**: server tessellates per body with deflection
  tolerance tied to zoom/LOD tier; meshes carry per-face ids so picking
  maps pixels → face/edge topo names; edge polylines ship alongside
  triangles; updates are hash-diffed per body (unchanged bodies send
  nothing). Large assemblies stream component-by-component, visible-first.
- **Jobs**: simulation, generative, CAM generation, render, batch export
  run as server jobs with progress/cancel over websocket; results attach
  to the design version they ran against.

## Dependency options — FOR MAINTAINER DECISION

Nothing below is installed or chosen. Recommendation first in each row,
trade-offs stated; the maintainer picks, then an ADR records the decision.

### 1. B-rep kernel: server-native OpenCascade (OCCT) vs OpenCascade WASM

- **A. Server-native OCCT** (recommended): OCCT as a native library in a
  server worker (C++ sidecar process, or Rust/Go bindings). Full kernel:
  booleans, fillets, sweep/loft, STEP/IGES/SAT, tessellation, mass props.
  Matches the server-processing rule exactly; client stays frontend-only;
  worker isolation contains crashes; native speed for assemblies.
  Trade-offs: new native toolchain on the VM (build OCCT or take distro
  packages), sidecar IPC protocol to design, deployment weight in
  `ensure-stack.sh` self-recovery.
- **B. OpenCascade WASM** (opencascade.js) in the browser: zero server
  native deps, instant local recompute, works offline. Trade-offs:
  violates the server-processing rule (kernel logic in client), multi-MB
  WASM in the CAD chunk, weaker performance/memory ceiling, solver/kernel
  state duplicated client+server for collaboration. Viable only as a
  client-side preview accelerator under option A, never the authority.
- **C. Commercial kernel** (Parasolid / ACIS / C3D): strongest fillet/
  boolean robustness and native-format reach. Trade-offs: licensing cost
  and terms, vendor lock-in; revisit only if OCCT robustness blocks parity
  fixtures.
- Licence note: OCCT is LGPL-2.1 with exception — dynamic linking keeps
  Dockflow's own code unaffected; confirm packaging approach at ADR time.

### 2. Viewport: three.js vs Babylon.js vs custom WebGL

- **A. three.js** (recommended): largest ecosystem, mature picking/
  controls/gltf loaders, fits the tessellation-diff protocol (BufferGeometry
  per body), tree-shakeable into the CAD chunk. Trade-offs: edge-line
  rendering and CAD-grade hidden-line display need custom shaders/materials
  on top; scene graph is game-oriented, CAD layer is ours to build.
- **B. Babylon.js**: batteries-included (physics, GUI, WebGPU path).
  Trade-offs: heavier chunk, more opinionated; CAD-specific work is the
  same size either way.
- **C. Custom WebGL/WebGPU**: exact control, smallest payload. Trade-offs:
  months of renderer work (picking, transparency sorting, text, LOD)
  before the first extrude is visible; contradicts sketch+extrude-first
  sequencing.

### 3. Sketch solver: custom vs planegcs (FreeCAD solver)

- **A. planegcs** (recommended for slice 1 evaluation): FreeCAD's solver —
  battle-tested constraint set matching parity §3, DOF/redundant/conflict
  diagnostics built in, C++ library fits the server worker. Trade-offs:
  LGPL licence review, C++ integration surface, spline constraint coverage
  to verify against fixtures.
- **B. Custom solver** (TypeScript/Rust, LM on Jacobian): full control,
  diagnostics shaped to our UI, no licence surface. Trade-offs: constraint
  solver robustness (redundancy detection, dragging behaviour, spline
  tangency) is research-grade work; parity §3 solver behaviour is the
  hardest slice to match.
- **C. SolveSpace solver library**: proven, small. Trade-offs: GPL-3.0 —
  copyleft reaches distribution decisions; likely disqualifying, listed
  for completeness.

### 4. STEP / IGES / SAT exchange

- **A. Via OCCT** (recommended, follows kernel choice A): AP203/214/242
  STEP, IGES, SAT read/write in-kernel, assembly structure + colours +
  names. Trade-offs: AP242 semantic PMI coverage is partial; fidelity
  asserted per-fixture rather than assumed.
- **B. Dedicated translators** (commercial): deeper PMI/native-format
  reach. Trade-offs: cost/licence; only if customer-file fidelity demands.

### 5. Constraint/assembly solve (joints, motion)

- **A. Custom joint solver** (recommended): joints are a small, closed
  constraint vocabulary (parity §8); Newton solve over component
  transforms with limits/rest positions; contact sets as penalty
  constraints during drag. Trade-offs: over-constrained diagnostics are
  ours to build; motion-study dynamics stay kinematic (Fusion parity is
  kinematic-first too).
- **B. General physics engine** (Rapier/Bullet): contacts/dynamics free.
  Trade-offs: assembly positioning needs exact constraint satisfaction,
  physics engines give approximate resting states — wrong tool for joint
  definition, useful later for drop-test simulation.

### 6. Simulation FEA: CalculiX server vs alternatives

- **A. CalculiX** (recommended): open-source FEA (static, modal, thermal,
  buckling, nonlinear contact/plasticity), runs as server job, input deck
  generated from study setup, results parsed to contour fields.
  Trade-offs: GPL-2.0 (separate process, file-based interface — clean
  boundary), meshing pipeline still needed (see 7), fatigue/shape-opt are
  layers we build on top.
- **B. Code_Aster**: broader physics. Trade-offs: heavier install, French-
  origin docs/toolchain, steeper integration.
- **C. Custom FEA**: full control. Trade-offs: years to parity-grade
  element/contact robustness; only the shape-optimisation layer is
  sensibly custom (SIMP over CalculiX solves).

### 7. Meshing (simulation + CAM stock)

- **A. Gmsh** (recommended): tetrahedral/hex meshing, size fields, server
  binary. Trade-offs: GPL-2.0 separate-process boundary like CalculiX.
- **B. Netgen**: strong tet meshing. Trade-offs: LGPL, smaller community.
- **C. OCCT tessellation only**: enough for viewport/CAM visualisation,
  volumetric FEA mesh still needs A or B.

### 8. CAM toolpaths

- **A. Custom toolpath engine over OCCT geometry** (recommended path):
  2D operations first (contour/pocket/drill from profiles — tractable),
  3D finishing from tessellation + offset surfaces incrementally.
  Trade-offs: 3D adaptive clearing and 5-axis are the deepest algorithms
  in this plan; sequencing puts them late (below).
- **B. OpenCAMLib**: drop-cutter 3D finishing operations. Trade-offs:
  AGPL licence review, narrow operation set, still needs 2D/drilling/
  turning/post layers around it.
- **C. Commercial CAM kernel**: full operation set. Trade-offs: cost,
  licence, integration weight; revisit at CAM slice if A stalls.

### 9. T-spline / form sculpting, generative design, render

- Form: custom T-spline implementation (subdivision surface with
  T-junctions, creases, symmetry) converting to OCCT B-rep on finish —
  no maintained open-source T-spline library matches Fusion semantics;
  this is a deliberate custom build, sequenced after surface modelling.
- Generative: topology optimisation (SIMP) over the FEA stack (6A+7A),
  manufacturing constraints as filters/projections; outcome smoothing to
  B-rep via marching-cubes + surface fit. Custom build on chosen FEA.
- Render: **A. Blender Cycles headless** on server (recommended):
  production path tracing, scene exported from design + appearances.
  Trade-offs: heavyweight install, export fidelity for materials.
  **B. three.js path-tracing preview** client-side for interactive tier.
  Trade-offs: client GPU dependence; complements A as preview only.

### 10. Drawings projection

- **A. OCCT HLR** (hidden-line removal) server-side (recommended, follows
  kernel): projected edges with visibility classes → drawing views, DXF/
  DWG/PDF output. Trade-offs: HLR performance on large assemblies needs
  caching per view; dimension association is our layer on top.
- **B. Custom projection from tessellation**: fast, approximate silhouettes.
  Trade-offs: drawing-grade exact curves (circles stay circles) need A.

## File formats and fidelity

| Format | Direction | Fidelity contract |
| --- | --- | --- |
| Dockflow native (`.dockcad`, JSON document + caches) | read/write | Full: timeline, parameters, joints, materials, studies, setups, drawings links |
| STEP AP203/214/242 | read/write | Solids, assembly structure, names, colours; PMI per AP242 coverage, fixture-asserted |
| IGES | read/write | Surfaces/solids, trimmed-surface fidelity fixture-asserted |
| SAT (ACIS) | read/write | Solids via kernel exchange |
| Parasolid `.x_t` | read/write | Via kernel/translator coverage, fixture-asserted |
| Fusion `.f3d/.f3z` | import path below | Geometry + structure via STEP-grade fidelity |
| DWG/DXF | read/write | Sketch + drawing + flat pattern, layers/units preserved |
| STL / 3MF / OBJ / PLY | read/write | Mesh bodies; 3MF colour/material; refinement controls on export |
| SVG | read | Curves into sketch |
| PDF | write | Drawings + reports, vector output |
| glTF/USD | write | Visualisation interchange with appearances |

- **F3D fidelity path**: F3D is Autodesk's proprietary archive; the
  supported interchange route is STEP (geometry/structure/colours) plus
  DXF for sketches/flat patterns. Native Dockflow format is the
  history-preserving home format; import of F3D-exported STEP lands as
  base features ready for direct modelling and new parametric features.
- Every format row gets a round-trip fixture before its parity box flips:
  export → re-import (Dockflow and, where available, Fusion) → volume,
  area, centroid, topology counts compared within stated tolerance.

## Sequencing slices

Implementation works through `.agents/notes/requirements/fusion360.md` top-down; slices
below order the dependency-heavy foundations so each slice ships a usable
editor. Sketch + extrude first, per plan.

1. **Foundation**: design document + persistence + versions, panel shell
   (browser tree, timeline, toolbar/context/keybinding/omnibar
   contributions), viewport tier 1 with mesh-diff protocol, kernel worker
   pool, recompute pipeline skeleton. Kernel/solver/viewport ADRs land
   here, after the maintainer's dependency decisions.
2. **Sketch + extrude**: sketch planes, core geometry, full constraint set,
   dimensions (driving/driven), solver diagnostics, profiles; extrude
   (all extents/operations), revolve; mass properties; STEP/STL export.
   First end-to-end verified part against fixture corpus.
3. **Solid core**: fillet/chamfer, shell, draft, hole/thread, patterns,
   mirror, combine, split, thicken, primitives, reference geometry,
   parameters + expressions, timeline edit/suppress/reorder, topo-name
   reference repair.
4. **Assemblies**: components (internal/external), full joint set, motion
   drag, interference/clearance, exploded views, configurations.
5. **Surface + form**: surface feature set, stitch/trim/extend, then
   T-spline sculpting with B-rep conversion.
6. **Sheet metal**: rules, flanges, bends, unfold/refold, flat pattern +
   DXF + bend table, nesting.
7. **Drawings**: views via HLR, dimensions, GD&T, BOM/balloons, sheets/
   title blocks, PDF/DWG export.
8. **Materials/render/animation**: physical materials, appearances,
   decals/canvases, server render jobs, storyboards + video export.
9. **Simulation**: meshing + CalculiX studies (static → modal → thermal →
   buckling → nonlinear → fatigue), results UI, reports.
10. **CAM**: setups, tool library, 2D milling + drilling, post-processing,
    simulation; then 3D milling, turning, additive, probing/inspection.
11. **Generative + electronics**: topology optimisation outcomes,
    manufacturing constraints; PCB link, board outline, fit checks.
12. **Collaboration depth**: real-time presence/co-editing, branching/
    merge, public view links, API/add-ins — layered on the versioned
    document model from slice 1.

Each slice: parity boxes flipped only with named verification, contract
updated in the same change, `bun run verify` green, atomic commit.

## Verification

- **Fixture corpus** (`.dev/tests/fixtures/cad/`): canonical parts with
  reference values — bracket, housing with fillets/shell, gear blank,
  sheet-metal enclosure, assembly with joints — each with volume, surface
  area, centroid, inertia, and (where relevant) flat-pattern dimensions
  recorded from analytic calculation or Fusion itself.
- **Mass-properties gate**: every kernel/solver change runs the corpus;
  deviation beyond stated tolerance (default 1e-6 relative volume on
  analytic fixtures) fails the run.
- **Sketch-solver harness**: constraint sets with known solutions;
  DOF/redundant/conflict classification asserted, drag paths replayed.
- **Feature-matrix harness**: each feature kind on canonical inputs,
  including topo-name stability across upstream edits (reference survival
  rate asserted).
- **Round-trip harness**: STEP/DXF/STL export → import → geometry
  comparison; native save → load → identical recompute hashes.
- **Simulation harness**: cantilever beam + plate-with-hole vs analytic
  deflection/stress; mesh-convergence trend asserted.
- **CAM harness**: toolpath bounds inside stock, simulated stock-removal
  volume vs model, gouge check clean on fixtures.
- **Headless client checks**: panel opens, viewport renders fixture part,
  sketch drag + dimension edit round-trips through server (pwtest pattern).
- Smoke scripts (`.dev/scripts/cad-*-smoke.ts`) join `bun run verify` per slice,
  following the existing smoke-test convention.

## Hard limits and the supported path through each

- **Proprietary F3D history**: Fusion's native archive format is
  Autodesk-proprietary; interchange runs through STEP/DXF at
  geometry/structure fidelity (above), and Dockflow native format carries
  full parametric history for designs authored or rebuilt here.
- **Generative design compute**: Fusion runs generative studies on
  Autodesk cloud; Dockflow runs topology optimisation on the server job
  queue — outcome count and resolution scale with server capacity, jobs
  are cancellable and resumable, results attach to design versions.
- **CAM post processors**: posts are per-controller code generators;
  Dockflow ships a post library for common controllers (parity §13) with
  a post-customisation surface, and each post verifies against fixture
  G-code before its box flips. Machine-specific posts beyond the library
  are authored against that surface.
- **Native CAD formats** (SolidWorks/Inventor/CATIA/NX/Creo): geometry
  arrives via STEP/Parasolid/SAT interchange at fixture-asserted fidelity;
  feature history rebuilds in Dockflow's timeline from base features.
- **Electronics design**: schematic/layout authoring lives in the linked
  electronics tool; Dockflow owns the mechanical side — board outline,
  3D PCB fit, keep-outs, cooling — with two-way sync (parity §16).
- **Kernel robustness ceiling**: fillet/boolean edge cases follow the
  chosen kernel's capability; failures surface as named feature errors
  with last-good geometry preserved, and fixture failures drive the
  commercial-kernel revisit decision with evidence.
