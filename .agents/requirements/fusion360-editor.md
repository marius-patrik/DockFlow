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
  `plugins/cad/components/CadPanel.tsx`. Lazy chunk + idle prefetch like every panel; the 3D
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
Types live in `plugins/cad/functions/cad-types.ts` (import-free,
server-safe); all slice fields are additive/optional so old designs
parse unchanged, and bounded zod in `packages/server/src/cad-input.ts`
validates the document at the boundary.

### Types (contract sketch, `plugins/cad/functions/cad-types.ts`, import-free, server-safe) <!-- req:fusion360-editor-0023 -->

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
  `plugins/cad/functions/history-depth.ts`, projected as a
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
  parameters (`plugins/cad/functions/solve-sketch.ts`) when a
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
| Document, history, parameters | authoritative, Postgres | view model + optimistic echo | <!-- req:fusion360-editor-0131 -->
| Sketch solver | solves, diagnostics | drag echo, glyph/dimension rendering | <!-- req:fusion360-editor-0132 -->
| B-rep kernel | all modelling ops, worker pool | — | <!-- req:fusion360-editor-0133 -->
| Tessellation | mesh generation, LOD tiers, diffs | GPU render, picking against mesh ids | <!-- req:fusion360-editor-0134 -->
| Mass properties / measure / inspect | computed from B-rep | display, markers | <!-- req:fusion360-editor-0135 -->
| Simulation / generative | meshing + solve jobs, result fields | contour rendering from streamed fields | <!-- req:fusion360-editor-0136 -->
| CAM | toolpaths, simulation, post-processing | toolpath line rendering, stock preview | <!-- req:fusion360-editor-0137 -->
| Drawings | view projection, dimension values, PDF/DWG | sheet rendering, annotation placement input | <!-- req:fusion360-editor-0138 -->
| Render | deterministic server rasterizer jobs | progressive preview display | <!-- req:fusion360-editor-0139 -->
| Import/export | all format conversion | file pick, download | <!-- req:fusion360-editor-0140 -->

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
  (`plugins/cad/functions/assembly.ts` + contact sets: full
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
  (`plugins/cad/functions/simulation.ts`: static,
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
  staging (`plugins/cad/functions/cam.ts`,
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
  from the recompute mesh (`plugins/cad/functions/drawings.ts`:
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

## Preserved contract detail (former plan: fusion360-editor.md; disposition: preserved) <!-- req:fusion360-editor-0131 -->

Contract detail from the former plan that the rows above do not carry <!-- req:fusion360-editor-0132 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Plan + contract: CAD editor (Fusion 360 parity) <!-- req:fusion360-editor-0133 -->

Status: slice 1 landed 2026-12-27 (sketch+extrude, OCCT worker, STEP, <!-- req:fusion360-editor-0134 -->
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
+ custom-image environments, rotation/exposure/background, ground <!-- req:fusion360-editor-0135 -->
shadow catcher + planar reflections, focal-length camera + depth of <!-- req:fusion360-editor-0136 -->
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
+ cad-smoke checks); slice 17 landed 2026-12-27 (Accessibility §18 <!-- req:fusion360-editor-0137 -->
complete + i18n §19 core, contract <!-- req:fusion360-editor-0138 -->
`.agents/requirements/cad-accessibility-i18n.md`: prefs + design/component/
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
landed 2026-12-27 (Verification §20 complete, fixture corpus bracket/housing/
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
`.agents/requirements/fusion360.md` (720 items). Positive statements only;

choice below is flagged for the maintainer** — recommendations carry trade-offs and <!-- req:fusion360-editor-0139 -->
land only after that decision (repo rule: discuss dependencies first).

- Panel id `cad`, per-design tabs `cad:<designId>` (Document-panel pattern: <!-- req:fusion360-editor-0140 -->
  `document:<path>`). Lazy chunk + idle prefetch like every panel; the 3D

- Content-focused panel, no secondary header (maintainer rule). Tools live in <!-- req:fusion360-editor-0141 -->
  the titlebar via the hook/contribution systems:

  + Postgres per account (design document, versions, libraries). <!-- req:fusion360-editor-0142 -->

  operation, accessible tree/timeline, colour-independent state. <!-- req:fusion360-editor-0143 -->
- Performance budgets (repo rule): typing/dimension entry < 50 ms to paint, <!-- req:fusion360-editor-0144 -->

#### Types (contract sketch, `packages/client/src/lib/cad-types.ts`, import-free, server-safe) <!-- req:fusion360-editor-0145 -->

  references to faces/edges must survive upstream edits. Contract: every <!-- req:fusion360-editor-0146 -->
  kernel result face/edge carries a persistent name derived from its
  generating feature + generation rule (e.g. `extrude7:side:profileEdge3`,
  `fillet2:blend:edgeA-edgeB`). References store the topo name; recompute
  resolves names against the new result; unresolvable references put the
  feature into a named error state with a re-pick UI (parity §9). Name
  generation rules are per-feature-kind and covered by the feature-matrix
  harness.
- **Dependency graph**: `dependsOn` derived from references + parameter <!-- req:fusion360-editor-0147 -->
  usage + component structure. Recompute = topological walk from the
  earliest dirty feature; clean prefix results come from cache. Parameter
  edit dirties only features whose expressions reach that parameter.

- **Direct modelling** = features too: press-pull/offset/delete-face record <!-- req:fusion360-editor-0148 -->
  as `directEdit` features in the timeline, so history stays uniform.
  History-off designs store a single `base` feature per body plus direct
  edits; turning history on starts capturing from current state.

  validation like other opaque inputs), `cad_versions` (snapshot per save),
  `cad_libraries` (materials/tools/rules per account), job tables for
  sim/CAM/render/generative. Geometry caches (B-rep blobs, tessellation)
  in server file storage keyed by feature-result hash — content-addressed,
  so unchanged features never recompute or re-tessellate.

2. Walk dirty features in topological order; each feature executes against <!-- req:fusion360-editor-0149 -->
   the kernel (B-rep op) or solver (sketch) and yields: B-rep result,
   topo-name map, mass properties, diagnostics (ok / warning / error).
3. Tessellate changed bodies at viewport quality; diff against client's <!-- req:fusion360-editor-0150 -->
   known mesh hashes.
4. Stream results: feature states first (timeline colours), then mesh <!-- req:fusion360-editor-0151 -->
   diffs, then mass properties. Client reconciles optimistic echo.

Failure semantics: a failing feature stops its downstream branch, keeps <!-- req:fusion360-editor-0152 -->
last-good geometry visible with an error badge, and names the cause
(reference lost, boolean failure, solver conflict). The document always
saves; errors are states, not data loss.

- Solver = geometric constraint solver over entity parameters: numeric <!-- req:fusion360-editor-0153 -->
  Newton / Levenberg-Marquardt on the constraint Jacobian, warm-started
  from current positions so dragging stays continuous and predictable.

  drags move the least-constrained DOF (solver minimises displacement from
  drag-start pose subject to constraints + cursor target).

  conflicting set, fully-constrained flag — computed from Jacobian rank.
- Profiles (closed regions, islands) derived server-side after each solve; <!-- req:fusion360-editor-0154 -->
  profile identity is stable across small edits (region signature from
  bounding entity ids) so extrude references survive sketch tweaks.
- Projected geometry enters the sketch as reference entities bound to <!-- req:fusion360-editor-0155 -->
  topo names; recompute re-projects before solving.

- Kernel calls run in a **server worker pool** (separate processes, <!-- req:fusion360-editor-0156 -->
  crash-isolated, memory/time capped per job — caps-before-buffering rule
  applies to import files and job outputs). A kernel crash fails one
  recompute with a named error; the API process and document stay intact.

  properties; kernel version recorded per design version so upgrades are
  auditable and re-verifiable against the fixture corpus.

<!-- req:fusion360-editor-0157 -->

| Render | path-traced jobs | progressive preview display |

- **Viewport client tiers**: (1) full WebGL viewport — shaded + edges, <!-- req:fusion360-editor-0158 -->
  picking, section planes, sketch overlay; (2) reduced tier for weak GPUs —
  lower tessellation LOD, no shadows/AO, same picking contract; (3) static
  tier — server-rendered images + browser tree for view-only share links.
  Tier selection is automatic with a manual override setting; all tiers
  consume the same mesh-diff protocol.
- **Tessellation pipeline**: server tessellates per body with deflection <!-- req:fusion360-editor-0159 -->
  tolerance tied to zoom/LOD tier; meshes carry per-face ids so picking
  maps pixels → face/edge topo names; edge polylines ship alongside
  triangles; updates are hash-diffed per body (unchanged bodies send
  nothing). Large assemblies stream component-by-component, visible-first.
- **Jobs**: simulation, generative, CAM generation, render, batch export <!-- req:fusion360-editor-0160 -->
  run as server jobs with progress/cancel over websocket; results attach
  to the design version they ran against.

Nothing below is installed or chosen. Recommendation first in each row, <!-- req:fusion360-editor-0161 -->
trade-offs stated; the maintainer picks, then an ADR records the decision.

#### 1. B-rep kernel: server-native OpenCascade (OCCT) vs OpenCascade WASM <!-- req:fusion360-editor-0162 -->

- **A. Server-native OCCT** (recommended): OCCT as a native library in a <!-- req:fusion360-editor-0163 -->
  server worker (C++ sidecar process, or Rust/Go bindings). Full kernel:
  booleans, fillets, sweep/loft, STEP/IGES/SAT, tessellation, mass props.
  Matches the server-processing rule exactly; client stays frontend-only;
  worker isolation contains crashes; native speed for assemblies.
  Trade-offs: new native toolchain on the VM (build OCCT or take distro
  packages), sidecar IPC protocol to design, deployment weight in
  `ensure-stack.sh` self-recovery.
- **B. OpenCascade WASM** (opencascade.js) in the browser: zero server <!-- req:fusion360-editor-0164 -->
  native deps, instant local recompute, works offline. Trade-offs:
  violates the server-processing rule (kernel logic in client), multi-MB
  WASM in the CAD chunk, weaker performance/memory ceiling, solver/kernel
  state duplicated client+server for collaboration. Viable only as a
  client-side preview accelerator under option A, never the authority.
- **C. Commercial kernel** (Parasolid / ACIS / C3D): strongest fillet/ <!-- req:fusion360-editor-0165 -->
  boolean robustness and native-format reach. Trade-offs: licensing cost
  and terms, vendor lock-in; revisit only if OCCT robustness blocks parity
  fixtures.
- Licence note: OCCT is LGPL-2.1 with exception — dynamic linking keeps <!-- req:fusion360-editor-0166 -->
  Dockflow's own code unaffected; confirm packaging approach at ADR time.

#### 2. Viewport: three.js vs Babylon.js vs custom WebGL <!-- req:fusion360-editor-0167 -->

- **A. three.js** (recommended): largest ecosystem, mature picking/ <!-- req:fusion360-editor-0168 -->
  controls/gltf loaders, fits the tessellation-diff protocol (BufferGeometry
  per body), tree-shakeable into the CAD chunk. Trade-offs: edge-line
  rendering and CAD-grade hidden-line display need custom shaders/materials
  on top; scene graph is game-oriented, CAD layer is ours to build.
- **B. Babylon.js**: batteries-included (physics, GUI, WebGPU path). <!-- req:fusion360-editor-0169 -->
  Trade-offs: heavier chunk, more opinionated; CAD-specific work is the
  same size either way.
- **C. Custom WebGL/WebGPU**: exact control, smallest payload. Trade-offs: <!-- req:fusion360-editor-0170 -->
  months of renderer work (picking, transparency sorting, text, LOD)
  before the first extrude is visible; contradicts sketch+extrude-first
  sequencing.

#### 3. Sketch solver: custom vs planegcs (FreeCAD solver) <!-- req:fusion360-editor-0171 -->

- **A. planegcs** (recommended for slice 1 evaluation): FreeCAD's solver — <!-- req:fusion360-editor-0172 -->
  battle-tested constraint set matching parity §3, DOF/redundant/conflict
  diagnostics built in, C++ library fits the server worker. Trade-offs:
  LGPL licence review, C++ integration surface, spline constraint coverage
  to verify against fixtures.
- **B. Custom solver** (TypeScript/Rust, LM on Jacobian): full control, <!-- req:fusion360-editor-0173 -->
  diagnostics shaped to our UI, no licence surface. Trade-offs: constraint
  solver robustness (redundancy detection, dragging behaviour, spline
  tangency) is research-grade work; parity §3 solver behaviour is the
  hardest slice to match.
- **C. SolveSpace solver library**: proven, small. Trade-offs: GPL-3.0 — <!-- req:fusion360-editor-0174 -->
  copyleft reaches distribution decisions; likely disqualifying, listed
  for completeness.

#### 4. STEP / IGES / SAT exchange <!-- req:fusion360-editor-0175 -->

- **A. Via OCCT** (recommended, follows kernel choice A): AP203/214/242 <!-- req:fusion360-editor-0176 -->
  STEP, IGES, SAT read/write in-kernel, assembly structure + colours +
  names. Trade-offs: AP242 semantic PMI coverage is partial; fidelity
  asserted per-fixture rather than assumed.

  reach. Trade-offs: cost/licence; only if customer-file fidelity demands.

#### 5. Constraint/assembly solve (joints, motion) <!-- req:fusion360-editor-0177 -->

- **A. Custom joint solver** (recommended): joints are a small, closed <!-- req:fusion360-editor-0178 -->
  constraint vocabulary (parity §8); Newton solve over component
  transforms with limits/rest positions; contact sets as penalty
  constraints during drag. Trade-offs: over-constrained diagnostics are
  ours to build; motion-study dynamics stay kinematic (Fusion parity is
  kinematic-first too).
- **B. General physics engine** (Rapier/Bullet): contacts/dynamics free. <!-- req:fusion360-editor-0179 -->
  Trade-offs: assembly positioning needs exact constraint satisfaction,
  physics engines give approximate resting states — wrong tool for joint
  definition, useful later for drop-test simulation.

#### 6. Simulation FEA: CalculiX server vs alternatives <!-- req:fusion360-editor-0180 -->

- **A. CalculiX** (recommended): open-source FEA (static, modal, thermal, <!-- req:fusion360-editor-0181 -->
  buckling, nonlinear contact/plasticity), runs as server job, input deck
  generated from study setup, results parsed to contour fields.
  Trade-offs: GPL-2.0 (separate process, file-based interface — clean
  boundary), meshing pipeline still needed (see 7), fatigue/shape-opt are
  layers we build on top.
- **B. Code_Aster**: broader physics. Trade-offs: heavier install, French- <!-- req:fusion360-editor-0182 -->
  origin docs/toolchain, steeper integration.

#### 7. Meshing (simulation + CAM stock) <!-- req:fusion360-editor-0183 -->

- **A. Gmsh** (recommended): tetrahedral/hex meshing, size fields, server <!-- req:fusion360-editor-0184 -->
  binary. Trade-offs: GPL-2.0 separate-process boundary like CalculiX.
- **B. Netgen**: strong tet meshing. Trade-offs: LGPL, smaller community. <!-- req:fusion360-editor-0185 -->
- **C. OCCT tessellation only**: enough for viewport/CAM visualisation, <!-- req:fusion360-editor-0186 -->
  volumetric FEA mesh still needs A or B.

#### 8. CAM toolpaths <!-- req:fusion360-editor-0187 -->

- **A. Custom toolpath engine over OCCT geometry** (recommended path): <!-- req:fusion360-editor-0188 -->
  2D operations first (contour/pocket/drill from profiles — tractable),
  3D finishing from tessellation + offset surfaces incrementally.
  Trade-offs: 3D adaptive clearing and 5-axis are the deepest algorithms
  in this plan; sequencing puts them late (below).
- **B. OpenCAMLib**: drop-cutter 3D finishing operations. Trade-offs: <!-- req:fusion360-editor-0189 -->
  AGPL licence review, narrow operation set, still needs 2D/drilling/
  turning/post layers around it.
- **C. Commercial CAM kernel**: full operation set. Trade-offs: cost, <!-- req:fusion360-editor-0190 -->
  licence, integration weight; revisit at CAM slice if A stalls.

#### 9. T-spline / form sculpting, generative design, render <!-- req:fusion360-editor-0191 -->

  T-junctions, creases, symmetry) converting to OCCT B-rep on finish — <!-- req:fusion360-editor-0192 -->
  no maintained open-source T-spline library matches Fusion semantics;
  this is a deliberate custom build, sequenced after surface modelling.
- Generative: topology optimisation (SIMP) over the FEA stack (6A+7A), <!-- req:fusion360-editor-0193 -->
  manufacturing constraints as filters/projections; outcome smoothing to
  B-rep via marching-cubes + surface fit. Custom build on chosen FEA.

  production path tracing, scene exported from design + appearances.
  Trade-offs: heavyweight install, export fidelity for materials.
  **B. three.js path-tracing preview** client-side for interactive tier.
  Trade-offs: client GPU dependence; complements A as preview only.

#### 10. Drawings projection <!-- req:fusion360-editor-0194 -->

- **A. OCCT HLR** (hidden-line removal) server-side (recommended, follows <!-- req:fusion360-editor-0195 -->
  kernel): projected edges with visibility classes → drawing views, DXF/
  DWG/PDF output. Trade-offs: HLR performance on large assemblies needs
  caching per view; dimension association is our layer on top.
- **B. Custom projection from tessellation**: fast, approximate silhouettes. <!-- req:fusion360-editor-0196 -->
  Trade-offs: drawing-grade exact curves (circles stay circles) need A.

<!-- req:fusion360-editor-0197 -->

| Format | Direction | Fidelity contract |

<!-- req:fusion360-editor-0198 -->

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

- **F3D fidelity path**: F3D is Autodesk's proprietary archive; the <!-- req:fusion360-editor-0199 -->
  supported interchange route is STEP (geometry/structure/colours) plus
  DXF for sketches/flat patterns. Native Dockflow format is the
  history-preserving home format; import of F3D-exported STEP lands as
  base features ready for direct modelling and new parametric features.
- Every format row gets a round-trip fixture before its parity box flips: <!-- req:fusion360-editor-0200 -->
  export → re-import (Dockflow and, where available, Fusion) → volume,
  area, centroid, topology counts compared within stated tolerance.

Implementation works through `.agents/requirements/fusion360.md` top-down; slices <!-- req:fusion360-editor-0201 -->
below order the dependency-heavy foundations so each slice ships a usable
editor. Sketch + extrude first, per plan.

1. **Foundation**: design document + persistence + versions, panel shell <!-- req:fusion360-editor-0202 -->
   (browser tree, timeline, toolbar/context/keybinding/omnibar
   contributions), viewport tier 1 with mesh-diff protocol, kernel worker
   pool, recompute pipeline skeleton. Kernel/solver/viewport ADRs land
   here, after the maintainer's dependency decisions.
2. **Sketch + extrude**: sketch planes, core geometry, full constraint set, <!-- req:fusion360-editor-0203 -->
   dimensions (driving/driven), solver diagnostics, profiles; extrude
   (all extents/operations), revolve; mass properties; STEP/STL export.
   First end-to-end verified part against fixture corpus.
3. **Solid core**: fillet/chamfer, shell, draft, hole/thread, patterns, <!-- req:fusion360-editor-0204 -->
   mirror, combine, split, thicken, primitives, reference geometry,
   parameters + expressions, timeline edit/suppress/reorder, topo-name
   reference repair.
4. **Assemblies**: components (internal/external), full joint set, motion <!-- req:fusion360-editor-0205 -->
   drag, interference/clearance, exploded views, configurations.
5. **Surface + form**: surface feature set, stitch/trim/extend, then <!-- req:fusion360-editor-0206 -->
   T-spline sculpting with B-rep conversion.
6. **Sheet metal**: rules, flanges, bends, unfold/refold, flat pattern + <!-- req:fusion360-editor-0207 -->
   DXF + bend table, nesting.
7. **Drawings**: views via HLR, dimensions, GD&T, BOM/balloons, sheets/ <!-- req:fusion360-editor-0208 -->
   title blocks, PDF/DWG export.
8. **Materials/render/animation**: physical materials, appearances, <!-- req:fusion360-editor-0209 -->
   decals/canvases, server render jobs, storyboards + video export.
9. **Simulation**: meshing + CalculiX studies (static → modal → thermal → <!-- req:fusion360-editor-0210 -->
   buckling → nonlinear → fatigue), results UI, reports.
10. **CAM**: setups, tool library, 2D milling + drilling, post-processing, <!-- req:fusion360-editor-0211 -->
    simulation; then 3D milling, turning, additive, probing/inspection.
11. **Generative + electronics**: topology optimisation outcomes, <!-- req:fusion360-editor-0212 -->
    manufacturing constraints; PCB link, board outline, fit checks.
12. **Collaboration depth**: real-time presence/co-editing, branching/ <!-- req:fusion360-editor-0213 -->
    merge, public view links, API/add-ins — layered on the versioned
    document model from slice 1.

Each slice: parity boxes flipped only with named verification, contract <!-- req:fusion360-editor-0214 -->
updated in the same change, `bun run verify` green, atomic commit.

- **Fixture corpus** (`.dev/tests/fixtures/cad/`): canonical parts with <!-- req:fusion360-editor-0215 -->
  reference values — bracket, housing with fillets/shell, gear blank,

  including topo-name stability across upstream edits (reference survival
  rate asserted).

  sketch drag + dimension edit round-trips through server (pwtest pattern).
- Smoke scripts (`.dev/scripts/cad-*-smoke.ts`) join `bun run verify` per slice, <!-- req:fusion360-editor-0216 -->
  following the existing smoke-test convention.

- **Proprietary F3D history**: Fusion's native archive format is <!-- req:fusion360-editor-0217 -->
  Autodesk-proprietary; interchange runs through STEP/DXF at
  geometry/structure fidelity (above), and Dockflow native format carries
  full parametric history for designs authored or rebuilt here.
- **Generative design compute**: Fusion runs generative studies on <!-- req:fusion360-editor-0218 -->
  Autodesk cloud; Dockflow runs topology optimisation on the server job
  queue — outcome count and resolution scale with server capacity, jobs
  are cancellable and resumable, results attach to design versions.

  Dockflow ships a post library for common controllers (parity §13) with
  a post-customisation surface, and each post verifies against fixture
  G-code before its box flips. Machine-specific posts beyond the library
  are authored against that surface.

  feature history rebuilds in Dockflow's timeline from base features.

  commercial-kernel revisit decision with evidence.
