# Blender-parity 3D editor panel — umbrella contract

Status: partial, implemented core. This file is the umbrella module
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

## Goal

A Dockflow panel with Blender parity: modelling, sculpting, UV, shading,
geometry nodes, particles/hair, physics, rigging, animation, Grease
Pencil, rendering/compositing, video sequencer, motion tracking, and a
scripting/add-on surface — inside the Dockflow shell (titlebar toolbar,
context menus, keybinding registry, omnibar, per-account persistence),
with authoritative processing on the server per ADR-0017.

## 1. Panel contract

- Panel id `blender`, component
  `packages/client/src/panels/BlenderPanel.tsx`; one panel per open
  scene.
- Content: the editor area grid (Blender workspaces as in-panel layout
  presets: Layout, Modelling, Sculpting, UV Editing, Texture Paint,
  Shading, Animation, Rendering, Compositing, Geometry Nodes, Scripting,
  2D Animation, VFX, Video Editing). Editor areas split/join inside the
  panel; each area hosts one editor type (viewport, outliner,
  properties, shader/geometry/compositor node editor, UV/image editor,
  timeline/dope sheet/graph/NLA, sequencer, clip editor, spreadsheet,
  file/asset browser, text editor, console).
- Chrome integration, all through existing registries:
  - Global toolbar: mode switcher, transform orientation, pivot point,
    snap/proportional toggles, shading mode, workspace picker — the
    focused-target layer carries selection-scoped actions.
  - Context menu: target types `blender-object`, `blender-collection`,
    `blender-material`, `blender-node`, `blender-strip`,
    `blender-keyframe`, `blender-asset`, each with grouped actions.
  - Keybindings: Blender keymap preset registered in the keybinding
    registry, scoped to panel focus, rebindable in Settings, conflicts
    with shell bindings resolved in favour of the shell.
  - Omnibar: operator search (F3 equivalent), object/collection/material
    jump, workspace switch, render/bake job status.
  - Sidebar: outliner + properties inspector as the panel's own sidebar,
    consistent with the main sidebar styling.
- Persistence: scene document + workspace layout + preferences persist
  localStorage + Postgres per account ("data everywhere"); save via
  File menu / Cmd+S through the revisioned save queue (ADR-0027).
  Scenes persist in Postgres (`blender_scenes`) with a localStorage
  mirror; the newer copy wins on sign-in.
- Loading: lazy panel chunk, idle-prefetched; skeleton with scene name
  and object count while evaluated buffers stream in. Shell bundle
  budget is unchanged with the panel closed.

## 2. Scene / document model

Authoritative model lives on the server. The client holds a view model:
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

- Geometry: mesh = shared vertices + polygon faces on the object
  (`BlenderMesh`, materialised from primitives), with per-face material
  indices, UV maps, vertex groups, mask/paint colour and face sets.
  Curves, surfaces, metaballs, text, lattices, volumes, point clouds,
  empties, lights, cameras and speakers are object types evaluated
  server-side to meshes/readouts the viewport and glTF export consume.
- Evaluation is deterministic: same document + inputs = same evaluated
  geometry, so server evaluation, viewport echo, glTF export and baking
  agree. Caps bound evaluated vertices/instances with a warning rather
  than unbounded allocation.
- Operators are the mutation path: typed server procedures
  (`blender.*`, auto-projected as MCP tools, session-gated and
  owner-scoped), so human and agent paths share procedures,
  permissions and confirmation gates. Engines are pure TypeScript in
  `packages/client/src/lib/blender/`, shared by server evaluation
  (authoritative) and the client viewport echo.
- IDs and names: stable ids survive rename; Blender-style unique
  naming per data-block type; rename propagates by id reference
  everywhere (drivers, constraints, nodes).

## 3. Viewport architecture

- three.js viewport (`three` 0.180), WebGPU renderer with WebGL
  fallback selected per capability; the editor core speaks in
  evaluated buffers, never in renderer scene-graph objects. React owns
  chrome and inspectors; the viewport canvas is imperative (buffers,
  gizmos, overlays updated outside React render).
- Picking: screen-space + raycast picking for object/element
  selection; overlays (grid, axes, cursor, origins, relationship
  lines, normals, face orientation, wireframe, statistics) drawn
  above the shaded pass, theme-coloured.
- Gizmos: transform gizmo + tool gizmos rendered in-viewport with
  hit-testing in screen space; modal operators (G/R/S, bevel, loop
  cut, knife) run as client state machines feeding §4 tiers.
- Materials in viewport: evaluated Principled BSDF parameters compile
  to three.js `MeshPhysicalMaterial` per material slot (geometry
  groups per slot); material preview and rendered shading modes add
  environment lighting, shadows, AO, bloom and depth of field.

## 4. Server-processing split and latency

Authoritative on the server: scene state, operator execution,
modifier/constraint/driver evaluation, geometry kernels (boolean,
remesh, decimate, subdiv), geometry-nodes evaluation, simulation
(physics, particles, hair dynamics), baking (textures, caches),
rendering/compositing evaluation, tracking solves, sequencer
rendering, every import/export conversion, scripting execution
(sandboxed Python-subset interpreter).

Client interaction tiers (a pointer event that waits for a server
round trip before painting misses the 16.7 ms frame budget as soon as
tunnel RTT + evaluation exceeds one frame):

| Tier | Work | Budget |
| --- | --- | --- |
| T0 client echo | camera orbit/pan/zoom, gizmo drag transform of evaluated buffers, selection highlight, brush cursor, overlay updates | same frame |
| T1 client prediction | modal transform of selected elements, sculpt stroke displacement on the local buffer copy, paint stroke colour, curve handle drag | same frame, reconciled |
| T2 server operator | operator commit on release / coalesced during drag (≤ 30/s), full re-evaluation, evaluated-buffer diff back | RTT + evaluation; client prediction covers the gap |
| T3 server job | render, simulation bake, texture bake, tracking solve, export, script run: queued, progress-streamed, cancellable | seconds–hours |

- Reconciliation: server evaluation replaces predicted buffers
  wholesale per object. Server evaluation is authoritative: the
  viewport shows the evaluated result, never a client-side
  approximation presented as final.

## 5. File formats

glTF 2.0 import/export is the implemented interchange route (own
reader/writer: evaluated meshes, per-slot PBR materials with KHR
extensions, cameras, punctual lights, TEXCOORD_0 from the render UV
map, baseColorTexture PNG; data without a glTF home rides in
extras). SVG import/export serves Grease Pencil strokes and UV
layout/test-grid export. Mapping fidelity per format is stated in
the slice contract that lands it: which data survives (materials,
skinning, shape keys, animation, custom properties, node graphs) and
which converts (node graph → Principled parameters).

## 6. Verification

- Fixture/analytic checks per parity section: evaluated-geometry
  assertions (deterministic evaluation, §2), analytic volumes/areas
  for evaluated object types.
- Operator tests: headless server-side execution against fixtures.
- Viewport tests: headless browser orbit/select/transform/sculpt-
  stroke flows with screenshot + frame-time measurement.
- `.dev/scripts/blender-smoke.ts` exercises procedures and MCP
  projection; unit tests run under `bun test ./.dev/tests/unit`.
- A parity box flips only on end-to-end verification of every clause;
  the rising checked count in [`blender.md`](blender.md) is the
  progress claim, per ADR-0022.
- i18n completeness (EN/CS/SK) for panel strings.

## 7. Hard limits and parity gates

Stated as gates: the parity claim for each area holds when its gate
passes, and the checklist box flips at that point.

- **Cycles parity gate:** final-render output matches Cycles on the
  fixture corpus (materials, volumes, hair, SSS, caustics, passes).
- **Add-on ecosystem gate:** add-ons written against this panel's API
  (§18 of parity) install, enable and run sandboxed; the bundled
  add-on parity set ships built-in.
- **Python API gate:** the API mirrors `bpy` shape (`data`, `context`,
  `ops`, `types`, `props`, handlers, timers) with Dockflow semantics;
  scripts target this API.
- **Browser GPU gate:** WebGL is the baseline feature matrix;
  WebGPU features light up per-browser capability detection with
  identical scene results.
- **Latency gate:** T1 prediction keeps sculpt/modal modelling at
  frame rate over the tunnel.
