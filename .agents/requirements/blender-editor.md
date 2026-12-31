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
| T0 client echo | camera orbit/pan/zoom, gizmo drag transform of evaluated buffers, selection highlight, brush cursor, overlay updates | same frame |
| T1 client prediction | modal transform of selected elements, sculpt stroke displacement on the local buffer copy, paint stroke colour, curve handle drag | same frame, reconciled |
| T2 server operator | operator commit on release / coalesced during drag (≤ 30/s), full re-evaluation, evaluated-buffer diff back | RTT + evaluation; client prediction covers the gap |
| T3 server job | render, simulation bake, texture bake, tracking solve, export, script run: queued, progress-streamed, cancellable | seconds–hours |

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
| Native (`.dockblend` zip) | read/write | own schema, lossless (§2 storage split) | still open; name/extension unconfirmed |
| `.blend` | import/export | headless Blender bridge server-side (§8 D5) | still open |
| glTF 2.0 `.gltf`/`.glb` | import/export | own reader/writer; Draco option (§8 D7) | implemented; Draco still open |
| FBX | import/export | ufbx/assimp-class server library (§8 D7) | still open |
| OBJ + MTL, STL, PLY | import/export | own reader/writer | still open |
| USD `.usd/.usda/.usdc/.usdz` | import/export | OpenUSD tooling server-side (§8 D7) | still open |
| Alembic `.abc` | import/export | Alembic library server-side (§8 D7) | still open |
| OpenVDB `.vdb` | import/export | volume grid IO server-side | still open (dense grid model implemented) |
| Collada, X3D, DXF, SVG | import/export | own reader/writer, later slices | still open; SVG implemented for Grease Pencil/UV only |
| Images/video/audio | import/export | server ffmpeg + image codecs; EXR multilayer for render/bake | still open |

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
