# Blender-parity 3D editor panel — umbrella contract <!-- req:blender-editor-0001 -->

Status: partial, implemented core. This file is the umbrella module <!-- req:blender-editor-0002 -->
contract code links to; parity state and open clauses live in the
owning requirements checklist [`blender.md`](blender.md) (731
compound boxes, flipping only when every clause in a box verifies;
parity work is deferred behind the client-working freeze). Exact
slice contracts: [`blender-geometry-nodes.md`](blender-geometry-nodes.md),
[`blender-particles.md`](blender-particles.md),
[`blender-physics.md`](blender-physics.md),
[`blender-armature.md`](blender-armature.md),
[`blender-animation.md`](blender-animation.md),
[`blender-grease-pencil.md`](blender-grease-pencil.md).

## Goal <!-- req:blender-editor-0003 -->

A Dockflow panel with Blender parity: modelling, sculpting, UV, shading, <!-- req:blender-editor-0004 -->
geometry nodes, particles/hair, physics, rigging, animation, Grease
Pencil, rendering/compositing, video sequencer, motion tracking, and a
scripting/add-on surface — inside the Dockflow shell (titlebar toolbar,
context menus, keybinding registry, omnibar, per-account persistence),
with authoritative processing on the server per ADR-0017.

## Current-state basis (2026-12-27 audit disposition) <!-- req:blender-editor-0005 -->

The dated audit that opened this programme is superseded as a <!-- req:blender-editor-0006 -->
snapshot; the facts it established that still bind the design are
carried here, and the rest is stale:

- Settled: `three` 0.180, `@react-three/fiber` 9 and <!-- req:blender-editor-0007 -->
  `@react-three/drei` 10 were already dependencies for vendor
  components, loaded lazily so the shell bundle stays clean; the
  3D editor panel follows the same lazy-chunk rule (§1). Panels
  register toolbar/context/keybinding/omnibar contributions, and
  content-only panels with in-panel sidebars/inspectors are the
  established shape this panel follows.
- Settled: the server stack is Bun + tRPC + Postgres + websocket, <!-- req:blender-editor-0008 -->
  with heavy work server-side in job-style request/response.
  Binary payloads travelled base64 over tRPC at audit time and
  the terminal proved binary websocket frames; the transport
  contract for this panel is §4 (websocket control + binary
  buffer frames, tRPC for CRUD/import/export/jobs), not the
  audit-time payload route.
- Settled: the VM is CPU-only for rendering and a configured Mac <!-- req:blender-editor-0009 -->
  browser is the GPU surface. The audit measured terminal echo
  RTT at 1–10 ms on the VM side, with the reverse SSH tunnel
  adding its own round trip; that measurement is historical
  input to the §7 latency gate, which is re-measured on the live
  tunnel before any latency claim flips — it is not a current
  budget.

## 1. Panel contract <!-- req:blender-editor-0010 -->

- Panel id `blender`, component <!-- req:blender-editor-0011 -->
  `plugins/3d/components/BlenderPanel.tsx`; one panel per open
  scene as implemented. Still open (issue #283): several panels
  viewing one scene at once — viewport + shader editor + outliner
  as separate panels — staying in sync through the server scene
  session (§4). The implemented single panel with in-panel editor
  areas does not supersede that clause; it is the current state,
  not the target.
- Content: the editor area grid (Blender workspaces as in-panel layout <!-- req:blender-editor-0012 -->
  presets: Layout, Modelling, Sculpting, UV Editing, Texture Paint,
  Shading, Animation, Rendering, Compositing, Geometry Nodes, Scripting,
  2D Animation, VFX, Video Editing). Editor areas split/join inside the
  panel; each area hosts one editor type (viewport, outliner,
  properties, shader/geometry/compositor node editor, UV/image editor,
  timeline/dope sheet/graph/NLA, sequencer, clip editor, spreadsheet,
  file/asset browser, text editor, console).
- Chrome integration, all through existing registries: <!-- req:blender-editor-0013 -->
  - Global toolbar: mode switcher, transform orientation, pivot point, <!-- req:blender-editor-0014 -->
    snap/proportional toggles, shading mode, workspace picker — the
    focused-target layer carries selection-scoped actions.
  - Context menu: target types `blender-object`, `blender-collection`, <!-- req:blender-editor-0015 -->
    `blender-material`, `blender-node`, `blender-strip`,
    `blender-keyframe`, `blender-asset`, each with grouped actions.
  - Keybindings: Blender keymap preset registered in the keybinding <!-- req:blender-editor-0016 -->
    registry, scoped to panel focus, rebindable in Settings, conflicts
    with shell bindings resolved in favour of the shell.
  - Omnibar: operator search (F3 equivalent), object/collection/material <!-- req:blender-editor-0017 -->
    jump, workspace switch, render/bake job status.
  - Sidebar: outliner + properties inspector as the panel's own sidebar, <!-- req:blender-editor-0018 -->
    consistent with the main sidebar styling.
- Persistence: scene document + workspace layout + preferences persist <!-- req:blender-editor-0019 -->
  localStorage + Postgres per account ("data everywhere"); save via
  File menu / Cmd+S through the revisioned save queue (ADR-0027).
  Scenes persist in Postgres (`blender_scenes`) with a localStorage
  mirror; the newer copy wins on sign-in.
- Loading: lazy panel chunk, idle-prefetched; skeleton with scene name <!-- req:blender-editor-0020 -->
  and object count while evaluated buffers stream in. Shell bundle
  budget is unchanged with the panel closed.

## 2. Scene / document model <!-- req:blender-editor-0021 -->

Authoritative model lives on the server. The client holds a view model: <!-- req:blender-editor-0022 -->
evaluated geometry buffers, selection, camera, gizmo/brush state.
The implemented document is `BlenderSceneDocument`
(`packages/client/src/lib/blender/scene-types.ts`): `schemaVersion: 1`,
`objects: BlenderObject[]`, `assets`, and optional data-block arrays
added slice by slice, absent on older scenes — `materials`, `images`,
`nodeGroups`, `worlds` + `activeWorldId`, `geometryNodeGroups`,
`particleSystems`, `physics`, `armatures`, `animation`,
`greasePencils`, `render`, `sequencer`, `brushAssets`. Junk-tolerant
normalisation repairs every data-block array on load and on every
operator, so old scenes stay valid as fields are added optional.

- Geometry: mesh = shared vertices + polygon faces on the object <!-- req:blender-editor-0023 -->
  (`BlenderMesh`, materialised from primitives), with per-face material
  indices, UV maps, vertex groups, mask/paint colour and face sets.
  Curves, surfaces, metaballs, text, lattices, volumes, point clouds,
  empties, lights, cameras and speakers are object types evaluated
  server-side to meshes/readouts the viewport and glTF export consume.
- Evaluation is deterministic: same document + inputs = same evaluated <!-- req:blender-editor-0024 -->
  geometry, so server evaluation, viewport echo, glTF export and baking
  agree. Caps bound evaluated vertices/instances with a warning rather
  than unbounded allocation.
- Operators are the mutation path: typed server procedures <!-- req:blender-editor-0025 -->
  (`blender.*`, auto-projected as MCP tools, session-gated and
  owner-scoped), so human and agent paths share procedures,
  permissions and confirmation gates. Engines are pure TypeScript in
  `packages/client/src/lib/blender/`, shared by server evaluation
  (authoritative) and the client viewport echo.
- IDs and names: stable ids survive rename; Blender-style unique <!-- req:blender-editor-0026 -->
  naming per data-block type; rename propagates by id reference
  everywhere (drivers, constraints, nodes).
- Architecture clauses from the umbrella plan, dispositioned <!-- req:blender-editor-0027 -->
  clause by clause (open remainder tracked in issue #283):
  - Superseded: the proposed `dataBlocks` record, the single <!-- req:blender-editor-0028 -->
    `DataBlockBase` shape, and the half-edge topology as the
    authoritative mesh model. The implemented model is the
    optional per-type data-block arrays above and `BlenderMesh`
    shared vertices + polygon faces. The semantic fields the
    base carried are not superseded: `fakeUser` exists on the
    data-block types that have it, and a unified users count,
    generic `customProperties`, per-block animation data and
    library/override origin on every block type remain still
    open, as do multi-scene-per-file (`scenes` + `activeSceneId`),
    linked `libraries` and the generic `assets` shape beyond
 the implemented `assets` array (parity §. <!-- req:blender-editor-0076 -->
  - Still open: one attribute system across every domain — <!-- req:blender-editor-0029 -->
    typed columns (float, int, bool, vector, colour, string) on
    point, edge, face and face-corner domains serving mesh,
    curves, point clouds, instances and geometry nodes alike.
    Implemented fragments are per-face material indices, UV maps
    with per-face-corner UVs, vertex groups, mask/paint colour
    and face sets on the mesh, typed point-cloud attribute
    columns, and geometry-nodes fields on point/face/instance
    domains; edge, face-corner and curve field domains and
    domain/type attribute editing remain open (parity §4/§9).
  - Partially implemented, remainder still open: the dependency <!-- req:blender-editor-0030 -->
    graph. `performance.ts` implements the tagged-update plan
    (`depsgraphPlan`: transform-only edits skip geometry
    re-evaluation, parallel batches) and render view layers
    exist in the render settings; dirty-stage tagging driving
    actual evaluation, per-view-layer evaluated objects
    (final geometry buffers + instance lists + material
    assignment) and transform-only matrix re-evaluation in the
    live pipeline remain open.
  - Still open: operators as serialisable records <!-- req:blender-editor-0031 -->
    `{ id, properties, selectionSnapshot }` logged for undo/redo
    and replayable for collaboration and scripting, with undo
    storing operator inverses / data deltas (stroke deltas for
    sculpt) capped by step count and memory budget. Implemented
    fragments are the typed `blender.*` procedures, deterministic
    sculpt-stroke replay, and the undo step/memory budget model
    (`enforceUndoBudget`); the operator log itself, inverses,
    per-stroke undo and the undo history panel remain open
    (parity §1/§6).
  - Still open: the storage split — Postgres rows for document <!-- req:blender-editor-0032 -->
    metadata, data-block JSON and operator log, large binary
    payloads (geometry buffers, images, caches, render output)
    as content-addressed blobs on server disk referenced from
    Postgres, and native file export as a zip container
    (`scene.json` + `buffers/` + `images/`) with a versioned
    manifest. Implemented today is the scene document in
    Postgres (`blender_scenes`) with a localStorage mirror; the
    blob store, operator-log table and native container (whose
    name/extension, `.dockblend` placeholder, is itself an open
    maintainer question in #283) remain open.

## 3. Viewport architecture <!-- req:blender-editor-0033 -->

- three.js viewport (`three` 0.180), WebGPU renderer with WebGL <!-- req:blender-editor-0034 -->
  fallback selected per capability; the editor core speaks in
  evaluated buffers, never in renderer scene-graph objects. React owns
  chrome and inspectors; the viewport canvas is imperative (buffers,
  gizmos, overlays updated outside React render).
- Picking: screen-space + raycast picking for object/element <!-- req:blender-editor-0035 -->
  selection; overlays (grid, axes, cursor, origins, relationship
  lines, normals, face orientation, wireframe, statistics) drawn
  above the shaded pass, theme-coloured.
- Gizmos: transform gizmo + tool gizmos rendered in-viewport with <!-- req:blender-editor-0036 -->
  hit-testing in screen space; modal operators (G/R/S, bevel, loop
  cut, knife) run as client state machines feeding §4 tiers.
- Materials in viewport: evaluated Principled BSDF parameters compile <!-- req:blender-editor-0037 -->
  to three.js `MeshPhysicalMaterial` per material slot (geometry
  groups per slot); material preview and rendered shading modes add
  environment lighting, shadows, AO, bloom and depth of field.
- Architecture clauses from the umbrella plan, dispositioned <!-- req:blender-editor-0038 -->
  clause by clause (open remainder tracked in issue #283):
  - Superseded: the named `ViewportRenderer` abstraction with one <!-- req:blender-editor-0039 -->
    implementation per renderer decision. The implemented
    viewport is imperative three.js components speaking evaluated
    buffers; the retained clause is that the editor core never
    speaks renderer scene-graph objects.
  - Still open: binary buffer streaming keyed by object id + <!-- req:blender-editor-0040 -->
    evaluation version, uploaded to GPU buffers and swapped
    atomically per object, with Draco/meshopt compression on the
    wire for large buffers (§8 D7). Implemented fragments are
    the architecture rule that large scenes stream evaluated
    buffers per object/collection and the `performance.ts`
    streaming/LOD/progressive-load plan (gzip/brotli chunk
    accounting); the versioned binary frame protocol and atomic
    swap are not implemented and not claimed.
  - Settled for the implemented route, remainder still open: <!-- req:blender-editor-0041 -->
    picking. The plan's GPU ID-buffer pass (object/element ids
    for click/box/lasso at any scene size) is not the implemented
    route; implemented picking is screen-space + three.js
    raycast, and CPU BVH raycast for snapping, knife and brush
    projection is likewise not implemented as a shared structure
    (a custom BVH exists for baking occlusion/AO rays). GPU
    ID-buffer picking and the shared BVH (§8 D7) remain open
    options if large-scene picking misses its budget; neither is
    claimed today.
  - Still open: multiple viewports sharing one buffer store, <!-- req:blender-editor-0042 -->
    each viewport keeping its own camera, shading, overlays,
    local collections and view layer (parity §2 box). This is
    the in-panel counterpart of the multi-panel clause in §1.

## 4. Server-processing split and latency <!-- req:blender-editor-0043 -->

Authoritative on the server: scene state, operator execution, <!-- req:blender-editor-0044 -->
modifier/constraint/driver evaluation, geometry kernels (boolean,
remesh, decimate, subdiv), geometry-nodes evaluation, simulation
(physics, particles, hair dynamics), baking (textures, caches),
rendering/compositing evaluation, tracking solves, sequencer
rendering, every import/export conversion, scripting execution
(sandboxed Python-subset interpreter).

Client interaction tiers (a pointer event that waits for a server <!-- req:blender-editor-0045 -->
round trip before painting misses the 16.7 ms frame budget as soon as
tunnel RTT + evaluation exceeds one frame):

<!-- req:blender-editor-0046 -->

| Tier | Work | Budget |
| --- | --- | --- |
| T0 client echo | camera orbit/pan/zoom, gizmo drag transform of evaluated buffers, selection highlight, brush cursor, overlay updates | same frame | <!-- req:blender-editor-0077 -->
| T1 client prediction | modal transform of selected elements, sculpt stroke displacement on the local buffer copy, paint stroke colour, curve handle drag | same frame, reconciled | <!-- req:blender-editor-0078 -->
| T2 server operator | operator commit on release / coalesced during drag (≤ 30/s), full re-evaluation, evaluated-buffer diff back | RTT + evaluation; client prediction covers the gap | <!-- req:blender-editor-0079 -->
| T3 server job | render, simulation bake, texture bake, tracking solve, export, script run: queued, progress-streamed, cancellable | seconds–hours | <!-- req:blender-editor-0080 -->

- Reconciliation: server evaluation replaces predicted buffers <!-- req:blender-editor-0047 -->
  wholesale per object. Server evaluation is authoritative: the
  viewport shows the evaluated result, never a client-side
  approximation presented as final.

## 5. File formats <!-- req:blender-editor-0048 -->

glTF 2.0 import/export is the implemented interchange route (own <!-- req:blender-editor-0049 -->
reader/writer: evaluated meshes, per-slot PBR materials with KHR
extensions, cameras, punctual lights, TEXCOORD_0 from the render UV
map, baseColorTexture PNG; data without a glTF home rides in
extras). SVG import/export serves Grease Pencil strokes and UV
layout/test-grid export. Every other format route from the
umbrella plan is still open (issue #283), with its route/library
choice carried here so the parity import/export boxes state
formats and this contract states routes:

<!-- req:blender-editor-0050 -->

| Format | Direction | Route | Status |
| --- | --- | --- | --- |
| Native (`.dockblend` zip) | read/write | own schema, lossless (§2 storage split) | still open; name/extension unconfirmed | <!-- req:blender-editor-0081 -->
| `.blend` | import/export | headless Blender bridge server-side (§8 D5) | still open | <!-- req:blender-editor-0082 -->
| glTF 2.0 `.gltf`/`.glb` | import/export | own reader/writer; Draco option (§8 D7) | implemented; Draco still open | <!-- req:blender-editor-0083 -->
| FBX | import/export | ufbx/assimp-class server library (§8 D7) | still open | <!-- req:blender-editor-0084 -->
| OBJ + MTL, STL, PLY | import/export | own reader/writer | still open | <!-- req:blender-editor-0085 -->
| USD `.usd/.usda/.usdc/.usdz` | import/export | OpenUSD tooling server-side (§8 D7) | still open | <!-- req:blender-editor-0086 -->
| Alembic `.abc` | import/export | Alembic library server-side (§8 D7) | still open | <!-- req:blender-editor-0087 -->
| OpenVDB `.vdb` | import/export | volume grid IO server-side | still open (dense grid model implemented) | <!-- req:blender-editor-0088 -->
| Collada, X3D, DXF, SVG | import/export | own reader/writer, later slices | still open; SVG implemented for Grease Pencil/UV only | <!-- req:blender-editor-0089 -->
| Images/video/audio | import/export | server ffmpeg + image codecs; EXR multilayer for render/bake | still open | <!-- req:blender-editor-0090 -->

Mapping fidelity per format is stated in the slice contract that <!-- req:blender-editor-0051 -->
lands it: which data survives (materials, skinning, shape keys,
animation, custom properties, node graphs) and which converts
(node graph → Principled parameters for glTF/FBX/USD preview
surface).

## 6. Verification <!-- req:blender-editor-0052 -->

- Fixture/analytic checks per parity section: evaluated-geometry <!-- req:blender-editor-0053 -->
  assertions (deterministic evaluation, §2), analytic volumes/areas
  for evaluated object types.
- Operator tests: headless server-side execution against fixtures. <!-- req:blender-editor-0054 -->
- Viewport tests: headless browser orbit/select/transform/sculpt- <!-- req:blender-editor-0055 -->
  stroke flows with screenshot + frame-time measurement.
- `.dev/scripts/blender-smoke.ts` exercises procedures and MCP <!-- req:blender-editor-0056 -->
  projection; unit tests run under `bun test ./.dev/tests/unit`.
- A parity box flips only on end-to-end verification of every clause; <!-- req:blender-editor-0057 -->
  the rising checked count in [`blender.md`](blender.md) is the
  progress claim, per ADR-0022.
- i18n completeness (EN/CS/SK) for panel strings. <!-- req:blender-editor-0058 -->

## 7. Hard limits and parity gates <!-- req:blender-editor-0059 -->

Stated as gates: the parity claim for each area holds when its gate <!-- req:blender-editor-0060 -->
passes, and the checklist box flips at that point.

- **Cycles parity gate:** final-render output matches Cycles on the <!-- req:blender-editor-0061 -->
  fixture corpus (materials, volumes, hair, SSS, caustics, passes).
- **Add-on ecosystem gate:** add-ons written against this panel's API <!-- req:blender-editor-0062 -->
  (§18 of parity) install, enable and run sandboxed; the bundled
  add-on parity set ships built-in.
- **Python API gate:** the API mirrors `bpy` shape (`data`, `context`, <!-- req:blender-editor-0063 -->
  `ops`, `types`, `props`, handlers, timers) with Dockflow semantics;
  scripts target this API.
- **Browser GPU gate:** WebGL is the baseline feature matrix; <!-- req:blender-editor-0064 -->
  WebGPU features light up per-browser capability detection with
  identical scene results.
- **Latency gate:** T1 prediction keeps sculpt/modal modelling at <!-- req:blender-editor-0065 -->
  frame rate over the tunnel; measured RTT from the slice-0 spike
  sets the T2 coalescing rate and the prediction horizon.
- **FBX gate:** FBX fidelity is bounded by the chosen library <!-- req:blender-editor-0066 -->
  (§8 D7); the mapping table in the slice that lands it states
  what survives, and glTF/USD are the recommended interchange
  formats.

## 8. Dependency decisions disposition <!-- req:blender-editor-0067 -->

Each decision from the umbrella plan is dispositioned as settled <!-- req:blender-editor-0068 -->
(chosen option named), still open (options and recommendation
carried in issue #283), or superseded. The maintainer's slice-2
pick — three.js WebGPU + manifold-3d + Rapier + headless Cycles —
is the settled record for D1–D4. The custom TypeScript engines
implemented since are the current state, not a supersession of
that pick: where a picked dependency is not yet a direct
dependency, its adoption is still-open implementation work in
#283, and only a maintainer decision supersedes the pick.

- **D1 — Viewport renderer: settled, three.js.** Imperative <!-- req:blender-editor-0069 -->
  three.js core (R3F stays for vendor components), WebGL baseline
  with the WebGPU renderer adopted per capability. Babylon.js
  (second engine, larger chunk, Principled mapping still ours)
  and a custom WebGPU renderer (material/shader system, loaders,
  shadows and post chain from scratch, WebGL2 fallback doubling
  work) are the rejected options.
- **D2 — Mesh kernel: settled choice, adoption still open.** <!-- req:blender-editor-0070 -->
  Chosen: the custom mesh model authoritative + manifold-3d
  (WASM, server-side) for boolean/remesh robustness and mesh
  repair, with attribute/ngon data riding outside its
  triangulated manifold input/output. The custom half-edge shape
  is superseded by `BlenderMesh` (§2); OpenCascade/CGAL-class
  B-rep kernels are rejected (heavy native dependency, model
  mismatch with polygon modelling). Current state: custom TS
  mesh operators and voxel remesh, no manifold-3d dependency —
  adding it server-side (Bun host WASM) is the open remainder.
- **D3 — Physics: settled choice, adoption still open.** Chosen: <!-- req:blender-editor-0071 -->
  Rapier (WASM) for rigid bodies — joints, CCD, character
  controller, deterministic stepping — plus a custom XPBD
  cloth/soft solver server-side, because cloth parity needs
  sewing/pressure/self-collision control. cannon-es (solver
  quality/performance, minimal maintenance) and Jolt (younger JS
  bindings) are rejected; Ammo.js (Bullet WASM, rigid + soft +
  cloth in one dated, awkward-API engine) stays the named
  fallback only if soft-body parity gates on Bullet behaviour.
  Current state: custom TS physics (sphere-proxy collision, no
  cloth/soft/fluid solvers yet, per `blender-physics.md`), no
  direct Rapier dependency — Rapier adoption and the XPBD solver
  are the open remainder.
- **D4 — Path tracing: settled tiered choice, service still <!-- req:blender-editor-0072 -->
  open.** Chosen: Eevee-equivalent realtime viewport (D1), a
  three-gpu-pathtracer-class library for rendered-preview
  shading (feature subset: no full node graphs, volumes or hair
  parity), and headless Blender + Cycles as the final-render job
  service — true Cycles output and exact shader nodes, at the
  cost of a large Blender install, CPU-only rendering on this
  VM, a GPL process boundary (separate process, file exchange)
  and version pinning. A custom path tracer is rejected unless
  Cycles service limits bite in practice. Current state: render
  settings model (Eevee/Cycles/Workbench) and a documented
  Cycles approximation in baking, no headless Blender service —
  the host question (install size, version pin, CPU envelope)
  and the preview library are the open remainder.
- **D5 — `.blend` format: settled choice, bridge still open.** <!-- req:blender-editor-0073 -->
  Chosen: own scene model (§2) + headless Blender bridge for
  `.blend` import/export, shared with D4 — Blender converts
  `.blend` ↔ interchange (USD/glTF + sidecar JSON for
  Blender-only data) server-side and export reverses it, with
  fidelity bounded by the sidecar mapping growing slice by
  slice. A direct `.blend` parser is for file metadata/thumbnail
  preview only (full fidelity would track Blender SDNA internals
  forever); a glTF-native internal model is rejected because it
  loses modifiers, constraints, node graphs and Grease Pencil
  by design. Current state: no bridge and no direct parser —
  both are the open remainder, gated on the D4 host question.
- **D6 — Sculpting data structures: settled with the mesh-model <!-- req:blender-editor-0074 -->
  supersession in §2.** Chosen: server-authoritative sculpting
  with a client mirror for T1 prediction, multires levels as a
  subdivision hierarchy, masks/face sets as attribute data,
  stroke-delta undo, and voxel remesh as an operator. Voxel SDF
  sculpting as the primary model is rejected (loses crisp
  topology control and the multires workflow); GPU compute
  sculpting as the authoritative state is rejected (against the
  server rule), with GPU acceleration still open inside the T1
  prediction tier. Current state: brushes, dyntopo/multires,
  masks/face sets and voxel remesh implemented in part on
  `BlenderMesh` (compound parity boxes stay open);
  the half-edge + BVH/spatial-hash structure is superseded as
  the storage shape, a sculpt BVH and stroke-delta undo remain
  open.
- **D7 — Supporting libraries: still open as a bundle**, each <!-- req:blender-editor-0075 -->
  item carried with its recommendation in #283. Picking/snapping
  BVH: custom shared BVH over attribute buffers recommended over
  client-only `three-mesh-bvh` (present only transitively via
  drei today; the baking BVH is not that structure). Buffer
  compression: meshoptimizer + Draco encoder/decoder (WASM),
  present only transitively today. Textures: KTX2/Basis
  transcoder for GPU-compressed streaming. Colour: OpenColorIO
  (WASM or server native) for AgX/Filmic/ACES parity, with three
  colour management covering the viewport subset first. Denoise:
  OpenImageDenoise binary server-side for path-traced output
  (denoise settings are modelled; no binary). Media: ffmpeg
  server-side (sequencer, proxies, video output, audio). Format
  libraries: ufbx or assimp (FBX), OpenUSD tools (USD), Alembic
  library — server binaries/WASM, each pinned and sandboxed like
  pandoc/Typst. Node editor UI: evaluate React Flow first
  (already used for Diagram, Dagre layout), custom canvas only
  on measured limits with 500+ node graphs; current node editors
  are list/link-picker surfaces with canvas drag-links open, so
  the evaluation is still open.

## Preserved contract detail (former plan: blender-editor.md; disposition: preserved) <!-- req:blender-editor-0190 -->

Contract detail from the former plan that the rows above do not carry <!-- req:blender-editor-0191 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Plan + contract: Blender-parity 3D editor panel <!-- req:blender-editor-0192 -->

Status: slice 28 implemented 2026-12-27 (§10 particles & hair core. <!-- req:blender-editor-0193 -->
Contract: `.agents/requirements/blender-particles.md` — per-object
emitter/hair particle systems, deterministic seeded emission +
Newtonian/keyed physics, children/kink, groom brushes, bake cache,
convert to curves/point cloud, Particles & Hair sidebar section +
viewport echo. Procedures
`blender.particleSystems/particleEvaluate/particleOperator`
auto-MCP. Force fields, collisions, boids/fluid solvers and canvas
groom painting remain. Verified unit tests 16/16 + blender-smoke
particle checks incl. MCP projection (world/light smoke check
pre-existing failure on slice-27 base). Slice 27 implemented
2026-12-27 (§9 geometry nodes core.
Contract: `.agents/requirements/blender-geometry-nodes.md` — geometry node
group data-blocks + geometryNodes modifier with exposed interface
inputs, 56-node catalogue (input/output/primitives/geometry/
points/instances/attributes/utilities), point/face/instance field
evaluation with implicit conversion, seeded distribute-points +
instance-on-points + realize, named attributes, viewer/warning
nodes, spreadsheet + per-node counts readout, Geometry Nodes
sidebar section. Procedures
`blender.geometryNodeGroups/geometryNodeEvaluate/
geometryNodeOperator` auto-MCP. Curve/volume breadth, zones, tool
groups and raycast/proximity remain. Verified unit tests 11/11 +
blender-smoke geometry checks incl. MCP projection; the slice-26
world/light smoke check fails on the slice-26 base too
(pre-existing). Slice 26 implemented 2026-12-27 (§8 world + light shader
nodes: scene
document `worlds` data-blocks + `activeWorldId` (multiple worlds,
fake user, mist settings), Background/World Output + Light
Output/Light Falloff/IES catalogue nodes, ray-path shading
samples so Light Path splits camera vs shadow/diffuse world
backgrounds, node groups inside world/light trees, viewport
background/hemisphere + bake environment/indirect follow the
active world, baking samples node lights per distance.
Procedures `blender.worlds/worldEvaluate/worldOperator/
lightEvaluate/lightTreeOperator` auto-MCP; World & light shader
sidebar section with tree editors. IES external file parsing,
volumetric path tracing and the mist render pass remain.
Verified unit tests 11/11 + blender-smoke all ok incl. MCP
projection). Slice 25 implemented 2026-12-27 (§8 shader node groups: scene document
`nodeGroups` data-blocks with typed interface (defaults/tooltips/
panels/min-max), `group` instances resolved dynamically everywhere
sockets validate/edit, recursive flattening
(`expandShaderTree`) feeding the slice-22 evaluator so viewport/
preview/glTF/baking consume groups unchanged, create-from-
selection boundary-socket inference, ungroup/make-single-user/
duplicate/delete-guard/purge/fake-user, interface edits rewriting
instances + boundary links, group tree operators, JSON
append/link assets with dependencies (linked groups refuse edits
until make-local), Node groups section in Material properties.
Procedures `blender.nodeGroups/nodeGroupExport/nodeGroupOperator`
auto-MCP. Canvas drag-link editing + asset-browser thumbnails +
external re-link remain. Verified unit tests 8/8 + blender-smoke
all ok incl. MCP projection). Slice 24 implemented 2026-12-27 (§8 baking. Contract:
`packages/client/src/lib/blender/baking.ts` — 14 bake types (combined/diffuse/
glossy/transmission/emission/environment/shadow/AO/normal/
roughness/metallic/UV/position/vector displacement) rasterised
in UV space server-side from the evaluated shader graph + paint
slots + scene lights; BVH shadow rays + hemisphere AO from scene
geometry, gradient environment, direct/indirect/colour pass
toggles, margin dilation, clear/composite, named/render UV map
(smart-unwrap fallback with warning), UDIM tile selection,
selected-to-active (nearest source surface, extrusion/ray
distance, cage UVs), multires normal/vector-displacement delta,
deterministic pixels, data bakes nonColor / colour bakes sRGB.
Procedures `blender.bakeCatalogue/bake/bakeAll` auto-MCP write
into image data-blocks (naming pattern {object}/{material}/
{type}/{tile}); Baking section in Material properties.
Lighting is a documented Cycles approximation, not a path
tracer; progress/cancel job queue + geometry-node attribute
bake remain. Verified unit tests 7/7 + blender-smoke all ok
incl. MCP projection). Slice 23 implemented 2026-12-27 (§8 image data-blocks +
texture paint slots. Contract: scene document
`images: BlenderImage[]` data-blocks (id/name, width/height
<=512, source generated|packed|external, generatedType
blank|uvGrid|colorGrid, colour space sRGB|linear|nonColor|acescg,
alphaMode straight|premultiplied|none, interpolation
linear|closest|cubic|smart, extension repeat|clip|extend|mirror,
fakeUser, filepath, packed RGBA pixels as base64; generated
images compute pixels deterministically until painted/uploaded,
then materialise packed). Materials carry
`paintSlots: [{id,name,channel,imageId,blendMode,opacity,uvMap}]`
+ `activePaintSlot`, channels baseColor|roughness|metallic| <!-- req:blender-editor-0194 -->
normal|emission, blend mix|multiply|add|subtract|overlay| <!-- req:blender-editor-0195 -->
screen|darken|lighten. Engine `packages/client/src/lib/blender/images.ts`:
junk-tolerant normalisation (unique ids/names, dangling paint
slots nulled), generated pixel patterns, sampling with
extension/interpolation/colour-space conversion, UV paint
strokes (dabs, radius, strength, falloff, blend), paint-slot
operators + per-channel layer composite, user statistics.
Image/Environment shader nodes sample real image data-blocks
(props.image = id or name; node props override sampling);
viewport maps the base-colour paint composite (or image node)
through UVs; glTF export embeds baseColorTexture PNG.
Procedures `blender.images/imageCreate/imageUpload/imageUpdate/
imageOperator/imageSample/paintSlotOperator/texturePaintStroke`
auto-MCP; Image + texture paint section in Material properties
(generate/upload, settings, paint-slot stack, UV canvas painting).
Baking + node groups are the next §8 slices; verified unit
tests 10/10 + blender-smoke all ok incl. MCP projection).
Slice 22 implemented 2026-12-27 (§8 shader node graph
core. Contract: `BlenderMaterial.nodeTree { nodes, links }` —
typed sockets (shader/color/float/vector, implicit conversion
between the value types), 60+ node catalogue as data
(`packages/client/src/lib/blender/shader-nodes.ts`: output, Principled + 16 BSDF/
volume shaders, mix/add, input, procedural texture, colour,
converter, vector, reroute/frame, script status), graph operators
(add/remove/duplicate/mute/link/unlink/setInput/setProp/setStops/
move/rename/autoLayout/reset) validating sockets, type
compatibility and acyclicity. Evaluation
(`shader-evaluate.ts`, server-side) samples the graph at
UV/position/normal/view to an effective Principled set + volume/
displacement readouts; procedural textures are deterministic
seeded hash noise (noise/voronoi/wave/magic/brick/checker/
gradient/white-noise/gabor/sky), image/environment nodes report
placeholder colour until image data-blocks land. Procedures
`blender.shaderNodeCatalogue/materialNodeTree/
materialNodeOperator/materialNodeEvaluate/materialNodePreview`
auto-MCP; Shader nodes section in Material properties (searchable
add menu, node inspector, link pickers, ramp stops, evaluated
readout + UV preview); viewport + glTF consume the evaluated
material. Node groups, image data-blocks/texture paint and baking
are the next §8 slices).
Slice 21 implemented 2026-12-27 (§8 shading/materials
core. Contract: scene document `materials: BlenderMaterial[]`
data-blocks (id/name/useNodes, full Principled BSDF input set,
blend/shadow mode, backface culling, transparent shadow, pass
index, line-art alpha, displacement method/midlevel/scale,
viewport colour, preview type, fake user); objects carry
`materialSlots: [{materialId, link}]` + `activeMaterialSlot`;
meshes carry per-face `faceMaterialIndices`. Engine
`packages/client/src/lib/blender/materials.ts`: junk-tolerant normalisation
(unique ids, dangling slots nulled, face indices aligned),
14-preset material library, slot add/remove/move/assign/copy/
link with face remapping, assign/select faces by slot,
statistics (users/slots/faces), deterministic preview SVG
(sphere/cube/hair/cloth), three.js MeshPhysicalMaterial viewport
parameters, glTF material mapping (core PBR + transmission/ior/
clearcoat/sheen/specular/iridescence KHR extensions, full
Principled set in extras) with one glTF primitive per used slot.
Procedures `blender.materials/materialCreate/materialUpdate/
materialOperator/materialSlot/materialAssignFaces/
materialSelectFaces/materialPreview/materialStatistics`
auto-MCP; Material properties sidebar (slots, library, preview,
all Principled inputs, settings, face assignment); viewport
renders per-slot physical materials via geometry groups.
Shader-node graph editor, texture nodes/images and baking are
the next §8 slices; texture paint builds on slots + UV maps).
Slice 20 implemented 2026-12-27 (§7 UV unwrapping &
editing core. Contract: `BlenderMesh.uv` holds
`{ maps: [{ name, uvs: Vec2[][] (per face, per corner),
pinned?: boolean[][] }], activeIndex, renderIndex,
seams: [vertex, vertex][] }` — seams are mesh edge flags shared
by every map, as in Blender; junk-tolerant normalisation repairs
alignment on every operator. Engine `packages/client/src/lib/blender/uv-unwrap.ts`
runs server-side: seam-island rigid unfolding (angle-preserving
per face, BFS across non-seam edges), smart UV project (normal-
angle clusters, planar projection), cube/cylinder/sphere/project-
from-view projections, lightmap pack, follow-active-quads grid
walk, reset; island packing (shelf pack, margin, optional 90°
rotation, UDIM tile offset, scale-to-fit), average island scale
(texel-density equalisation), minimize stretch (pinned-aware
relaxation), align/weld/stitch/mirror/rotate/flip/sort/snap,
seam mark/clear/from-sharp-edges/from-UV-islands, multiple UV
maps with active + render map, distortion/coverage statistics,
UV layout + test-grid SVG export, generated-coordinates fallback.
Procedures `blender.uvMap/uvUnwrap/uvSeams/uvPack/uvOperator/
uvStatistics/uvLayout` auto-MCP; glTF export carries TEXCOORD_0
from the render UV map; UV editor section in the panel sidebar
(canvas island view + operators). Texture paint (§8) builds on
this; quadriflow + retopology (§6 remainder) stay queued).
Slice 19 implemented 2026-12-27 (brush system
completion §6: F radius / Shift+F strength modal sizing in the
panel (mouse adjusts, click/Enter confirms, Esc restores) for
sculpt + paint; falloff curve editor UI (draggable points +
presets, custom curve) and pressure response curve editor;
texture-masked brushes — procedural checker/stripes/rings/noise
+ uploaded image (bounded grayscale grid, bilinear), tiled / <!-- req:blender-editor-0196 -->
stencil / 3D mapping, rotation/offset/strength/invert, applied <!-- req:blender-editor-0197 -->
server-side to sculpt + vertex/weight paint weight; normal
radius (averaged dab normal), stroke stabilizer (exponential
lag, exact endpoint); brush assets — built-in starters +
per-mode (sculpt/vertex/weight) user assets persisted in the
scene document, asset shelf in sculpt/paint properties,
`blender.brushAssets/brushAssetSave/brushAssetDelete` auto-MCP.
Quadriflow, retopology and texture paint (§8) remain).
Slice 18 implemented 2026-12-27 (sculpt stroke methods +
remaining brushes §6: space/airbrush (timed dabs)/anchored
(drag-scaled)/line/curve (Catmull-Rom) stroke methods with seeded
jitter, lazy-mouse lag, hardness, pressure strength/radius
toggles, symmetry lock per axis; simplify (short-edge collapse),
topology (per-dab dyntopo split) and plane brushes — 30 brushes;
box/lasso mask + lasso hide (Alt-drag lasso capture in viewport),
hide other face sets, face sets by sharp edges + boundary
smoothing; stroke/region inputs on the existing sculpt procedures,
auto-MCP, SculptProperties controls. F/Shift+F modal sizing,
texture-masked brushes, quadriflow, brush assets and retopology
remain).
Slice 17 implemented 2026-12-27 (vertex + weight paint
§6: shared paint engine over the sculpt colour attribute —
draw/blur/smear/fill/gradient tools, 8 blend modes, falloff +
mirror/radial/tile symmetry, sculpt mask protects painting;
vertex groups with per-vertex weights on the mesh (add/remove/
rename/duplicate/lock/active), auto-normalize, normalize/invert/
clean/limit-total/smooth/mirror-weights (.L↔.R)/assign/remove,
dirty vertex colours + vertex-colour from material + smooth/
invert/clear, colour palettes + gradient interpolation, eyedropper
sample; Vertex Paint + Weight Paint modes in the panel mode menu,
weight-ramp viewport display, PaintProperties sidebar;
`blender.paintStroke/paintOperator/vertexGroup/paintSample/
paintStatistics` auto-MCP. Face-corner colour domain, texture
paint (§8) and armature pose interaction (§12) remain).
Slice 16 implemented 2026-12-27 (advanced sculpt §6:
elastic deform, pose rotate/scale/squash with segment-quantised
falloff, boundary (open + face-set boundary vertices), cloth
brush + cloth filter (mass/damping/gravity, mask pins),
multiplane scrape; radial symmetry copies around an axis + tile
symmetry ±spacing per axis composing with mirror; mask-by
cavity/normal/face-set/colour + slice-by-mask; hide face-set/box,
invert hidden, show all (hiddenFaces on the mesh, viewport skips
them); trim box/plane + project-line topology cuts with vertex
compaction and sculpt-array remapping; `blender.sculptMaskBy/
sculptHide/sculptTrim` auto-MCP, SculptProperties controls.
Boolean capping of trim openings, simplify brush and stroke
methods remain).
Slice 15 implemented 2026-12-27 (multiresolution sculpting
§6: subdivision level stack stored on the mesh — Catmull-Clark +
simple/linear, ≤6 levels, 200k vertex cap, originals-first vertex
ordering, per-level mask/paint interpolated and face sets carried;
sculpt/preview/render levels; brush/filter/mask/face-set edits sync
into the stack and propagate to higher levels preserving each
level's displacement, topology-changing remesh/dyntopo drops the
stack; reshape + apply-base propagate the sculpted shape to
lower/base, delete higher/lower, unsubdivide + rebuild
subdivisions reconstruct the stack from the bare top level;
`blender.sculptMultires` auto-MCP, Multiresolution section in
SculptProperties. Preview/render levels are stored; the viewport
renders the sculpt level).
Slice 14 implemented 2026-12-27 (sculpt mode §6 core:
22 brushes — draw/draw-sharp/clay/clay-strips/layer/inflate/blob/
crease/smooth/flatten/fill/scrape/pinch/grab/snake-hook/thumb/
nudge/rotate/slide-relax/mask/face-set/paint — over deterministic
server strokes (spacing resample, falloff presets + custom curve,
pressure, plane offset, autosmooth, XYZ mirror symmetry), per-vertex
mask + paint colour and per-face face sets stored on the mesh and
rendered as vertex colours, mask operators invert/clear/blur/
sharpen/expand/contract, face sets by normals/random/expand/shrink,
9 whole-mesh filters, voxel remesh (occupancy grid, manifold
welded quads), dyntopo detail flood (edge splits in range,
mask/colour interpolated); Sculpt mode in the panel mode menu with
viewport stroke capture + brush ring and SculptProperties sidebar;
`blender.sculptStroke/sculptFilter/sculptMaskOperator/
sculptFaceSetOperator/sculptRemesh/sculptStatistics` auto-MCP.
Sphere/cylinder primitive winding corrected to outward normals).
Slice 13 implemented 2026-12-27 (volume + point cloud
objects §5, completing the §5 object types: dense voxel domain with
named float/vector/colour grids (density + temperature presets
smoke/fog/cloud/empty, deterministic fbm cloud), clipping, step
rate, threshold volume-to-mesh polygonisation (exposed voxel faces,
fog = exact domain box verified), slice extraction + preview,
grid operators fill/clear/scale/invert/blur/paint-sphere/add/
delete/rename/resample-resolution, Principled Volume shader binding
(density attribute/scale, anisotropy, absorption, emission,
blackbody); point clouds with radius/colour + typed attribute
columns (float/int/bool/vector/colour, aligned through operators),
grid/sphere/box/helix presets (seeded scatter), add/delete/
duplicate/move/scale points, attribute lifecycle, convert-to-mesh
(octahedron per point, analytic volume), glTF POINTS + COLOR_0
export with radius/attributes in extras, volume threshold mesh +
shader/grid metadata in extras; `blender.updateVolume/
volumeOperator/volumeStatistics/volumeSlice/updatePointCloud/
pointCloudOperator/pointCloudStatistics` auto-MCP, Add presets,
VolumeProperties/PointCloudProperties sidebars, viewport threshold
mesh (transparent/wire) + bounds/slice plane + coloured points).
Slice 12 implemented 2026-12-27 (empty/light/camera/speaker
objects §5: all eight empty display types + image billboard
(opacity/offset/depth/ortho-persp-side flags), point/sun/spot/area
lights (power/colour/radius/shape/spot cone+blend/shadow/cutoff,
illuminance readout, real three.js lights in viewport), camera
(perspective/orthographic, focal/sensor fit/shift/clip, DOF
focus/f-stop/blades, passepartout, safe areas, background images,
FOV derived), speaker (volume/pitch/mute, inverse/linear/exponential
distance models, cone angles/outer volume, gain readout);
`blender.updateEmpty/updateLight/updateCamera/updateSpeaker/
sceneObjectStatistics` auto-MCP, Add presets per light type + empty
display type, SceneObjectProperties sidebar, frustum/cone/area
helpers; glTF export carries camera lens/clip, KHR_lights_punctual
point/spot/directional, area/speaker/empty data in node extras).
Slice 11 implemented 2026-12-27 (lattice objects §5 + Lattice
deform modifier §3: U/V/W resolution control grid spanning the unit
box in lattice-object local space, per-axis linear/cardinal/B-spline
interpolation, outside flag with extrapolation, operators
move-point/set-resolution (shape-preserving resample)/set-interpolation/
set-outside/mirror/reset, statistics; modifier deforms through both
objects' evaluated transforms with strength blend, evaluated in
viewport echo, evaluatedObject, applyModifier and glTF export;
LatticeProperties sidebar + always-visible cage, Add > Lattice; all
auto-MCP). Slice 10 implemented 2026-12-27 (NURBS surface objects §5:
tensor-product rational B-spline control net, U/V order + resolution
+ cyclic + endpoint interpolation + per-point weights, patch/ <!-- req:blender-editor-0198 -->
cylinder/sphere/torus presets (evaluated radii/areas analytic- <!-- req:blender-editor-0199 -->
verified), operators move/weight/switch-direction/transpose/toggle-
cyclic/extrude/subdivide/delete-row, convert-to-mesh, statistics,
selected control-cage viewport overlay, SurfaceProperties sidebar;
all auto-MCP). Slice 9 implemented 2026-12-27 (text objects §5: body,
server font picker + bold/italic styles, size, align X/Y incl.
justify, character/word/line spacing, shear, text-box wrap,
extrude/bevel/offset/resolution/fill mode via hole-aware glyph
triangulation server-side (HarfBuzz shaping incl. CS/SK diacritics,
analytic ring volume verified), follow-curve bend, convert to
mesh/curve, special-character insert, TextProperties sidebar;
evaluated mesh cached on the object by the server so viewport/
modifiers/glTF consume it; all auto-MCP). Slice 8 implemented 2026-12-27 (metaball objects §5: ball /
capsule / plane / ellipsoid / cube elements with radius, stiffness
falloff exponent, size, rotation, negative influence; implicit field
summed and polygonised server-side by marching tetrahedra with
gradient-oriented winding (analytic ball volume verified), threshold
+ viewport/render resolution, name-prefix family sharing with the <!-- req:blender-editor-0200 -->
basis object owning the surface, wire/bounds display, element <!-- req:blender-editor-0201 -->
operators add/delete/duplicate/retype/move, convert-to-mesh, glTF
export of the family basis at render resolution, MetaballProperties
sidebar; all auto-MCP). Slice 7 implemented 2026-12-27 (curve objects §5: Bézier /
NURBS / poly splines with handle types, radius/tilt/weight, cyclic,
order + endpoint interpolation; server evaluation to bevel tube
(parallel-transport/Z-up twist, fill caps) or extruded filled cyclic
profile (ear-clipped caps), line display when unbevelled; curve
operators subdivide (de Casteljau-exact) / switch direction / toggle
cyclic / extrude+delete point / handle type / spline-type conversion /
radius/tilt/move point / add+delete spline; convert-to-mesh,
statistics, glTF export of evaluated mesh, Add-curve presets +
CurveProperties sidebar; all auto-MCP). Slice 6 implemented 2026-12-27 (knife tool K: view-space
ribbon cut server operator `knifeCut` — occlusion depth test,
cut-through, snap to vertices/edge midpoints, axis cut, angle
constrain, measure display; panel click-to-place path with overlay,
Enter/Esc/Backspace, sidebar options; edge endpoints inserted into
neighbour faces so cuts stay watertight, interior endpoints fan
their face). Slice 5 implemented 2026-12-27 (vertex bevel Ctrl+Shift+B:
width/segments/profile/clamp-overlap, closed-fan cap + boundary
corners, adjacent vertices together; bisect plane cut: arbitrary
plane via MCP, axis+offset in panel, fill caps chained from
intersection segments incl. multiple loops, clear inner/outer;
loop cut gains smoothness/even/flipped; edit-mode sidebar extracted
to `EditModeSidebar.tsx`). Slice 4 implemented 2026-12-27 (bevel edges Ctrl+B: width,
segments, profile, clamp overlap, miter seams at adjacent edges,
corner patches, manifold-verified on cube/cylinder/torus/sphere;
loop cut and slide Ctrl+R: edge-ring walk across quads, cuts count,
single-cut slide factor, open strips + closed loops; both server
operators via blender.meshOperator, auto-MCP, Mesh menu + sidebar
parameters). Slice 3 implemented 2026-12-27 (modifier stack: Array/Mirror/Subdivision Catmull-Clark+Simple/Solidify/Simple Deform/Triangulate/Smooth, add/reorder/duplicate/mute/apply, server evaluation + glTF export applied; constraint stack: Copy Location/Rotation/Scale/Transforms, Limit Location/Rotation/Scale, Damped Track, influence/axes/target, cycle-safe; panel stack UI; MCP tools auto-projected). Slice 2 implemented 2026-12-27 (the maintainer picked three.js WebGPU +
manifold-3d + Rapier + headless Cycles). Slice 1: panel + WebGPU
viewport + object mode + glTF import/export + MCP tools. Slice 2 (mesh
modelling, §6 item 2 core): editable mesh model on objects
(`BlenderMesh` shared vertices + polygon faces, materialised from
primitives), server operators (`blender.meshOperator`, auto-MCP) —
extrude region/individual, inset, subdivide, poke, triangulate, bridge
faces, delete faces/vertices, flip/recalculate normals, merge by
distance, proportional vertex transform (falloffs), smooth vertices,
mirror, shade smooth — plus `blender.meshStatistics`; edit mode in the
panel (Tab, 1/2/3 vertex/edge/face select with screen-space + raycast
picking, shift-add, overlay wireframe/vertices/selection, Mesh toolbar
menu, operator parameters + statistics in the sidebar, E/I/X/A keys);
edited meshes render in the viewport and export through glTF.
Remaining slice-2 scope: knife project, modal tools (bevel/loop-cut drag),
loop-cut falloff type, bevel loop slide + miter types,
proportional/mirror compose in modal tools, bevel profile/taper
objects, curve pen/draw tools, multi-object editing. Parity checklist: `.agents/requirements/blender.md` (715 boxes,
slice-1/2 items partial, none flipped until full parity behaviour
verifies).

- Panel id `blender:<sceneId>`; one panel per open scene, several panels <!-- req:blender-editor-0202 -->
  may view one scene (viewport + shader editor + outliner) and stay in
  sync through the server scene session (§4).

interface SceneDocument { <!-- req:blender-editor-0203 -->
  schemaVersion: number            // migrates forward, one step per version
  id: string; name: string
  scenes: Scene[]; activeSceneId: string
  dataBlocks: Record<DataBlockId, DataBlock>
  libraries: LibraryRef[]          // linked external files
  assets: AssetMeta[]

type DataBlock = <!-- req:blender-editor-0091 -->
<!-- req:blender-editor-0092 -->

  | ObjectBlock | MeshBlock | CurveBlock | SurfaceBlock | MetaballBlock
  | TextBlock | ArmatureBlock | LatticeBlock | CameraBlock | LightBlock
  | SpeakerBlock | VolumeBlock | PointCloudBlock | GreasePencilBlock
  | MaterialBlock | TextureBlock | ImageBlock | WorldBlock
  | CollectionBlock | ActionBlock | NodeTreeBlock | BrushBlock
  | MovieClipBlock | MaskBlock | SoundBlock | PaletteBlock
interface DataBlockBase { <!-- req:blender-editor-0093 -->
  id: string                       // stable UUID, survives rename
  name: string                     // unique per type, Blender .001 suffixing
  users: number; fakeUser: boolean
  customProperties: CustomProperty[]
  animation?: AnimationData         // action, NLA tracks, drivers
  library?: LibraryRef             // linked origin, override map

- Geometry: mesh = half-edge topology + attribute tables per domain <!-- req:blender-editor-0094 -->
  (point, edge, face, face-corner) with typed columns (float, int,
  bool, vector, colour, string). Curves = splines with per-point
  attributes; volumes = grid references; Grease Pencil = layers of
  strokes with per-point attributes. One attribute system serves mesh,
  curves, point clouds, instances and geometry nodes.
- Dependency graph: nodes are data-blocks + modifier/constraint/driver <!-- req:blender-editor-0095 -->
  stages; edits tag dirty stages; evaluation produces evaluated objects
  (final geometry buffers + instance lists + material assignment) per
  view layer. Transform-only edits re-evaluate matrices only.
- Operators are the only mutation path. Every operator is a typed, <!-- req:blender-editor-0096 -->
  serialisable record `{ id, properties, selectionSnapshot }` executed
  server-side, logged for undo/redo, replayable for collaboration and
  scripting. Undo stores operator inverses / data deltas (stroke deltas
  for sculpt), capped by step count and memory budget.
- Storage: Postgres rows for document metadata, data-block JSON, and <!-- req:blender-editor-0097 -->
  operator log; large binary payloads (geometry buffers, images, caches,
  render output) as content-addressed blobs on server disk referenced
  from Postgres. Native file export is a zip container
  (`scene.json` + `buffers/` + `images/`) with a versioned manifest.
- IDs and names: UUID identity, Blender-style unique naming, rename <!-- req:blender-editor-0098 -->
  propagates by id reference everywhere (drivers, constraints, nodes).

- Renderer abstraction `ViewportRenderer` with one implementation per <!-- req:blender-editor-0099 -->
  §7 D1 decision; the editor core speaks in evaluated buffers, never in
  renderer scene-graph objects. React owns chrome and inspectors; the
  viewport canvas is imperative (buffers, gizmos, overlays updated
  outside React render).
- Buffer streaming: server sends evaluated geometry as binary frames <!-- req:blender-editor-0100 -->
  (positions, normals, UVs, colour, indices, instance matrices) keyed
  by object id + evaluation version; the client uploads to GPU buffers
  and swaps atomically per object. Draco/meshopt compression on the
  wire for large buffers (§7 D7).
- Picking: GPU ID-buffer pass (object/element ids) for click/box/lasso <!-- req:blender-editor-0101 -->
  selection at any scene size; CPU BVH raycast for snapping, knife and
  brush projection against the view-model copy.
- Overlays: grid, axes, cursor, origins, relationship lines, normals, <!-- req:blender-editor-0102 -->
  face orientation, wireframe, statistics — drawn as line/point passes

  hit-testing in screen space; modal operators (G/R/S, bevel, loop cut,
  knife) run as client state machines feeding §4 tiers.
- Materials in viewport: Principled BSDF node graphs compile to the <!-- req:blender-editor-0103 -->
  renderer's PBR material (subset mapping table in §8); material
  preview and rendered shading modes add environment lighting, shadows,
  AO, bloom and depth of field per the Eevee-equivalent checklist.
- Multiple viewports share one buffer store; each viewport keeps its <!-- req:blender-editor-0104 -->
  own camera, shading, overlays, local collections and view layer.

Authoritative on the server: scene state, operator execution, undo, <!-- req:blender-editor-0105 -->
dependency-graph evaluation, geometry kernels (boolean, remesh,
decimate, subdiv), geometry-nodes evaluation, simulation (physics,
particles, hair dynamics, fluid/smoke), baking (textures, caches,
geometry nodes), path tracing, compositing, tracking solves, sequencer
rendering, every import/export conversion, scripting execution.

Client interaction tiers (the honest split — a pointer event that waits <!-- req:blender-editor-0106 -->
for a server round trip before painting misses the 16.7 ms frame budget
as soon as tunnel RTT + evaluation exceeds one frame, which sculpt and
modal modelling hit immediately):

<!-- req:blender-editor-0107 -->

| T1 client prediction | modal transform of selected elements (proportional weights precomputed server-side per selection), sculpt stroke displacement on the local buffer copy, paint stroke colour, curve handle drag | same frame, reconciled |
| T2 server operator | operator commit on release / coalesced during drag (≤ 30/s), full re-evaluation, evaluated-buffer diff stream back | RTT + evaluation; client prediction covers the gap |
| T3 server job | render, simulation bake, texture bake, tracking solve, export, script run: queued, progress-streamed, cancellable, resumable | seconds–hours, frame/tile streaming |

- Reconciliation: every T1 prediction carries the evaluation version it <!-- req:blender-editor-0108 -->
  started from; server diffs for a newer version replace predicted
  buffers wholesale per object. Divergence is visible only as a
  correction snap, bounded by keeping T2 coalescing tight during drags.
- Transport: one websocket per scene session; JSON control frames + <!-- req:blender-editor-0109 -->
  binary buffer frames (terminal-proven pattern); tRPC for CRUD, file
  import/export upload/download, job management.
- Collaboration rides the same operator log: remote operators apply <!-- req:blender-editor-0110 -->
  server-side in order, presence/selection broadcast as control frames.
- Offline: T0/T1 keep working on the view model; operators queue and <!-- req:blender-editor-0111 -->
  replay on reconnect with server-side conflict resolution.

<!-- req:blender-editor-0112 -->

| Format | Direction | Route (§7 D5/D7) |

<!-- req:blender-editor-0113 -->

| Native (`.dockblend` zip) | read/write | own schema, lossless |
| `.blend` | import/export | headless Blender bridge server-side (recommended) |
| glTF 2.0 `.gltf`/`.glb` | import/export | own reader/writer, Draco option |
| FBX | import/export | ufbx/assimp-class server library (decision D7) |
| OBJ + MTL, STL, PLY | import/export | own reader/writer |
| USD `.usd/.usda/.usdc/.usdz` | import/export | OpenUSD tooling server-side (decision D7) |
| Alembic `.abc` | import/export | Alembic library server-side (decision D7) |
| OpenVDB `.vdb` | import/export | volume grid IO server-side |
| Collada, X3D, DXF, SVG | import/export | own reader/writer, later slices |
| Images/video/audio | import/export | server ffmpeg + image codecs; EXR multilayer for render/bake |

Mapping fidelity per format is a table in the slice that lands it: <!-- req:blender-editor-0114 -->
which data survives (materials, skinning, shape keys, animation,
custom properties, node graphs) and which converts (node graph →
Principled parameters for glTF/FBX/USD preview surface).

### 6. Sequencing (viewport + modelling first) <!-- req:blender-editor-0115 -->

Each slice flips its parity boxes only with verification (§8). Slices <!-- req:blender-editor-0116 -->
land top-down through `.agents/requirements/blender.md` sections.

0. **Decisions + spikes.** The maintainer picks D1–D7 (§7). Spikes: viewport <!-- req:blender-editor-0117 -->
   orbit/select/transform on a 1M-tri glTF; sculpt stroke T1 prediction
   over the tunnel with RTT measurement; headless Blender bridge import
   of a fixture `.blend`. Add `blender` to the verify parity list.
1. **Panel + viewport + object mode** (§1–§3 of parity): panel contract, <!-- req:blender-editor-0118 -->
   scene model, operator log, primitives, transforms/gizmos/snapping,
   collections/outliner, native save/load, glTF import/export.
2. **Mesh modelling** (§4–§5): edit mode, extrude/bevel/loop cut/knife/ <!-- req:blender-editor-0119 -->
   inset/bridge, proportional editing, mirror, curves/text/metaballs.
3. **Modifiers + constraints** (§3 stacks): full modifier list on the <!-- req:blender-editor-0120 -->
   dependency graph, constraint stack, drivers groundwork.
4. **UV + shading + texture paint** (§7–§8): unwrap/pack, shader node <!-- req:blender-editor-0121 -->
   editor, Principled viewport materials, image editor, baking.
5. **Sculpt + retopology** (§6): brushes, dyntopo, multires, remesh, <!-- req:blender-editor-0122 -->
   face sets, masks, retopo tools, high-to-low baking.
6. **Geometry nodes** (§9): field system, node library, simulation/ <!-- req:blender-editor-0123 -->
   repeat/foreach zones, spreadsheet, tool node groups.
7. **Rigging + animation** (§12–§13): armature, weight paint, pose <!-- req:blender-editor-0124 -->
   library, timeline/dope sheet/graph/NLA, drivers, shape keys.
8. **Particles/hair + physics** (§10–§11): emitters, hair curves + <!-- req:blender-editor-0125 -->
   grooming, rigid/soft/cloth, fluid/smoke, dynamic paint, ocean.
9. **Grease Pencil** (§14): draw/edit/sculpt strokes, layers, modifiers, <!-- req:blender-editor-0126 -->
   line art, 2D animation workspace.
10. **Rendering + compositor** (§15): Eevee-equivalent viewport render, <!-- req:blender-editor-0127 -->
    path-tracing job service, passes/cryptomatte, compositor nodes,
    sequencer-grade colour management.
11. **Sequencer + tracking** (§16–§17): strips/effects/proxies, movie <!-- req:blender-editor-0128 -->
    clip tracking, camera solve, masking, stabilization.
12. **Scripting + add-ons** (§18): API surface, sandboxed execution, <!-- req:blender-editor-0129 -->
    add-on manager, bundled add-on parity set, extension manifest.

### 7. Dependency decisions for the maintainer <!-- req:blender-editor-0130 -->

Every item: options, trade-offs, recommendation. Implementation starts <!-- req:blender-editor-0131 -->
after the maintainer picks; defaults below are the recommended path.

#### D1 — Viewport renderer <!-- req:blender-editor-0132 -->

- **three.js (already installed)** — WebGL2 today, WebGPURenderer <!-- req:blender-editor-0133 -->
  progressive path, huge loader/material ecosystem, R3F/drei already in
  tree. Editor core uses imperative three (buffer-level control);
  R3F stays for vendor components. Gizmo/picking/overlay machinery is
  ours to build on top.
- **Babylon.js** — batteries included (gizmos, node material editor, <!-- req:blender-editor-0134 -->
  physics integration, WebGPU), strong glTF. Costs: a second engine
  beside three in the same app, larger chunk, material model still
  needs Principled mapping, editor machinery still mostly ours.
- **Custom WebGPU renderer** — exact control (ID picking, overlays, <!-- req:blender-editor-0135 -->
  compute sculpt/paint, path tracing in one stack). Costs: material/
  shader system, loaders, shadows, post chain all from scratch;
  WebGPU availability varies by browser, WebGL2 fallback doubles work.
- **Recommendation: three.js**, imperative core, WebGL2 baseline with <!-- req:blender-editor-0136 -->
  WebGPURenderer adopted per-feature as it matures in three.

#### D2 — Mesh kernel <!-- req:blender-editor-0137 -->

- **Custom half-edge kernel (TypeScript, server)** — ngons, attributes, <!-- req:blender-editor-0138 -->
  seams/creases/sharp data, edit-mode operators, dyntopo all native to
  the model in §2. Robust booleans are the hard part.
- **manifold-3d (WASM)** — robust manifold booleans and mesh repair; <!-- req:blender-editor-0139 -->
  triangulated manifold input/output, attribute/ngon data rides outside
  it. Server-side WASM fits the Bun host.
- **OpenCascade / CGAL-class kernels** — CAD-grade B-rep, heavy native <!-- req:blender-editor-0140 -->
  dependency, model mismatch with polygon modelling.
- **Recommendation: custom half-edge kernel authoritative + <!-- req:blender-editor-0141 -->
  manifold-3d server-side for boolean/remesh robustness.**

#### D3 — Physics <!-- req:blender-editor-0142 -->

- **Rapier (WASM)** — fast rigid bodies, joints, CCD, character <!-- req:blender-editor-0143 -->
  controller, deterministic stepping, active maintenance, JS/TS API.
  Soft body/cloth are outside its scope.
- **cannon-es** — pure JS, small; solver quality and performance trail <!-- req:blender-editor-0144 -->
  Rapier, maintenance is minimal.
- **Ammo.js (Bullet WASM)** — rigid + soft body + cloth in one engine; <!-- req:blender-editor-0145 -->
  large, dated build, awkward API, determinism weaker.
- **Jolt (WASM)** — excellent rigid-body performance; younger JS <!-- req:blender-editor-0146 -->
  bindings.
- **Recommendation: Rapier for rigid bodies + custom XPBD cloth/soft <!-- req:blender-editor-0147 -->
  solver server-side** (cloth parity needs sewing/pressure/self-collision
  control anyway); Ammo stays the fallback if soft-body parity gates on
  Bullet behaviour.

#### D4 — Path tracing (Cycles parity) <!-- req:blender-editor-0148 -->

- **Headless Blender + Cycles server-side** — true Cycles output, <!-- req:blender-editor-0149 -->
  `.blend` fidelity, every shader node exact. Costs: Blender install
  on the VM (large), CPU-only rendering on this VM (slow at production
  samples), GPL process boundary to respect (separate process, file
  exchange), version pinning.
- **Custom path tracer** (WebGPU compute client-side, or server CPU) — <!-- req:blender-editor-0150 -->
  integrated with scene model and viewport; years of work to approach
  Cycles feature depth (volumes, hair, SSS, caustics, guiding).
- **three-gpu-pathtracer-class library** — quick viewport path tracing <!-- req:blender-editor-0151 -->
  for material preview; feature subset (no full node graphs, volumes,
  hair parity).
- **Recommendation: tiered** — Eevee-equivalent realtime viewport (D1), <!-- req:blender-editor-0152 -->
  library path tracer for rendered-preview shading, headless Cycles as
  the final-render job service. Custom tracer only if Cycles service
  limits bite in practice.

#### D5 — `.blend` format strategy <!-- req:blender-editor-0153 -->

- **Direct `.blend` parser** — SDNA struct layouts per Blender version; <!-- req:blender-editor-0154 -->
  reading geometry/materials is feasible, full fidelity (node graphs,
  drivers, animation, grease pencil) tracks Blender internals forever.
- **glTF-native internal model** — interchange-first; loses Blender-only <!-- req:blender-editor-0155 -->
  data (modifiers, constraints, node graphs, grease pencil) by design.
- **Own scene model + headless Blender bridge** — Blender converts <!-- req:blender-editor-0156 -->
  `.blend` ↔ interchange (USD/glTF + sidecar JSON for Blender-only
  data) server-side; export reverses it. Fidelity bounded by the
  sidecar mapping, which grows slice by slice.
- **Recommendation: own scene model (§2) + headless Blender bridge for <!-- req:blender-editor-0157 -->
  `.blend` import/export** (shared with D4), glTF/USD as interchange,
  direct parser only for file metadata/thumbnail preview.

#### D6 — Sculpting data structures <!-- req:blender-editor-0158 -->

- **Half-edge + BVH/spatial hash (server authoritative, client mirror <!-- req:blender-editor-0159 -->
  for T1)** — dyntopo split/collapse, multires levels as subdivision
  hierarchy, masks/face sets as attribute columns, stroke-delta undo.
- **Voxel SDF sculpting** — robust booleans/remesh feel, loses crisp <!-- req:blender-editor-0160 -->
  topology control and multires workflow.
- **GPU compute sculpting (WebGPU)** — fastest strokes; authoritative <!-- req:blender-editor-0161 -->
  state then lives client-side, against the server rule.
- **Recommendation: half-edge + BVH**, voxel remesh as an operator, <!-- req:blender-editor-0162 -->
  GPU acceleration later inside the T1 prediction tier.

#### D7 — Supporting libraries (flagged as a bundle) <!-- req:blender-editor-0163 -->

- Picking/snapping BVH: `three-mesh-bvh` (client) vs custom (shared <!-- req:blender-editor-0164 -->
  client/server). Recommend custom shared BVH over attribute buffers.
- Buffer compression: meshoptimizer + Draco encoder/decoder (WASM). <!-- req:blender-editor-0165 -->
- Textures: KTX2/Basis transcoder for GPU-compressed streaming. <!-- req:blender-editor-0166 -->
- Colour: OpenColorIO (WASM or server native) for AgX/Filmic/ACES <!-- req:blender-editor-0167 -->
  parity; three colour management covers the viewport subset first.
- Denoise: OpenImageDenoise binary server-side for path-traced output. <!-- req:blender-editor-0168 -->
- Media: ffmpeg server-side (sequencer, proxies, video output, audio). <!-- req:blender-editor-0169 -->
- Format libraries: ufbx or assimp (FBX), OpenUSD tools (USD), Alembic <!-- req:blender-editor-0170 -->

  pandoc/Typst today.
- Node editor UI: reuse React Flow (Diagram) vs custom canvas editor <!-- req:blender-editor-0171 -->
  for shader/geometry/compositor graphs. Recommend evaluating React
  Flow first (already in tree, Dagre layout), custom only on measured
  limits with 500+ node graphs.

- Fixture corpus: Blender-authored scenes per parity section, stored <!-- req:blender-editor-0172 -->
  with the repo test fixtures; each slice adds its fixtures before its
  boxes flip.
- Round-trip harnesses: `.blend` via the bridge (data-block diff), <!-- req:blender-editor-0173 -->
  glTF/FBX/USD/Alembic (geometry/material/animation diff thresholds),
  native format (exact).
- Operator tests: headless server-side execution against fixtures, <!-- req:blender-editor-0174 -->
  asserting evaluated-geometry hashes (deterministic evaluation, §2).
- Viewport tests: headless browser (pwtest) orbit/select/transform/ <!-- req:blender-editor-0175 -->
  sculpt-stroke flows with screenshot + frame-time measurement;
  reference scene budget 60 fps orbit at 1M triangles on the Mac
  client, panel-open skeleton under 100 ms from prefetched chunk.
- Render diffs: fixture scenes rendered through the job service vs <!-- req:blender-editor-0176 -->
  Blender Eevee/Cycles references within stated tolerance per pass.
- `bun run verify` gains the `blender` parity count in slice 0; rising <!-- req:blender-editor-0177 -->
  checked count is the progress claim, per ADR-0022.
- i18n completeness (EN/CS/SK missing-key report) joins verify when <!-- req:blender-editor-0178 -->
  the first UI strings land.

  The headless-Cycles service (D4) passes this gate by construction;
  CPU-only VM rendering sets the practical sample/resolution envelope,
  and render jobs expose progress, cancel and resume inside it.

  add-on parity set ships built-in. Third-party Blender add-ons run
  through the headless Blender bridge as batch jobs, with results
  imported back — interactive `bpy` add-on hosting is its own product
  surface, scoped separately if the maintainer wants it.

  scripts target this API. Exact `bpy` binary compatibility is the
  bridge's job (D5), measured by the round-trip harness.
- **FBX gate:** FBX fidelity is bounded by the chosen library (D7); <!-- req:blender-editor-0179 -->
  the mapping table in slice 1 states what survives, and glTF/USD are
  the recommended interchange formats.
- **Browser GPU gate:** WebGL2 is the baseline feature matrix; <!-- req:blender-editor-0180 -->
  WebGPU features (compute sculpt prediction, path-traced preview)
  light up per-browser capability detection with identical scene
  results.

  frame rate over the tunnel; measured RTT from the slice-0 spike sets
  the T2 coalescing rate and the prediction horizon.

1. D1 renderer: three.js (recommended) / Babylon.js / custom WebGPU. <!-- req:blender-editor-0181 -->
2. D2 mesh kernel: custom half-edge + manifold-3d (recommended). <!-- req:blender-editor-0182 -->
3. D3 physics: Rapier + custom XPBD cloth/soft (recommended) / Ammo. <!-- req:blender-editor-0183 -->
4. D4 path tracing: tiered with headless Cycles service (recommended). <!-- req:blender-editor-0184 -->
5. D5 `.blend`: own model + headless Blender bridge (recommended). <!-- req:blender-editor-0185 -->
6. D6 sculpting: half-edge + BVH (recommended). <!-- req:blender-editor-0186 -->
7. D7 supporting bundle: BVH, meshopt/Draco, KTX2, OpenColorIO, <!-- req:blender-editor-0187 -->
   OpenImageDenoise, ffmpeg, ufbx/assimp, OpenUSD, Alembic, React Flow
   evaluation for node editors.
8. Headless Blender on the VM: install size, version pinning, and <!-- req:blender-editor-0188 -->
   CPU-render envelope accepted as the D4/D5 service host.
9. Native format name/extension (`.dockblend` placeholder in §5). <!-- req:blender-editor-0189 -->
