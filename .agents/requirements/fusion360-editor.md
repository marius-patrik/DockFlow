# CAD editor (Fusion 360 parity) — umbrella contract <!-- req:fusion360-editor-0001 -->

Status: partial, implemented core. This file is the umbrella module <!-- req:fusion360-editor-0002 -->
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

## Goal <!-- req:fusion360-editor-0003 -->

Dockflow contains a complete parametric CAD editor: sketch → solid/surface/ <!-- req:fusion360-editor-0004 -->
form/sheet-metal modelling → assemblies with joints → simulation,
generative design, CAM, drawings, render, animation — one design document,
workspaces as panel modes, full Fusion 360 feature parity measured by
`.agents/requirements/fusion360.md`. The design document, its history, and every
computation live on the server; the client renders a tessellated viewport
and captures input (ADR-0017 server-processing rule).

## Panel contract <!-- req:fusion360-editor-0005 -->

- Panel id `cad`, per-design tabs `cad:<designId>`, component <!-- req:fusion360-editor-0006 -->
  `packages/client/src/panels/CadPanel.tsx`. Lazy chunk + idle prefetch like every panel; the 3D
  viewport library loads only inside the CAD chunk.
- Content-focused panel, no secondary header. Tools live in the titlebar via the hook/contribution systems: <!-- req:fusion360-editor-0007 -->
  - Global toolbar focused-target actions (`useToolbarFocus`): active <!-- req:fusion360-editor-0008 -->
    workspace command groups (Sketch / Solid / Surface / Form / Sheet Metal /
    Assemble / Inspect), selection-dependent actions first.
  - Context menu target-aware: viewport entities declare <!-- req:fusion360-editor-0009 -->
    `data-ctx-type="cad-face" | "cad-edge" | "cad-body" | "cad-component" |
    "cad-sketch-entity"` with ids; providers register per type.
  - Keybindings via the registry (`packages/client/src/lib/keybindings.ts`), Fusion-default <!-- req:fusion360-editor-0010 -->
    preset, rebindable, conflict-checked.
  - Omnibar contributions: every CAD command searchable, designs searchable. <!-- req:fusion360-editor-0011 -->
  - Status contributions: solver state (DOF / fully constrained), recompute <!-- req:fusion360-editor-0012 -->
    state, units, active component, job progress (sim/CAM/render).
- In-panel content surfaces (allowed, they are content): browser tree <!-- req:fusion360-editor-0013 -->
  (components/bodies/sketches/joints), timeline strip, feature dialog
  (inspector), parameters table, viewport canvas. Browser tree and timeline
  follow main-sidebar styling/behaviour; both dockable to secondary areas.
- Save via File menu / Cmd+S; autosave + recovery snapshots server-side; <!-- req:fusion360-editor-0014 -->
  revisioned save queue + `baseUpdatedAt` precondition (ADR-0027 pattern);
  account-epoch guard on every async completion.
- Everything persists localStorage (view state, camera, workspace layout) <!-- req:fusion360-editor-0015 -->
  + Postgres per account (design document in `cad_designs`, versions, libraries). <!-- req:fusion360-editor-0016 -->
- i18n EN/CS/SK from the first slice: every string through i18next, <!-- req:fusion360-editor-0017 -->
  locale-aware units/numbers. Accessibility from the first slice: keyboard
  operation, accessible tree/timeline, colour-independent state
  ([`cad-accessibility-i18n.md`](cad-accessibility-i18n.md)).
- Performance budgets: typing/dimension entry < 50 ms to paint, <!-- req:fusion360-editor-0018 -->
  sketch drag echoes locally at frame rate, panel open instant from
  prefetched chunk, viewport library outside the shell bundle.
- tRPC router `cad` (`packages/server/src/cad.ts` plus the <!-- req:fusion360-editor-0019 -->
  `packages/server/src/cad-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool.

## Parametric document model <!-- req:fusion360-editor-0020 -->

### Core idea <!-- req:fusion360-editor-0021 -->

The document is a **feature program**, not a bag of geometry. Authoritative <!-- req:fusion360-editor-0022 -->
state = ordered feature list + parameters + component structure. Solid
geometry is a derived cache: recompute replays features through the kernel
and stores tessellation + mass properties per feature. This mirrors
Fusion's timeline and makes versioning, configurations, and collaboration
tractable: diffs and merges operate on features, not B-rep bytes.
Types live in `packages/client/src/lib/cad-types.ts` (import-free,
server-safe); all slice fields are additive/optional so old designs
parse unchanged, and bounded zod in `packages/server/src/cad-input.ts`
validates the document at the boundary.

### Types (contract sketch, `packages/client/src/lib/cad-types.ts`, import-free, server-safe) <!-- req:fusion360-editor-0023 -->

The original contract sketch, retained as the document-shape record; <!-- req:fusion360-editor-0024 -->
the disposition column states how each clause stands against the
implemented types (`cad-types.ts` re-exporting `cad-types/part-*.ts`
plus the drawing/electronics/render/viewport/customisation type
modules). A clause marked open is a requirement not yet implemented
as sketched; superseded names what replaced it.

<!-- req:fusion360-editor-0025 -->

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

Clause disposition: <!-- req:fusion360-editor-0026 -->

- `CadDesign.id`/`name` — superseded in shape: identity and name are <!-- req:fusion360-editor-0027 -->
  the `cad_designs` row (`id`, `name`, owner, workspace); the document
  JSON itself carries no id/name pair.
- `units` — settled narrower: the document is millimetres only <!-- req:fusion360-editor-0028 -->
  (`units: 'mm'`); display units are a document setting
  (`CadDocumentSettings.displayUnit`: mm/cm/m/in/ft, fractional
  inches, precision), and parameter values carry their own unit and
  convert to mm.
- `standard: 'iso' | 'asme'` and `orientation: 'y-up' | 'z-up'` — <!-- req:fusion360-editor-0029 -->
  implemented as document settings (`CadDocumentMeta.settings`), not
  top-level design fields; drawings additionally carry their own
  sheet standard.
- `parameters`, `configurations` — implemented as optional <!-- req:fusion360-editor-0030 -->
  `parameters` / `configurations` (+ `activeConfigurationId`) on the
  design, additive so old designs parse unchanged.
- `root: ComponentDef` — superseded: there is no root component <!-- req:fusion360-editor-0031 -->
  object. The design holds a flat root `features` timeline plus
  optional `componentDefinitions`, `components` (instances),
  `bodies`, `rigidGroups`, `joints`, `motionLinks`, and
  `activeComponentId` (absent/`'root'` = root; new features land in
  the active component's timeline).
- `materials` / `appearances` — implemented as assignment fields, <!-- req:fusion360-editor-0032 -->
  not assignment arrays: `customMaterials` / `customAppearances`
  (library copies edited in place), `bodyMaterialId`,
  `componentMaterialIds`, `bodyAppearanceId`, per-face
  `faceAppearanceIds`, `appearanceFollowsMaterial`, plus `decals`
  and `canvases`.
- `studies` / `setups` / `drawings` / `storyboards` — implemented <!-- req:fusion360-editor-0033 -->
  as optional `simulationStudies`, `generativeStudies`, `camSetups`
  (+ `camTools`, `camOperationTemplates`), `drawings`,
  `storyboards`, and `renderScenes` / `renderGallery`, all persisted
  with the design document.
- `version` (schema version) — implemented as the literal <!-- req:fusion360-editor-0034 -->
  `version: 1` on the document plus the row-level schema-version
  column/check on `cad_designs`; version snapshots are hidden
  `cad_designs` rows carrying `versionInfo` (branch, author, source,
  content hash), with branch/reference-pin state in `versioning`.
- `ComponentDef` (`origin`, per-component `timeline`, `children`, <!-- req:fusion360-editor-0035 -->
  `joints`, `sheetMetalRuleId`) — superseded in shape by
  `CadComponentDefinition` + `CadComponentInstance` + design-level
  `joints`; sheet-metal rules are a design-level `sheetMetalRule`
  plus the rule library, not a per-component rule id. External and
  derived definitions resolve from saved designs at recompute, with
  reference pins in `versioning.referencePins`.
- `Feature` (generic `inputs: Record<string, FeatureInput>`, cached <!-- req:fusion360-editor-0036 -->
  `dependsOn`) — superseded: `CadFeature` is a discriminated union
  (`CadSketchFeature | CadSolidFeature`) whose per-kind fields are
  individually typed (dimensions as expression-capable fields,
  references as typed selector/id fields, options as enums/booleans/
  points); there is no generic `FeatureInput` record and no cached
  `dependsOn` on the feature — dependencies are derived on demand
  by `featureDependencies` (below).
- `EntityRef` / `topoName` — open (see Topological naming): no <!-- req:fusion360-editor-0037 -->
  `EntityRef` type or topo-name field exists in the implemented
  types; references today are feature/plane/section/host ids plus
  face/edge selectors, with dangling references listed and re-picked
  through lost-reference repair
  ([`cad-history-depth.md`](cad-history-depth.md)).

- **Expressions everywhere a number appears.** Dimensions, feature inputs, <!-- req:fusion360-editor-0038 -->
  joint limits, pattern counts reference user/model parameters by name;
  unit-aware evaluation server-side; circular references rejected with the
  cycle named.
- **Topological naming** is the known hard problem of parametric CAD: <!-- req:fusion360-editor-0039 -->
  references to faces/edges must survive upstream edits. Contract:
  every kernel result face/edge carries a persistent name derived
  from its generating feature + generation rule (e.g.
  `extrude7:side:profileEdge3`, `fillet2:blend:edgeA-edgeB`).
  References store the topo name; recompute resolves names against
  the new result; unresolvable references put the feature into a
  named error state with a re-pick UI (parity §9,
  [`cad-history-depth.md`](cad-history-depth.md) lost-reference
  repair). Name-generation rules are per-feature-kind and covered by
  the feature-matrix harness, which asserts topo-name stability
  across upstream edits (reference survival rate). Disposition:
  open — the naming rule, the examples, and the per-kind harness
  coverage are the requirement; the implemented reference layer is
  feature/plane/section/host ids + selectors with lost-reference
  listing/re-pick, and face/edge topo names are not yet generated
  or stored.
- **Dependency graph**: derived from references + parameter usage + <!-- req:fusion360-editor-0040 -->
  component structure (`featureDependencies`). Recompute is a
  topological walk from the earliest dirty feature; clean prefix
  results come from cache. Parameter edits dirty only features
  whose expressions reach that parameter. Disposition: the derived
  graph is implemented (`featureDependencies` in
  `packages/client/src/lib/cad/history-depth.ts`, projected as a
  server procedure); clean-prefix result caching is open — no
  per-feature result cache exists yet, recompute replays the
  timeline (see Recompute pipeline).
- **Timeline marker**: features after the marker are excluded from <!-- req:fusion360-editor-0041 -->
  recompute (rolled-back state); editing an early feature recomputes the
  suffix. Suppression is a per-feature flag honoured by recompute,
  configurations, and drawings.
- **Direct modelling** = features too, so history stays uniform. <!-- req:fusion360-editor-0042 -->
  History-off designs capture from current state when history turns
  on ([`cad-history-depth.md`](cad-history-depth.md)).
- **Configurations** override parameter values, suppression flags, <!-- req:fusion360-editor-0043 -->
  materials, and child-component choice per row; active configuration is a
  recompute input, never a document fork.
- **Assemblies**: component instances carry transform + optional joint set; <!-- req:fusion360-editor-0044 -->
  joints are features in the parent timeline; joint solve runs after
  component recompute, before tessellation assembly. External components
  reference another design + pinned version; update = re-pin + recompute.
- **Persistence**: Postgres `cad_designs` (document JSON, bounded-JSON zod <!-- req:fusion360-editor-0045 -->
  validation), `cad_versions` (snapshot per save), `cad_libraries`
  (materials/tools/rules per account), job tables for
  sim/CAM/render/generative. Geometry caches (B-rep blobs,
  tessellation) in server file storage keyed by feature-result
  hash — content-addressed, so unchanged features never recompute
  or re-tessellate. Disposition: superseded in shape — the only CAD
  table is `cad_designs`; version snapshots and recovery snapshots
  are hidden `cad_designs` rows, libraries and custom
  materials/tools/rules persist inside the design document (with
  account libraries resolved from the built-in catalogues + custom
  copies), and sim/CAM/render/generative job state attaches to the
  design version it ran against rather than separate job tables.
  Geometry is derived by the kernel on recompute and never stored,
  so there is no B-rep/tessellation cache today; if one is added it
  must be content-addressed by feature-result hash as sketched, and
  clean-prefix caching (above) is the open requirement that would
  introduce it.

### Recompute pipeline (server) <!-- req:fusion360-editor-0046 -->

1. Validate document + expressions; build dependency graph. <!-- req:fusion360-editor-0047 -->
2. Walk dirty features in topological (timeline) order; each feature <!-- req:fusion360-editor-0048 -->
   executes against the kernel (B-rep op) or solver (sketch) and
   yields B-rep result, topo-name map, mass properties, diagnostics
   (ok / warning / error). A pre-feature shape snapshot is kept per
   feature id (untrim restore).
3. Tessellate changed bodies at viewport quality; diff against the <!-- req:fusion360-editor-0049 -->
   client's known mesh hashes, so unchanged bodies send nothing.
   Per-body properties (volume/area/centroid/inertia/bbox) ride the
   result.
4. Stream results in order: feature states first (timeline <!-- req:fusion360-editor-0050 -->
   colours), then mesh diffs, then mass properties. The client
   reconciles optimistic echo.
5. Cache every feature result by hash(inputs + upstream hashes). <!-- req:fusion360-editor-0051 -->

Failure semantics: a failing feature stops its downstream branch, <!-- req:fusion360-editor-0052 -->
keeps last-good geometry visible with an error badge, and names the
cause (reference lost, boolean failure, solver conflict). The
document always saves; errors are states, not data loss. The kernel
result is authoritative: the viewport shows the recomputed body, and
a failed feature reports its diagnostic instead of silently keeping
stale geometry.

Disposition: steps 1–2 are implemented as stated except the <!-- req:fusion360-editor-0053 -->
topo-name map in the feature output, which is open with
topological naming above. The failure semantics are only partly
implemented: a failing feature records a named error state and the
previous shape is kept (`recompute_shape` in
`packages/server/src/cad/kernel.py`), but its downstream branch
does not stop — recompute continues applying later features to
that last-good shape, and a failure before any solid exists
re-raises and fails the whole recompute. Stopping the downstream
branch (and marking the features it blocks) is open. Step 3's
changed-bodies-only tessellation diffed against client mesh hashes,
step 4's stream order, and step 5's per-feature result caching by
hash(inputs + upstream hashes) are open requirements: today
recompute returns the full result (bodies, tessellation, mass
properties, feature states) in one response, with no mesh-hash diff
protocol and no result cache. The mesh-diff protocol is also the
transport the viewport tiers below consume, so the three clauses
land together.

## Sketch solver <!-- req:fusion360-editor-0054 -->

- Sketch = entities (line/arc/circle/ellipse/spline/conic/point/text) + <!-- req:fusion360-editor-0055 -->
  constraints (parity §3 full list) + dimensions (driving/driven).
- Solver: planegcs (FreeCAD PlaneGCS WASM) server-side <!-- req:fusion360-editor-0056 -->
  (`packages/server/src/cad/planegcs-solve.ts`), falling back
  whole-solve to the custom Levenberg-Marquardt solver over entity
  parameters (`packages/client/src/lib/cad/solve-sketch.ts`) when a
  constraint has no faithful planegcs mapping or the WASM solve
  fails — never partial. Warm-started from current positions so
  dragging stays continuous and predictable.
- Drag protocol: client echoes the dragged entity locally at frame rate and <!-- req:fusion360-editor-0057 -->
  streams pointer positions (throttled, latest-wins); server solves and
  returns solved entity positions; client reconciles. Under-constrained
  drags move the least-constrained DOF: the solver minimises
  displacement from the drag-start pose subject to constraints +
  cursor target, so dragging stays continuous and predictable.
  Disposition: open in that form. A drag bypasses planegcs and
  runs the LM solver (`planegcs-solve.ts`), warm-started from the
  current pose with the drag point added as a fix/residual row
  (`solve-sketch.ts`); the cost is constraint + drag residuals
  only, with no displacement-from-drag-start term, and the drag
  target carries no drag-start pose. Warm-start continuity is
  implemented; displacement minimisation is not.
- Diagnostics are first-class outputs: DOF count, redundant set, <!-- req:fusion360-editor-0058 -->
  conflicting set, fully-constrained flag — computed from Jacobian
  rank (rank gives DOF; row dependence gives the redundant set;
  nullspace parameters give the unconstrained entities). Sketch
  solving precedes solid recompute; conflicts surface as
  diagnostics, never as silent constraint drops.
- Profiles (closed regions, islands) derived server-side after each <!-- req:fusion360-editor-0059 -->
  solve; profile identity is stable across small edits (region
  signature from bounding entity ids) so extrude references survive
  sketch tweaks. Disposition: open. Profiles are derived on demand
  by `sketchHealth` (`sketch-geometry/part-02.ts`: connected
  components by shared endpoints, with closed/area/nesting depth),
  and `SketchProfile` carries only entity indexes, closed, area,
  and depth — no region signature. Sketch entities have no ids
  (references are by index), so there are no bounding entity ids
  to sign with, and solid features reference the sketch
  (`sketchId`), not a profile region.
- Projected geometry enters the sketch as reference entities bound <!-- req:fusion360-editor-0060 -->
  to topo names; recompute re-projects before solving, so a
  projection follows its source face/edge across upstream edits.
  Disposition: open in topo-name form — projected/reference
  geometry exists as reference entities, but binding them to topo
  names and re-projecting before solving lands with topological
  naming above; until then a projection whose source reference is
  lost surfaces through lost-reference repair like any other
  dangling reference.

## B-rep kernel strategy <!-- req:fusion360-editor-0061 -->

- One kernel owns all solid/surface geometry: booleans, fillets/chamfers, <!-- req:fusion360-editor-0062 -->
  shell, draft, sweep/loft, thicken, stitch, STEP/IGES/SAT exchange,
  tessellation, mass properties. Feature implementations are thin,
  uniform wrappers: inputs → kernel op → named result.
- The kernel is server-side OpenCascade (OCCT) in a Python worker <!-- req:fusion360-editor-0063 -->
  pool (`packages/server/src/cad/kernel.py`, ADR-0029): separate
  processes, crash-isolated, memory/time capped per job. A kernel
  crash fails one recompute with a named error; the API process and
  document stay intact. Disposition: the pool contract is
  implemented as one warm worker today (`cad-kernel.ts`: JSON-lines
  protocol, per-request timeout, response size cap, crash fails the
  pending recompute only); widening to multiple workers is a
  capacity change under the same contract, not a new decision.
- Caps before buffering: the caps-before-buffering rule applies to <!-- req:fusion360-editor-0064 -->
  import files and job outputs — declared/actual sizes are checked
  before bodies are buffered, kernel responses are size-capped
  before parsing, and an over-cap import or job output is refused
  with a named error rather than truncated. Disposition: partial.
  Implemented: import request bodies are capped at the edge
  (`capRequestBody`, 64 MB on the tRPC/MCP routes — declared
  content-length refused pre-read, streaming read cancelled when
  the cap is crossed), the base64 import payload is length-checked
  by zod before decoding (`cad-import.ts`), kernel responses are
  capped at 128 MB as chunks accumulate and the worker is killed
  with a named error before any over-cap content is parsed
  (`cad-kernel.ts`; the JSON-lines protocol carries no declared
  size to check earlier), and exports over 96 MB are refused with
  a named error before base64 encoding (`cad-export.ts`). Open:
  that export cap is checked after the bytes are generated, not
  before buffering; sim/CAM/render/generative job outputs have no
  named pre-buffer cap; and the mesh/sketch import entity caps
  (300k triangles, 20k sketch entities, stored-mesh document
  bound) truncate with a warning instead of refusing.
- Determinism: same document + same kernel version ⇒ identical mass <!-- req:fusion360-editor-0065 -->
  properties; the kernel version is recorded per design version so
  upgrades are auditable and re-verifiable against the fixture
  corpus. Disposition: determinism is the standing requirement;
  recording the kernel version on each design-version snapshot is
  open — snapshot metadata today records branch/author/source/
  content hash, not the kernel version that recomputed it.
- Precision contract: modelling tolerance stated per operation; STEP <!-- req:fusion360-editor-0066 -->
  round-trip tolerance asserted by harness (parity §20).

## Server-processing split <!-- req:fusion360-editor-0067 -->

<!-- req:fusion360-editor-0068 -->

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

- **Viewport**: three.js in the CAD chunk; shaded + edges, picking, <!-- req:fusion360-editor-0069 -->
  section planes, sketch overlay ([`cad-viewport.md`](cad-viewport.md)).
- **Viewport client tiers**: (1) full WebGL viewport — shaded + <!-- req:fusion360-editor-0070 -->
  edges, picking, section planes, sketch overlay; (2) reduced tier
  for weak GPUs — lower tessellation LOD, no shadows/AO, same
  picking contract; (3) static tier — server-rendered images +
  browser tree for view-only share links. Tier selection is
  automatic with a manual override setting; all tiers consume the
  same mesh-diff protocol. Disposition: tier 1 is implemented;
  tiers 2–3, automatic selection with manual override, and the
  shared mesh-diff protocol are open (the protocol clause is the
  recompute step 3–4 requirement above). A reduced/static tier must
  not fork the picking or selection contract.
- **Tessellation pipeline**: the server tessellates per body with <!-- req:fusion360-editor-0071 -->
  deflection tolerance tied to zoom/LOD tier; meshes carry per-face
  ids so picking maps pixels → face/edge topo names; edge polylines
  ship alongside triangles; updates are hash-diffed per body
  (unchanged bodies send nothing). Large assemblies stream
  component-by-component, visible-first. Disposition: per-body
  tessellation with edges and picking against mesh ids is
  implemented; zoom/LOD-tied deflection tolerance, per-face ids
  resolving to topo names (open with topological naming), hash-
  diffed updates, and visible-first component streaming are open.
- **Jobs**: simulation, generative, CAM generation, render, batch <!-- req:fusion360-editor-0072 -->
  export run as server jobs with progress/cancel over websocket;
  results attach to the design version they ran against.
  Disposition: job registries with progress/cancel and
  version-attached results are implemented per surface (generative,
  CAM, render queues); carrying job progress over the websocket
  channel uniformly, rather than per-surface polling/procedure
  calls, is open.
- **Render row disposition**: the split table's render row originally <!-- req:fusion360-editor-0073 -->
  read "path-traced jobs"; it is superseded by the implemented
  deterministic server rasterizer (see decision 9). Path tracing
  (Cycles headless or client preview) is not adopted; re-adopting it
  is a new dependency decision, not a silent upgrade.

## Dependency decisions 4–10 — disposition <!-- req:fusion360-editor-0074 -->

Decisions 1–3 are settled and recorded where they apply above: <!-- req:fusion360-editor-0075 -->
1. B-rep kernel = server-native OpenCascade (OCCT) Python worker, <!-- req:fusion360-editor-0076 -->
ADR-0029 (OpenCascade WASM and commercial kernels not adopted; <!-- req:fusion360-editor-0077 -->
commercial revisit under Hard limits). 2. Viewport = three.js
(Babylon.js and custom WebGL/WebGPU not adopted). 3. Sketch solver =
planegcs WASM with whole-solve fallback to the custom
Levenberg-Marquardt solver (SolveSpace's GPL-3.0 solver not adopted).
Decisions 4–10 below keep their original option sets,
recommendations, and licence notes, each with its disposition:
settled (chosen option named), superseded (by what was built
instead), or open (still a maintainer decision). Nothing marked
open is installed or chosen; adopting it follows the repo rule —
propose with trade-offs, maintainer picks, an ADR records it.

### 4. STEP / IGES / SAT exchange — settled (A) for STEP/IGES; SAT open <!-- req:fusion360-editor-0078 -->

- **A. Via OCCT** (recommended, follows kernel choice 1): <!-- req:fusion360-editor-0079 -->
  AP203/214/242 STEP, IGES, SAT read/write in-kernel, assembly
  structure + colours + names. Trade-offs: AP242 semantic PMI
  coverage is partial; fidelity asserted per-fixture rather than
  assumed.
- **B. Dedicated translators** (commercial): deeper PMI/native-format <!-- req:fusion360-editor-0080 -->
  reach. Trade-offs: cost/licence; only if customer-file fidelity
  demands.
- Disposition: A is settled and implemented for STEP <!-- req:fusion360-editor-0081 -->
  (AP203/AP214/AP242 via OCCT XCAF: solids, assembly structure,
  instance names, per-body colours) and IGES (OCCT reader/writer,
  surfaces/solids), fixture-asserted per
  [`cad-import.md`](cad-import.md) / [`cad-export.md`](cad-export.md);
  AP242 semantic PMI remains partial and is asserted per fixture,
  not assumed. The SAT leg of A is not realised: OCCT has no ACIS
  kernel, so SAT/ACIS (and Parasolid) are status-only formats
  refused plainly with STEP as the supported route. Adopting B for
  SAT/Parasolid/native-format reach, or a licensed ACIS/Parasolid
  kernel, remains an open maintainer decision.

### 5. Constraint/assembly solve (joints, motion) — settled (A) <!-- req:fusion360-editor-0082 -->

- **A. Custom joint solver** (recommended): joints are a small, <!-- req:fusion360-editor-0083 -->
  closed constraint vocabulary (parity §8); Newton solve over
  component transforms with limits/rest positions; contact sets as
  penalty constraints during drag. Trade-offs: over-constrained
  diagnostics are ours to build; motion-study dynamics stay
  kinematic (Fusion parity is kinematic-first too).
- **B. General physics engine** (Rapier/Bullet): contacts/dynamics <!-- req:fusion360-editor-0084 -->
  free. Trade-offs: assembly positioning needs exact constraint
  satisfaction, physics engines give approximate resting states —
  wrong tool for joint definition, useful later for drop-test
  simulation.
- Disposition: A is settled and implemented <!-- req:fusion360-editor-0085 -->
  (`packages/client/src/lib/cad/assembly.ts` + contact sets: full
  joint set with limits/rest/drive, motion-link ratio coupling,
  over-constraint diagnostics, interference/clearance from the OCCT
  compound). No physics engine is adopted for joint definition;
  B remains available later for drop-test/explicit dynamics under
  decision 6, as a new dependency decision.

### 6. Simulation FEA: CalculiX server vs alternatives — superseded; revisit open <!-- req:fusion360-editor-0086 -->

- **A. CalculiX** (recommended): open-source FEA (static, modal, <!-- req:fusion360-editor-0087 -->
  thermal, buckling, nonlinear contact/plasticity), runs as server
  job, input deck generated from study setup, results parsed to
  contour fields. Trade-offs: GPL-2.0 (separate process, file-based
  interface — clean boundary), meshing pipeline still needed (see
  7), fatigue/shape-opt are layers we build on top.
- **B. Code_Aster**: broader physics. Trade-offs: heavier install, <!-- req:fusion360-editor-0088 -->
  French-origin docs/toolchain, steeper integration.
- **C. Custom FEA**: full control. Trade-offs: years to parity-grade <!-- req:fusion360-editor-0089 -->
  element/contact robustness; only the shape-optimisation layer is
  sensibly custom (SIMP over CalculiX solves).
- Disposition: superseded by C in a bounded form — neither CalculiX <!-- req:fusion360-editor-0090 -->
  nor Code_Aster is adopted. The implemented solver is a custom
  structured voxel hex-8 FEA over the recomputed mesh
  (`packages/client/src/lib/cad/simulation.ts`: static,
  nonlinear-secant, modal, thermal steady/transient, thermal-stress,
  buckling, fatigue, shape-optimisation studies, penalty contacts,
  connectors, mesh convergence, analytic cantilever/thermal/modal
  verification). The GPL-2.0 process-boundary note for A is retained
  because adopting CalculiX remains the open revisit path if
  fixture fidelity (element/contact robustness beyond the voxel
  model) demands it; that adoption is a maintainer dependency
  decision with the meshing decision (7) attached.

### 7. Meshing (simulation + CAM stock) — superseded for current surfaces; volumetric meshing open <!-- req:fusion360-editor-0091 -->

- **A. Gmsh** (recommended): tetrahedral/hex meshing, size fields, <!-- req:fusion360-editor-0092 -->
  server binary. Trade-offs: GPL-2.0 separate-process boundary like
  CalculiX.
- **B. Netgen**: strong tet meshing. Trade-offs: LGPL, smaller <!-- req:fusion360-editor-0093 -->
  community.
- **C. OCCT tessellation only**: enough for viewport/CAM <!-- req:fusion360-editor-0094 -->
  visualisation; volumetric FEA mesh still needs A or B.
- Disposition: superseded for the implemented surfaces — neither <!-- req:fusion360-editor-0095 -->
  Gmsh nor Netgen is adopted. Simulation meshes are the structured
  voxel grid of decision 6 (divisions along the longest bbox axis,
  mesh-quality/convergence reporting), and viewport/CAM surfaces use
  OCCT tessellation (option C) plus heightmap stock simulation.
  Body-conforming tetrahedral/hex meshing with size fields remains
  open and is decided together with any CalculiX adoption (6A);
  the GPL-2.0 (Gmsh) vs LGPL (Netgen) licence trade-off above is
  the record for that decision.

### 8. CAM toolpaths — settled (A); commercial revisit open <!-- req:fusion360-editor-0096 -->

- **A. Custom toolpath engine over OCCT geometry** (recommended <!-- req:fusion360-editor-0097 -->
  path): 2D operations first (contour/pocket/drill from profiles —
  tractable), 3D finishing from tessellation + offset surfaces
  incrementally. Trade-offs: 3D adaptive clearing and 5-axis are
  the deepest algorithms in this plan; sequencing puts them late.
- **B. OpenCAMLib**: drop-cutter 3D finishing operations. <!-- req:fusion360-editor-0098 -->
  Trade-offs: AGPL licence review, narrow operation set, still
  needs 2D/drilling/turning/post layers around it.
- **C. Commercial CAM kernel**: full operation set. Trade-offs: <!-- req:fusion360-editor-0099 -->
  cost, licence, integration weight; revisit at CAM slice if A
  stalls.
- Disposition: A is settled and implemented beyond the 2D-first <!-- req:fusion360-editor-0100 -->
  staging (`packages/client/src/lib/cad/cam.ts`,
  `cam-surface.ts`, `cam-turning.ts`, `cam-additive.ts`: 2D milling
  and drilling, trochoidal adaptive clearing, 3D finishing
  strategies, 3+2 indexed and simultaneous multi-axis contour,
  turning, additive/cutting/inspection, heightmap stock-removal
  simulation with gouge checks). OpenCAMLib is not adopted (the
  AGPL review was never needed); C remains the open revisit if the
  custom engine stalls on a parity operation, decided with fixture
  evidence like the kernel revisit under Hard limits.

### 9. T-spline / form sculpting, generative design, render — form settled custom; generative settled on the voxel stack; render superseded <!-- req:fusion360-editor-0101 -->

- Form: custom T-spline implementation (subdivision surface with <!-- req:fusion360-editor-0102 -->
  T-junctions, creases, symmetry) converting to OCCT B-rep on
  finish — no maintained open-source T-spline library matches
  Fusion semantics; this is a deliberate custom build, sequenced
  after surface modelling.
- Generative: topology optimisation (SIMP) over the FEA stack <!-- req:fusion360-editor-0103 -->
  (6A+7A), manufacturing constraints as filters/projections;
  outcome smoothing to B-rep via marching-cubes + surface fit.
  Custom build on chosen FEA.
- Render: **A. Blender Cycles headless** on server (recommended): <!-- req:fusion360-editor-0104 -->
  production path tracing, scene exported from design +
  appearances. Trade-offs: heavyweight install, export fidelity for
  materials. **B. three.js path-tracing preview** client-side for
  interactive tier. Trade-offs: client GPU dependence; complements
  A as preview only.
- Disposition, form: settled custom and implemented <!-- req:fusion360-editor-0105 -->
  (`packages/client/src/lib/cad/form.ts`; honest remainders —
  true T-junction refinement, exact B-rep→form conversion,
  defect-free star/T-junctions — are tracked as remainder work, see
  [`cad-form.md`](cad-form.md)).
- Disposition, generative: settled custom, with the premise <!-- req:fusion360-editor-0106 -->
  superseded — SIMP runs over the implemented voxel FEA stack of
  decision 6, not over CalculiX+Gmsh (6A+7A), because those were
  not adopted. Manufacturing constraints are filters (additive
  overhang, milling tool access/min radius, casting/die draw);
  outcome-to-design lands as grouped run-length box features, which
  supersedes the marching-cubes + surface-fit smoothing sketched
  above until a surface-fit outcome is separately required.
- Disposition, render: superseded — neither Cycles headless (A) <!-- req:fusion360-editor-0107 -->
  nor a three.js path-tracing preview (B) is adopted. The
  implemented renderer is a deterministic server rasterizer
  (physical appearances, procedural/custom-image environments,
  ground shadow catcher, planar reflections, depth of field,
  supersampling; batch queue with progress/cancel, turntable and
  storyboard publish). True HDRI image-based lighting remains
  depth; adopting path tracing (A or B) is an open maintainer
  dependency decision, with the heavyweight-install and
  client-GPU trade-offs above as its record.

### 10. Drawings projection — superseded for now (B implemented); exact-curve HLR open <!-- req:fusion360-editor-0108 -->

- **A. OCCT HLR** (hidden-line removal) server-side (recommended, <!-- req:fusion360-editor-0109 -->
  follows kernel): projected edges with visibility classes →
  drawing views, DXF/DWG/PDF output. Trade-offs: HLR performance on
  large assemblies needs caching per view; dimension association is
  our layer on top.
- **B. Custom projection from tessellation**: fast, approximate <!-- req:fusion360-editor-0110 -->
  silhouettes. Trade-offs: drawing-grade exact curves (circles
  stay circles) need A.
- Disposition: B is what was built — drawings project server-side <!-- req:fusion360-editor-0111 -->
  from the recompute mesh (`packages/client/src/lib/cad/drawings.ts`:
  feature/silhouette/tangent edges, midpoint-occlusion hidden
  lines, shaded faces; dimension association, GD&T, BOM/tables are
  our layer, as A also assumed). A remains the open upgrade path
  for exact-curve OCCT HLR (circles staying circles), recorded in
  [`fusion360.md`](fusion360.md) §14; adopting it needs the per-view
  caching its trade-off names. DWG binary writing is likewise
  remaining depth; layered DXF/SVG/vector PDF are implemented.

## File formats and fidelity <!-- req:fusion360-editor-0112 -->

Exact import/export contracts: [`cad-import.md`](cad-import.md), <!-- req:fusion360-editor-0113 -->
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

## Verification <!-- req:fusion360-editor-0114 -->

- **Fixture corpus**: canonical parts with reference values — bracket, housing with fillets/shell, gear blank, <!-- req:fusion360-editor-0115 -->
  sheet-metal enclosure, assembly with joints — each with volume, surface
  area, centroid, inertia, and (where relevant) flat-pattern dimensions
  recorded from analytic calculation or Fusion itself.
- **Mass-properties gate**: every kernel/solver change runs the corpus; <!-- req:fusion360-editor-0116 -->
  deviation beyond stated tolerance (default 1e-6 relative volume on
  analytic fixtures) fails the run.
- **Sketch-solver harness**: constraint sets with known solutions; <!-- req:fusion360-editor-0117 -->
  DOF/redundant/conflict classification asserted, drag paths replayed.
- **Feature-matrix harness**: each feature kind on canonical inputs, <!-- req:fusion360-editor-0118 -->
  including topo-name stability across upstream edits (reference
  survival rate asserted) once topo names land.
- **Round-trip harness**: STEP/DXF/STL export → import → geometry <!-- req:fusion360-editor-0119 -->
  comparison; native save → load → identical recompute hashes.
- **Simulation harness**: cantilever beam + plate-with-hole vs analytic <!-- req:fusion360-editor-0120 -->
  deflection/stress; mesh-convergence trend asserted.
- **CAM harness**: toolpath bounds inside stock, simulated stock-removal <!-- req:fusion360-editor-0121 -->
  volume vs model, gouge check clean on fixtures.
- **Headless client checks**: panel opens, viewport renders fixture part, <!-- req:fusion360-editor-0122 -->
  sketch drag + dimension edit round-trips through server.
- `.dev/scripts/cad-smoke.ts` and `.dev/scripts/cad-solver-smoke.ts` <!-- req:fusion360-editor-0123 -->
  exercise the kernel, solver and MCP projection; a parity box flips
  only on end-to-end verification.

## Hard limits and the supported path through each <!-- req:fusion360-editor-0124 -->

- **Proprietary F3D history**: interchange runs through STEP/DXF at <!-- req:fusion360-editor-0125 -->
  geometry/structure fidelity; the native design document carries
  full parametric history.
- **Generative design compute**: topology optimisation runs on the <!-- req:fusion360-editor-0126 -->
  server job queue — outcome count and resolution scale with server
  capacity, jobs are cancellable and resumable, results attach to
  design versions.
- **CAM post processors**: posts are per-controller code generators; <!-- req:fusion360-editor-0127 -->
  Dockflow ships a post library for common controllers (parity §13)
  with a post-customisation surface, and each post verifies against
  fixture G-code before its box flips. Machine-specific posts beyond
  the library are authored against that surface. Disposition: the
  library is implemented (Fanuc/Haas/Mazak/GRBL/Marlin posts with
  canned cycles where supported, rotary/lathe/probe output, program
  number/comments/tool-change/coolant options); the
  post-customisation surface — a supported way to author or adjust a
  machine-specific post without forking the generator — is open,
  and machine-specific posts beyond the library are authored against
  it once it exists, each still fixture-G-code-verified.
- **Native CAD formats** (SolidWorks/Inventor/CATIA/NX/Creo): geometry <!-- req:fusion360-editor-0128 -->
  arrives via STEP/Parasolid/SAT interchange at fixture-asserted fidelity;
  feature history rebuilds in the timeline from base features.
- **Electronics design**: schematic/layout authoring lives in the linked <!-- req:fusion360-editor-0129 -->
  electronics tool; Dockflow owns the mechanical side — board outline,
  3D PCB fit, keep-outs, cooling — with two-way sync (parity §16).
- **Kernel robustness ceiling**: fillet/boolean edge cases follow the <!-- req:fusion360-editor-0130 -->
  chosen kernel's capability; failures surface as named feature errors
  with last-good geometry preserved, and fixture failures drive the
  commercial-kernel revisit decision with evidence. That revisit
  (decision 1 option C: Parasolid / ACIS / C3D, and decision 4
  option B translators) is an open maintainer decision triggered by
  named fixture failures, not by anecdote; until it is taken, the
  supported path is the named-error/last-good-geometry behaviour
  above.
