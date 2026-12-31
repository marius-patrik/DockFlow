# Blender — Blender Parity Checklist <!-- req:blender-0001 -->

## Implemented requirements <!-- req:blender-0002 -->

Status: partial (PRD §5.18). Panel id `blender`, component <!-- req:blender-0003 -->
`plugins/3d/components/BlenderPanel.tsx`. Blender parity checklist
[`blender.md`](blender.md) carries 731
compound boxes, flipping only when every clause in a box verifies;
parity work is deferred behind the client-working freeze.

### Purpose <!-- req:blender-0004 -->

A Blender-parity 3D editor inside the Dockflow shell: modelling, <!-- req:blender-0005 -->
sculpting, shading, animation, simulation and rendering for anyone,
with heavy evaluation on the server and the client as viewport and
controls.

### Behaviour <!-- req:blender-0006 -->

- WebGPU viewport with object and edit modes; server mesh operators; <!-- req:blender-0007 -->
  modifier and constraint stacks evaluated server-side.
- Curve, metaball, text, NURBS-surface, lattice, volume and <!-- req:blender-0008 -->
  point-cloud objects; sculpt and paint modes with a full brush
  system; UV unwrapping and editing.
- Shading and materials with a shader node graph, texture paint and <!-- req:blender-0009 -->
  baking, geometry nodes, particles and hair, rigid-body physics.
- Rigging and armature, animation (actions, F-curves, NLA, drivers, <!-- req:blender-0010 -->
  shape keys), grease pencil, motion tracking and masking, a video
  sequencer.
- Rendering and compositor settings with pass catalogues; scripting <!-- req:blender-0011 -->
  and add-ons through a sandboxed Python-subset interpreter.
- Tools live in the global toolbar, menus, keybindings and omnibar <!-- req:blender-0012 -->
  contributions; the panel body stays content-focused. The panel
  renders its own toolbar only when the global toolbar is unplaced.

### API / data <!-- req:blender-0013 -->

- tRPC router `blender` (`packages/server/src/blender.ts` plus the <!-- req:blender-0014 -->
  `packages/server/src/blender-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool, so
  agents drive the same operations as the UI.
- Scenes persist per account in Postgres (`blender_scenes`, <!-- req:blender-0015 -->
  `packages/client/src/db/tables/blender-scenes.ts`) with a localStorage mirror; the
  newer copy wins on sign-in.
- Mesh, modifier, physics and render evaluation runs server-side; <!-- req:blender-0016 -->
  the client sends edits and renders results.

### Configuration <!-- req:blender-0017 -->

- No dedicated `settings.yaml` section today; scene, workspace and <!-- req:blender-0018 -->
  tool state persist with the scene and per account.
- Shell-wide keys (density, motion, icon sizes, toolbar placement) <!-- req:blender-0019 -->
  apply to this panel like every other. A new key lands only with a
  live consumer in this panel — a setting that changes nothing is a
  bug.

### Invariants <!-- req:blender-0020 -->

- Server evaluation is authoritative: the viewport shows the <!-- req:blender-0021 -->
  evaluated result, never a client-side approximation presented as
  final.
- A parity box flips only on end-to-end verification of every clause. <!-- req:blender-0022 -->
- Panel failure stays inside its error boundary; corrupt saved <!-- req:blender-0023 -->
  layouts skip unknown panels instead of breaking the shell.
- Human and agent paths share procedures, permissions and <!-- req:blender-0024 -->
  confirmation gates.

### Verification <!-- req:blender-0025 -->

- `.dev/scripts/blender-smoke.ts` exercises procedures and MCP projection; <!-- req:blender-0026 -->
  unit tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console. <!-- req:blender-0027 -->
- UI changes carry screenshots; behaviour changes flip the matching <!-- req:blender-0028 -->
  requirements box in the same change.

### Links <!-- req:blender-0029 -->

- PRD §5.18: [`../../PRD.md`](../PRD.md) <!-- req:blender-0030 -->
- Requirements: [`blender.md`](blender.md) <!-- req:blender-0031 -->
- Plan: [`../plans/blender-editor.md`](../plans/blender-editor.md) <!-- req:blender-0032 -->
  (slice plans alongside it: `blender-animation.md`,
  `blender-armature.md`, `blender-geometry-nodes.md`,
  `blender-grease-pencil.md`, `blender-particles.md`,
  `blender-physics.md`)
- Contracts: [`blender-editor.md`](blender-editor.md) (umbrella), <!-- req:blender-0806 -->
  [`blender-animation.md`](blender-animation.md),
  [`blender-armature.md`](blender-armature.md),
  [`blender-geometry-nodes.md`](blender-geometry-nodes.md),
  [`blender-grease-pencil.md`](blender-grease-pencil.md),
  [`blender-particles.md`](blender-particles.md),
  [`blender-physics.md`](blender-physics.md)
- Decisions: [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md), <!-- req:blender-0033 -->
  [`../decisions/0017-server-processing-client-frontend.md`](../decisions/0017-server-processing-client-frontend.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)

## Parity checklist <!-- req:blender-0034 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:blender-0035 -->

> **Parity = every box below checked + verified.** Not "mostly works", not <!-- req:blender-0036 -->
> "looks similar": each item is implemented, exercised end-to-end in the live
> client, and verified against Blender behaviour (including file round-trip
> where the item touches the scene format).
>
> **Implementation works through this list top-down.** Do not cherry-pick
> later sections while earlier ones are unchecked, except where a later item
> is a hard prerequisite for an earlier one (note the dependency inline).
>
> **Update boxes as landed:** flip `- [ ]` to `- [x]` in the same change that
> lands + verifies the item, and note the verification method/date if it is
> not obvious (e.g. `— verified 2026-12-27 vs Blender glTF fixture`).

## Architecture (maintainer rule) <!-- req:blender-0037 -->

- **Authoritative processing is server-side; the client is frontend only.** <!-- req:blender-0038 -->
  Scene state, history, dependency-graph evaluation, geometry kernels,
  simulation, baking, path tracing, compositing, tracking solves, and every
  import/export conversion execute on the server.
- **Client renders the viewport and captures input.** The client holds a <!-- req:blender-0039 -->
  renderable view model (evaluated geometry buffers, selection, gizmo and
  brush state), echoes transforms and brush strokes optimistically at frame
  rate, and reconciles with server diffs; the server result is the truth.
- **Latency strategy:** optimistic local echo for transforms, gizmos, modal <!-- req:blender-0040 -->
  operators and sculpt strokes; debounced/coalesced operator batches over
  websocket; streamed evaluated-geometry diffs for server-originated change
  (modifier re-evaluation, simulation frames, co-author edits). Full split,
  interaction tiers and measured latency (no budget gate): `.agents/plans/blender-editor.md`.
- Corollaries: offline = queued operators replayed on reconnect (the client <!-- req:blender-0041 -->
  keeps a view model, the engine stays server-side); large scenes stream
  evaluated buffers per object/collection; render/simulation jobs run as
  cancellable server jobs with progress, frame streaming and resume.

## 1. File, Scenes & Data-Blocks <!-- req:blender-0042 -->

- [ ] New file from template: General, 2D Animation, Sculpting, VFX, Video Editing <!-- req:blender-0043 -->
- [ ] New file from custom startup template; save startup file <!-- req:blender-0044 -->
- [ ] Open `.blend` (current + older Blender versions, forward-compat warning) <!-- req:blender-0045 -->
- [ ] Open recent files list (pinned, remove, clear) <!-- req:blender-0046 -->
- [ ] Recover last session; recover auto-save; recover unsaved scene <!-- req:blender-0047 -->
- [ ] Save (in place); Save As; Save Copy; incremental save (numbered suffix) <!-- req:blender-0048 -->
- [ ] Auto-save toggle + interval; temporary-file location setting <!-- req:blender-0049 -->
- [ ] Compress file on save toggle; relative/absolute path remapping on save <!-- req:blender-0050 -->
- [ ] Load UI / load factory settings toggles on open <!-- req:blender-0051 -->
- [ ] Trusted-file prompt for .dev/scripts/drivers on open (auto-run Python gate) <!-- req:blender-0052 -->
- [ ] File metadata: author, title, description, keywords, licence fields <!-- req:blender-0053 -->
- [ ] Multiple scenes per file: add, duplicate (link data / full copy), delete, rename <!-- req:blender-0054 -->
- [ ] Scene switching; scene strip in sequencer references another scene <!-- req:blender-0055 -->
- [ ] View layers: add, duplicate, delete, rename, enable/disable per render <!-- req:blender-0056 -->
- [ ] View layer passes and overrides (§15) <!-- req:blender-0057 -->
- [ ] World data-block: add, duplicate, delete, rename, fake user (slice 26: all of it + set-active/purge-unused, multiple worlds per scene, mist settings; compound box stays open) <!-- req:blender-0058 -->
- [ ] Data-block model: objects, meshes, curves, materials, textures, images, actions, node trees, collections, armatures, cameras, lights, fonts, sounds, movie clips, masks, palettes, brushes, workspaces <!-- req:blender-0059 -->
- [ ] Data-block user count display; fake-user pin; orphan purge (recursive) <!-- req:blender-0060 -->
- [ ] Rename data-block everywhere (outliner, properties, search) <!-- req:blender-0061 -->
- [ ] Duplicate data-block with/without linked data (single-user copy) <!-- req:blender-0062 -->
- [ ] Append data-blocks from another file (objects, materials, node groups, actions, collections, worlds, scenes) <!-- req:blender-0063 -->
- [ ] Link data-blocks from another file (live reference, reload on change) <!-- req:blender-0064 -->
- [ ] Library override: make override of linked object/collection, edit overridden properties, reset, resync <!-- req:blender-0065 -->
- [ ] Proxy legacy files converted to library overrides on load <!-- req:blender-0066 -->
- [ ] Relocate / find missing files (textures, libraries, caches, fonts, sounds) <!-- req:blender-0067 -->
- [ ] Pack resources into file (textures, fonts, sounds); unpack with path options <!-- req:blender-0068 -->
- [ ] External data: make paths relative/absolute, report missing, pack/unpack all <!-- req:blender-0069 -->
- [ ] Asset browser: mark asset, catalogs (create, rename, move, delete), tags, description, author, licence <!-- req:blender-0070 -->
- [ ] Asset browser: drag asset into scene (append/link/override), asset shelf in viewport <!-- req:blender-0071 -->
- [ ] Asset libraries: local, per-account server library, shared library paths <!-- req:blender-0072 -->
- [ ] Pose library assets (§12); material/object/node-group assets <!-- req:blender-0073 -->
- [ ] Undo history panel: jump to step, undo/redo depth setting <!-- req:blender-0074 -->
- [ ] Global undo across modes; per-mode undo steps labelled with operator name <!-- req:blender-0075 -->
- [ ] Redo panel (adjust last operator) after every operator with properties <!-- req:blender-0076 -->
- [ ] Operator search (F3): run any operator by name with property defaults <!-- req:blender-0077 -->
- [ ] Info editor: operator log, copy operator as script call <!-- req:blender-0078 -->
- [ ] Splash screen: version, recent files, templates, release notes link <!-- req:blender-0079 -->
- [ ] Quit with unsaved-changes prompt; save-on-quit preference <!-- req:blender-0080 -->
- [ ] File browser editor: navigation, bookmarks, recent, system locations, thumbnails, sort, filter, search <!-- req:blender-0081 -->
- [ ] File browser: create/rename/delete folders and files, drag-drop import <!-- req:blender-0082 -->
- [ ] Image/movie/sound/font pickers reuse the file browser with type filters <!-- req:blender-0083 -->
- [ ] Drag-and-drop file onto viewport imports by type (blend append, image as plane/reference, mesh import) <!-- req:blender-0084 -->
- [ ] Clipboard: copy/paste objects between scenes and files (buffer paste) <!-- req:blender-0085 -->
- [ ] Copy/paste data-block references (material, modifier, constraint, node group) <!-- req:blender-0086 -->

### Import <!-- req:blender-0087 -->

- [ ] Import glTF 2.0 (`.gltf`/`.glb`): meshes, materials, textures, skinning, shape keys, animation, cameras, lights, collections <!-- req:blender-0088 -->
- [ ] Import FBX: meshes, armatures, animation, materials, shape keys, custom properties, axis/unit conversion <!-- req:blender-0089 -->
- [ ] Import OBJ: objects/groups, materials (`.mtl`), UVs, normals, vertex colours, axis options <!-- req:blender-0090 -->
- [ ] Import USD (`.usd`/`.usda`/`.usdc`/`.usdz`): prims, materials (UsdPreviewSurface), skinning, animation, cameras, lights, volumes, point clouds <!-- req:blender-0091 -->
- [ ] Import STL (binary + ASCII), unit/scale options <!-- req:blender-0092 -->
- [ ] Import Alembic (`.abc`): meshes, curves, point clouds, transforms, cache playback <!-- req:blender-0093 -->
- [ ] Import PLY: mesh, vertex colours, custom attributes <!-- req:blender-0094 -->
- [ ] Import Collada (`.dae`): meshes, armatures, animation, materials <!-- req:blender-0095 -->
- [ ] Import X3D, VRML, DXF, SVG-as-curves, Grease Pencil SVG <!-- req:blender-0096 -->
- [ ] Import BVH motion capture onto armature; import motion-capture marker data <!-- req:blender-0097 -->
- [ ] Import images as planes / reference / background / empty-image objects <!-- req:blender-0098 -->
- [ ] Import video as movie clip, plane, or sequencer strip by drop target <!-- req:blender-0099 -->
- [ ] Import OpenVDB (`.vdb`) volumes with grids and shader binding <!-- req:blender-0100 -->
- [ ] Import point clouds (PLY/USD/Alembic) with attributes <!-- req:blender-0101 -->
- [ ] Import options per format: scale, forward/up axis, split by object/material, merge vertices, smooth shading, import normals <!-- req:blender-0102 -->
- [ ] Import report: objects, materials, warnings, missing textures surfaced in UI <!-- req:blender-0103 -->

### Export <!-- req:blender-0104 -->

- [ ] Export glTF 2.0 (`.gltf`/`.glb`): selection/scene, modifiers applied or kept, materials, textures embedded/external, skinning, shape keys, animation (actions/NLA), cameras, lights, custom properties, Draco compression option <!-- req:blender-0105 -->
- [ ] Export FBX: axis/unit, smoothing, tangent space, armature + leaf bones, bake animation, shape keys, materials <!-- req:blender-0106 -->
- [ ] Export OBJ: selection, modifiers, UVs, normals, materials, vertex colours, axis options <!-- req:blender-0107 -->
- [ ] Export USD: prim hierarchy, materials, skinning, animation, cameras, lights, volumes, instanceable collections <!-- req:blender-0108 -->
- [ ] Export STL: selection, modifiers, scale, ASCII/binary <!-- req:blender-0109 -->
- [ ] Export Alembic: animated meshes/curves/point clouds, frame range, subdiv, UVs, attributes <!-- req:blender-0110 -->
- [ ] Export PLY, Collada, X3D, DXF, SVG (Grease Pencil / line art) <!-- req:blender-0111 -->
- [ ] Export `.blend` round-trip: open → save → reopen in Blender with scene intact (§24) <!-- req:blender-0112 -->
- [ ] Export selected / active collection / whole scene scope on every format <!-- req:blender-0113 -->
- [ ] Apply-modifiers, triangulate, and unit-scale options on every mesh export <!-- req:blender-0114 -->
- [ ] Export presets: save, load, delete per format; last-used options remembered <!-- req:blender-0115 -->
- [ ] Batch export: multiple objects/collections to separate files with naming pattern <!-- req:blender-0116 -->

## 2. Viewport, Navigation & Display <!-- req:blender-0117 -->

- [ ] Orbit (MMB drag), pan (Shift+MMB), dolly/zoom (wheel, Ctrl+MMB), roll <!-- req:blender-0118 -->
- [ ] Trackball vs turntable orbit style; orbit sensitivity; invert axes options <!-- req:blender-0119 -->
- [ ] View all (Home), view selected (Numpad .), view active camera (Numpad 0) <!-- req:blender-0120 -->
- [ ] Front/back/left/right/top/bottom orthographic views (Numpad 1/3/7 + Ctrl) <!-- req:blender-0121 -->
- [ ] Perspective/orthographic toggle (Numpad 5); local view (/) isolate selection <!-- req:blender-0122 -->
- [ ] Camera view: lock camera to view, camera passepartout, safe areas, composition guides <!-- req:blender-0123 -->
- [ ] Fly/walk navigation (Shift+`) with speed, gravity, collision options <!-- req:blender-0124 -->
- [ ] Zoom to mouse position; auto depth (pick depth under cursor); zoom border (Shift+B) <!-- req:blender-0125 -->
- [ ] Clip start/end, focal length, sensor fit viewport settings <!-- req:blender-0126 -->
- [ ] Navigation gizmo (axis ball): click axis, drag orbit, ortho/persp toggle <!-- req:blender-0127 -->
- [ ] Viewport shading modes: wireframe, solid, material preview, rendered (Z pie) <!-- req:blender-0128 -->
- [ ] Solid shading: studio lights, matcap, flat colour, random colour, texture, vertex colour, single colour <!-- req:blender-0129 -->
- [ ] Solid shading options: cavity (world/screen), shadow, depth of field preview, outline <!-- req:blender-0130 -->
- [ ] X-ray toggle (Alt+Z) with opacity; wireframe overlay opacity <!-- req:blender-0131 -->
- [ ] Overlays toggle (Shift+Alt+Z): grid, floor, axes, cursor, annotations, stats <!-- req:blender-0132 -->
- [ ] Grid: scale, subdivisions, adaptive fade, axis colours, unit display <!-- req:blender-0133 -->
- [ ] Overlays: object origins, relationship lines, motion paths, bones, wireframe, face orientation, normals, sharp edges, seams, creases, bevel weights, attribute text <!-- req:blender-0134 -->
- [ ] Statistics overlay: objects, vertices, edges, faces, triangles, memory <!-- req:blender-0135 -->
- [ ] 3D cursor: place (Shift+RMB / Shift+S), snap menu, cursor orientation/rotation <!-- req:blender-0136 -->
- [ ] Transform orientation gizmo display per mode; gizmo size/opacity settings <!-- req:blender-0137 -->
- [ ] Tool shelf (T): tools per mode with icons, active tool settings in titlebar row <!-- req:blender-0138 -->
- [ ] Sidebar (N): Item, Tool, View tabs; add-on tabs; numeric transform fields <!-- req:blender-0139 -->
- [ ] Header menus per editor/mode: View, Select, Add, Object/Mesh/…, with search <!-- req:blender-0140 -->
- [ ] Quad view (Ctrl+Alt+Q): four synced views, lock rotation options <!-- req:blender-0141 -->
- [ ] Multiple viewport editors with independent shading, view layer, local collections <!-- req:blender-0142 -->
- [ ] Local collections per viewport (visibility independent of scene) <!-- req:blender-0143 -->
- [ ] Viewport render image/animation (OpenGL/Eevee-equivalent preview render) <!-- req:blender-0144 -->
- [ ] Viewport annotations: draw notes in 3D, annotation layers, onion-skin style display <!-- req:blender-0145 -->
- [ ] Measure tool: ruler segments, angle, snap to geometry, annotate measurements <!-- req:blender-0146 -->
- [ ] Screenshot / render viewport region to image editor or file <!-- req:blender-0147 -->
- [ ] Fullscreen area toggle (Ctrl+Space); maximise area; focus mode <!-- req:blender-0148 -->
- [ ] Stereo 3D display modes (anaglyph, interlace, side-by-side) for camera view <!-- req:blender-0149 -->
- [ ] Viewport colour management matches render (§15): view transform, look, exposure <!-- req:blender-0150 -->
- [ ] Adaptive subdivision / simplify viewport display (§21) <!-- req:blender-0151 -->
- [ ] Depth picking accuracy: select through, occluded element dimming in edit mode <!-- req:blender-0152 -->
- [ ] Face-centre dots, vertex size, edge width display settings <!-- req:blender-0153 -->
- [ ] Theme colours for every viewport element (§19) <!-- req:blender-0154 -->

## 3. Object Mode <!-- req:blender-0155 -->

### Add & primitives <!-- req:blender-0156 -->

- [ ] Add mesh primitives: plane, cube, circle, UV sphere, ico sphere, cylinder, cone, torus, grid, monkey (Suzanne) <!-- req:blender-0157 -->
- [ ] Add curve, surface, metaball, text, armature, lattice, empty, image, light, camera, speaker, force field, collection instance, Grease Pencil (§5, §12, §14) — Remaining: armature/image/force field/collection instance/Grease Pencil remain. Implemented part: slice 7: curve presets (Bézier/circle/NURBS/poly) in Add menu; slice 11: Lattice in Add menu; slice 12: empty (8 display types)/light (4 types)/camera/speaker in Add menu <!-- req:blender-0158 -->
- [ ] Primitive creation options in redo panel: segments, radius, depth, fill type, location, rotation, enter-edit-mode toggle <!-- req:blender-0159 -->
- [ ] Add objects at 3D cursor with cursor orientation option <!-- req:blender-0160 -->
- [ ] Add-ons' extra objects surface in the Add menu (§18) <!-- req:blender-0161 -->

### Selection <!-- req:blender-0162 -->

- [ ] Click select, shift-click extend, box select (B), circle select (C), lasso select <!-- req:blender-0163 -->
- [ ] Select all (A), deselect all (Alt+A), invert selection (Ctrl+I) <!-- req:blender-0164 -->
- [ ] Select by type, by collection, by material, by linked data, by trait (similar) <!-- req:blender-0165 -->
- [ ] Select active camera, select hierarchy (parent/children), select grouped (Shift+G) <!-- req:blender-0166 -->
- [ ] Active object concept: last selected highlighted, drives properties/modifiers <!-- req:blender-0167 -->
- [ ] Outliner selection sync both ways; box-select in outliner <!-- req:blender-0168 -->
- [ ] Selection stored per scene/view layer; selection sets via collections and vertex groups <!-- req:blender-0169 -->
- [ ] Hide selected (H), hide unselected (Shift+H), reveal all (Alt+H) <!-- req:blender-0170 -->
- [ ] Disable selection per object/collection (selectability toggle) <!-- req:blender-0171 -->
- [ ] Local view isolate with frame-selected on enter/exit <!-- req:blender-0172 -->

### Transforms <!-- req:blender-0173 -->

- [ ] Move (G), rotate (R), scale (S) modal operators with axis constraint (X/Y/Z, Shift+axis plane) <!-- req:blender-0174 -->
- [ ] Numeric input during modal transform (typed values, expressions, units) <!-- req:blender-0175 -->
- [ ] Precision mode (Shift), snap increment (Ctrl), snap + precision combined <!-- req:blender-0176 -->
- [ ] Trackball rotate (R R), resize per axis, scale cage tool <!-- req:blender-0177 -->
- [ ] Transform gizmos: move, rotate, scale, combined; gizmo orientation follows transform orientation <!-- req:blender-0178 -->
- [ ] Transform orientations: global, local, normal, gimbal, view, cursor, custom (create from selection, rename, delete) <!-- req:blender-0179 -->
- [ ] Pivot point: bounding-box centre, 3D cursor, individual origins, median point, active element <!-- req:blender-0180 -->
- [ ] Proportional editing in object mode: falloff types, radius wheel, connected only <!-- req:blender-0181 -->
- [ ] Snap: increment, vertex, edge, face, volume, edge centre, edge perpendicular, face project, face nearest <!-- req:blender-0182 -->
- [ ] Snap base: closest, centre, median, active; snap target rotation alignment; snap to self, peel objects <!-- req:blender-0183 -->
- [ ] Snap during gizmo drag, modal transform, knife, retopology tools <!-- req:blender-0184 -->
- [ ] Apply transform: location, rotation, scale, all; apply to delta transforms <!-- req:blender-0185 -->
- [ ] Delta transforms (location/rotation/scale offsets above base transform) <!-- req:blender-0186 -->
- [ ] Clear transform: location (Alt+G), rotation (Alt+R), scale (Alt+S), origin <!-- req:blender-0187 -->
- [ ] Mirror object (Ctrl+M + axis), interactive mirror tool <!-- req:blender-0188 -->
- [ ] Duplicate (Shift+D), linked duplicate (Alt+D) sharing data-block <!-- req:blender-0189 -->
- [ ] Delete (X) with confirm options; delete hierarchy <!-- req:blender-0190 -->
- [ ] Join objects (Ctrl+J), separate by material/loose parts/selection (edit mode P) <!-- req:blender-0191 -->
- [ ] Convert object type: mesh ↔ curve ↔ text ↔ metaball ↔ Grease Pencil, evaluated conversion — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 7: curve→mesh evaluated conversion live <!-- req:blender-0192 -->
- [ ] Parent (Ctrl+P): object, armature deform, bone, bone relative, vertex, vertex triangle, curve deform, lattice deform, path constraint <!-- req:blender-0193 -->
- [ ] Clear parent (Alt+P): keep transform / clear transform / clear inverse <!-- req:blender-0194 -->
- [ ] Parent inverse matrix editing; make parent without inverse <!-- req:blender-0195 -->
- [ ] Track: damped track, track-to via constraint shortcuts (Ctrl+T) <!-- req:blender-0196 -->
- [ ] Copy transforms / copy attributes between objects (Ctrl+L link menu) <!-- req:blender-0197 -->
- [ ] Make single user: object, object + data, materials, animation <!-- req:blender-0198 -->
- [ ] Make local: linked data to local with selection scope <!-- req:blender-0199 -->
- [ ] Randomize transform operator with seed and per-axis ranges <!-- req:blender-0200 -->
- [ ] Align objects to each other / to view / to cursor; distribute along axis <!-- req:blender-0201 -->
- [ ] Visual transform to loc/rot/scale (bake evaluated transform into channels) <!-- req:blender-0202 -->
- [ ] Transform locks per channel (location/rotation/scale lock toggles) <!-- req:blender-0203 -->
- [ ] Rotation modes: XYZ/Euler orders, quaternion, axis-angle, with conversion preserving pose <!-- req:blender-0204 -->
- [ ] Object properties: name, type, transform, delta, relations, collections, instancing, visibility, viewport display, shading, ray visibility, line art, motion blur, custom properties <!-- req:blender-0205 -->
- [ ] Custom properties on every data-block: add, edit, type (float/int/bool/string/array), driver, copy to selected <!-- req:blender-0206 -->
- [ ] Object colour and viewport display type: textured, solid, wire, bounds (box/sphere/cone/cylinder/capsule) <!-- req:blender-0207 -->
- [ ] Show name, axis, wireframe, all edges, texture space, shadow, in-front toggles <!-- req:blender-0208 -->
- [ ] Ray visibility toggles: camera, diffuse, glossy, transmission, shadow, scatter <!-- req:blender-0209 -->
- [ ] Holdout and shadow-catcher flags (Cycles-equivalent, §15) <!-- req:blender-0210 -->
- [ ] Motion blur object settings: deforming, steps <!-- req:blender-0211 -->
- [ ] Pass index and cryptomatte object/material asset naming (§15) <!-- req:blender-0212 -->

### Origins & geometry placement <!-- req:blender-0213 -->

- [ ] Set origin: to geometry, to cursor, to centre of mass (surface/volume), origin to selection <!-- req:blender-0214 -->
- [ ] Move origin only (affect-only origins toggle) with snapping <!-- req:blender-0215 -->
- [ ] Affect-only parents / locations toggles during transform <!-- req:blender-0216 -->
- [ ] Geometry to origin, origin to geometry operators <!-- req:blender-0217 -->
- [ ] Texture space: auto, location/size editing, texture-space visualisation <!-- req:blender-0218 -->

### Collections & outliner <!-- req:blender-0219 -->

- [ ] Create collection (M move to collection, Shift+M link to collection) <!-- req:blender-0220 -->
- [ ] Nested collections; collection colour tags; rename, duplicate, delete (with/without objects) <!-- req:blender-0221 -->
- [ ] Collection visibility: viewport hide, render disable, exclude from view layer, holdout, indirect-only <!-- req:blender-0222 -->
- [ ] Collection instancing: add collection instance object, instance offset editing <!-- req:blender-0223 -->
- [ ] Outliner display modes: view layer, scenes, data API, orphan data, Blender file <!-- req:blender-0224 -->
- [ ] Outliner filters: object types, state (selected/active/hidden), search with exact/contains <!-- req:blender-0225 -->
- [ ] Outliner columns: restrict toggles (selectable, hide viewport, disable render), data-block icons <!-- req:blender-0226 -->
- [ ] Drag-drop reparenting and collection moves in outliner; sort alphabetically toggle <!-- req:blender-0227 -->
- [ ] Sync selection, auto-scroll to active, expand/collapse all <!-- req:blender-0228 -->
- [ ] Collection properties: line art usage, custom properties, override rules <!-- req:blender-0229 -->

### Instancing & duplication <!-- req:blender-0230 -->

- [ ] Instancing on vertices / faces of an object (instance display, scale by face) <!-- req:blender-0231 -->
- [ ] Collection instances with per-instance override of visibility <!-- req:blender-0232 -->
- [ ] Geometry-nodes instancing (§9) and particle instancing (§10) render identically <!-- req:blender-0233 -->
- [ ] Make instances real (convert to objects, keep hierarchy option) <!-- req:blender-0234 -->
- [ ] Duplicate linked shares mesh/material/animation data; edits propagate <!-- req:blender-0235 -->
- [ ] Alt+D instanced sculpt/model edits reflect across instances live <!-- req:blender-0236 -->
- [ ] Instance count and memory statistics in status bar <!-- req:blender-0237 -->

### Constraints (full list) <!-- req:blender-0238 -->

Slice 3 partial (2026-12-27, boxes stay unchecked until full behaviour <!-- req:blender-0239 -->
verifies): stack UI add/reorder/mute/influence, Copy Location/Rotation/
Scale/Transforms, Limit Location/Rotation/Scale, Damped Track.

- [ ] Constraint stack UI: add, reorder, copy to selected, mute, influence slider, expand/collapse <!-- req:blender-0240 -->
- [ ] Constraint spaces: world, local, local with parent, custom space object/bone <!-- req:blender-0241 -->
- [ ] Camera Solver constraint; Object Solver constraint; Follow Track constraint <!-- req:blender-0242 -->
- [ ] Copy Location; Copy Rotation; Copy Scale; Copy Transforms <!-- req:blender-0243 -->
- [ ] Limit Distance; Limit Location; Limit Rotation; Limit Scale (with soft limits, affect transform) <!-- req:blender-0244 -->
- [ ] Maintain Volume; Transformation (map range per channel); Transform Cache (Alembic/USD) <!-- req:blender-0245 -->
- [ ] Clamp To; Damped Track; Locked Track; Track To; Stretch To <!-- req:blender-0246 -->
- [ ] Inverse Kinematics (chain length, pole target/angle, iterations, stretch, rotation limits) <!-- req:blender-0247 -->
- [ ] Spline IK (chain scaling modes, XZ/Y scale, joint binding) <!-- req:blender-0248 -->
- [ ] Action constraint (action range mapped to target transform) <!-- req:blender-0249 -->
- [ ] Armature constraint (multi-bone weighted); Child Of (set/clear inverse) <!-- req:blender-0250 -->
- [ ] Floor (min/max, offset, sticky); Follow Path (offset, follow curve, forward/up axes) <!-- req:blender-0251 -->
- [ ] Pivot (pivot point object, rotation range); Shrinkwrap (surface modes, distance, cull) <!-- req:blender-0252 -->
- [ ] Constraint evaluation order with drivers and dependency graph (§13) <!-- req:blender-0253 -->
- [ ] Bake constraint result to keyframes (visual keying) <!-- req:blender-0254 -->

### Modifiers (full stack) <!-- req:blender-0255 -->

Slice 3 partial (2026-12-27, boxes stay unchecked until full behaviour <!-- req:blender-0256 -->
verifies): stack UI add/reorder/duplicate/mute/apply, Array, Mirror,
Subdivision (Catmull-Clark/Simple), Solidify, Simple Deform, Triangulate,
Smooth; evaluated viewport + glTF export.

- [ ] Modifier stack UI: add menu by category, reorder (drag/buttons), apply, apply as shape key, duplicate, copy to selected, move to first/last <!-- req:blender-0257 -->
- [ ] Per-modifier: show in viewport, show in render, show in edit mode, on-cage display, realtime toggle <!-- req:blender-0258 -->
- [ ] Modifier warnings surfaced (missing object, invalid vertex group) with fix hints <!-- req:blender-0259 -->
- [ ] Generate: Array (count, offset object/relative/constant, fit length/curve, merge, UV offset, caps) <!-- req:blender-0260 -->
- [ ] Generate: Bevel (width modes, segments, profile, angle/weight/vertex-group limits, miter, shading) <!-- req:blender-0261 -->
- [ ] Generate: Boolean (exact/fast solver, union/difference/intersect, operand object/collection, self-intersection, hole tolerant) <!-- req:blender-0262 -->
- [ ] Generate: Build (frame start/length, randomize, reverse) <!-- req:blender-0263 -->
- [ ] Generate: Decimate (collapse, un-subdivide, planar modes; ratio, angle, symmetry, vertex groups) <!-- req:blender-0264 -->
- [ ] Generate: Edge Split (angle, sharp edges) <!-- req:blender-0265 -->
- [ ] Generate: Geometry Nodes (node group picker, exposed inputs, bake panel §9) <!-- req:blender-0266 -->
- [ ] Generate: Mask (vertex group / armature mode, invert) <!-- req:blender-0267 -->
- [ ] Generate: Mirror (axes, bisect, flip, mirror object, clipping, merge, UV mirror/flip) <!-- req:blender-0268 -->
- [ ] Generate: Multiresolution (subdivide simple/catmull-clark/linear, sculpt levels, render level, reshape, apply base) <!-- req:blender-0269 -->
- [ ] Generate: Remesh (blocks/smooth/sharp/voxel modes, octree depth, voxel size, adaptivity) <!-- req:blender-0270 -->
- [ ] Generate: Screw (axis, angle, steps, render steps, screw offset, merge, smooth shading) <!-- req:blender-0271 -->
- [ ] Generate: Skin (branch smoothing, symmetry, mark root/loose, radii editing) <!-- req:blender-0272 -->
- [ ] Generate: Solidify (thickness, offset, rim, crease, material offset, vertex groups, complex mode) <!-- req:blender-0273 -->
- [ ] Generate: Subdivision Surface (catmull-clark/simple, levels viewport/render, optimal display, creases, quality, UV smooth) <!-- req:blender-0274 -->
- [ ] Generate: Triangulate (quad/ngon methods, minimum vertices) <!-- req:blender-0275 -->
- [ ] Generate: Volume to Mesh (density threshold, adaptivity, smooth shading) <!-- req:blender-0276 -->
- [ ] Generate: Weld (distance, vertex-group mode, connected/all) <!-- req:blender-0277 -->
- [ ] Generate: Wireframe (thickness, offset, crease, material offset, boundary, replace original) <!-- req:blender-0278 -->
- [ ] Deform: Armature (object, vertex groups / bone envelopes, preserve volume) <!-- req:blender-0279 -->
- [ ] Deform: Cast (sphere/cylinder/cuboid, factor, radius, size, vertex group) <!-- req:blender-0280 -->
- [ ] Deform: Corrective Smooth (factor, iterations, scale, only smooth, bind) <!-- req:blender-0281 -->
- [ ] Deform: Curve (curve object, deformation axis, vertex group) <!-- req:blender-0282 -->
- [ ] Deform: Displace (texture, direction, strength, midlevel, vertex group, UV/local coords) <!-- req:blender-0283 -->
- [ ] Deform: Hook (object/bone, falloff, vertex group, reset/recenter, bind) <!-- req:blender-0284 -->
- [ ] Deform: Laplacian Deform (anchors vertex group, iterations, bind) <!-- req:blender-0285 -->
- [ ] Deform: Lattice (lattice object, strength, vertex group) — Remaining: vertex group remains. Implemented part: slice 11: lattice object + strength live (both evaluated transforms, viewport/evaluated/apply/glTF <!-- req:blender-0286 -->
- [ ] Deform: Mesh Deform (cage object, precision, bind, dynamic) <!-- req:blender-0287 -->
- [ ] Deform: Shrinkwrap (nearest surface/project/target normal modes, offset, cull, auxiliary target) <!-- req:blender-0288 -->
- [ ] Deform: Simple Deform (twist/bend/taper/stretch, axis, limits, origin object) <!-- req:blender-0289 -->
- [ ] Deform: Smooth (factor, iterations, axis locks, vertex group) <!-- req:blender-0290 -->
- [ ] Deform: Smooth by Angle (angle, keep sharp edges; replaces auto-smooth) <!-- req:blender-0291 -->
- [ ] Deform: Surface Deform (target, falloff, bind, sparse bind) <!-- req:blender-0292 -->
- [ ] Deform: Warp (from/to objects, falloff curve, texture) <!-- req:blender-0293 -->
- [ ] Deform: Wave (speed, height, width, narrowness, start position, lifetime, damping, falloff) <!-- req:blender-0294 -->
- [ ] Modify: Data Transfer (vertex/edge/loop/polygon data, mapping modes, layers, mix) <!-- req:blender-0295 -->
- [ ] Modify: Mesh Cache (Alembic/MDD/PC2, factor, frame, deform mode, axis mapping) <!-- req:blender-0296 -->
- [ ] Modify: Normal Edit (radial/directional, target object, mix, vertex group) <!-- req:blender-0297 -->
- [ ] Modify: Weighted Normal (weighting mode, threshold, keep sharp, face influence) <!-- req:blender-0298 -->
- [ ] Modify: UV Project (projectors, aspect, scale, image override) <!-- req:blender-0299 -->
- [ ] Modify: UV Warp (from/to objects, axis, offset, centre) <!-- req:blender-0300 -->
- [ ] Modify: Vertex Weight Edit (falloff curve, add/remove thresholds, mask group/texture) <!-- req:blender-0301 -->
- [ ] Modify: Vertex Weight Mix (mix mode/set, vertex set A/B, mask) <!-- req:blender-0302 -->
- [ ] Modify: Vertex Weight Proximity (target object/geometry, distances, falloff) <!-- req:blender-0303 -->
- [ ] Physics: Cloth, Collision, Dynamic Paint, Explode, Fluid, Ocean, Particle Instance, Particle System, Soft Body (§11) <!-- req:blender-0304 -->
- [ ] Modifier evaluation: dependency ordering, animated properties, drivers on modifier inputs <!-- req:blender-0305 -->
- [ ] Apply modifier with shape keys present (warning + apply-as-shape-key path) <!-- req:blender-0306 -->
- [ ] Modifier presets per type (save/load common setups) <!-- req:blender-0307 -->

## 4. Mesh Modelling (Edit Mode) <!-- req:blender-0308 -->

Slice 2 partial (2026-12-27, boxes stay unchecked until full behaviour <!-- req:blender-0309 -->
verifies): edit-mode toggle (Tab), vertex/edge/face select (1/2/3,
shift-add, select all/none), extrude region + individual, inset,
subdivide, poke, triangulate, bridge faces, delete faces/vertices,
flip + recalculate normals, merge by distance, proportional vertex
transform with falloffs, smooth vertices, mirror operator, shade
smooth/flat, statistics (verts/edges/faces/area/volume/non-manifold).
Operators run server-side (`blender.meshOperator`, MCP-exposed) over
the editable mesh model; smoke-verified in `.dev/scripts/blender-smoke.ts`.

### Modes & selection <!-- req:blender-0310 -->

- [ ] Edit mode toggle (Tab) per object type; multi-object editing <!-- req:blender-0311 -->
- [ ] Vertex / edge / face select modes (1/2/3), shift-click combine modes <!-- req:blender-0312 -->
- [ ] Box, circle, lasso select in edit mode; select through (x-ray selection) <!-- req:blender-0313 -->
- [ ] Select all/none/invert; checker deselect; random select with seed <!-- req:blender-0314 -->
- [ ] Select loop (Alt+click), ring (Ctrl+Alt+click), loop inner region, boundary loop <!-- req:blender-0315 -->
- [ ] Select linked (L), linked flat faces, shortest path (Ctrl+click) with face stepping <!-- req:blender-0316 -->
- [ ] Select similar (Shift+G): normal, area, perimeter, material, seam, sharp, crease, bevel weight, vertex group, polygon sides, coplanar, flat/smooth <!-- req:blender-0317 -->
- [ ] Select by trait: non-manifold, interior faces, loose geometry, faces by sides, poles by count, ungrouped vertices <!-- req:blender-0318 -->
- [ ] Select more/less (Ctrl+Numpad +/−), next/previous active element <!-- req:blender-0319 -->
- [ ] Grow/shrink selection along topology; select sharp edges by angle <!-- req:blender-0320 -->
- [ ] Hide/reveal selection in edit mode (H / Shift+H / Alt+H) <!-- req:blender-0321 -->
- [ ] Vertex groups: assign, remove, select, deselect, weight field, lock, sort, mirror, copy, clean, limit total, normalize <!-- req:blender-0322 -->
- [ ] Face maps / face sets on mesh data; attributes list with domain/type editing <!-- req:blender-0323 -->
- [ ] Custom attributes: float, int, bool, vector, colour, string; rename, convert domain, duplicate, delete <!-- req:blender-0324 -->
- [ ] Colour attributes (vertex colours): layers, active render layer, paint mode (§6) <!-- req:blender-0325 -->
- [ ] UV map layers list in mesh data (§7); shape keys list (§13) <!-- req:blender-0326 -->

### Create & extrude family <!-- req:blender-0327 -->

- [ ] Extrude region (E), extrude manifold, extrude along normals (Alt+E menu) <!-- req:blender-0328 -->
- [ ] Extrude individual faces; extrude to cursor (Ctrl+RMB click-extrude) <!-- req:blender-0329 -->
- [ ] Inset faces (I): individual, outset, depth, thickness, boundary, offset even/relative <!-- req:blender-0330 -->
- [ ] Bevel (Ctrl+B): width, segments, profile shape, clamp overlap, loop slide, miter types, vertex bevel (Ctrl+Shift+B) — Remaining: modal drag + loop slide + miter types remain. Implemented part: slices 4–5: edge + vertex bevel width/segments/profile/clamp server operators + Ctrl+B/Ctrl+Shift+B <!-- req:blender-0331 -->
- [ ] Loop cut and slide (Ctrl+R): cuts count, smoothness, falloff, even, flipped — Remaining: falloff type + modal drag remain. Implemented part: slices 4–5: ring walk, cuts count, slide factor, smoothness, even, flipped + Ctrl+R <!-- req:blender-0332 -->
- [ ] Offset edge loop (Ctrl+Shift+R); edge loop from selection <!-- req:blender-0333 -->
- [ ] Knife tool (K): cut through, angle constrain, snap to midpoint/vertices, axis cut, measure display, occlude toggle — Remaining: live drag preview + per-segment angle display remain. Implemented part: slice 6: view-ribbon server operator + panel click path (K, Enter/Esc/Backspace, overlay, measure), occlusion depth test / cut-through, midpoint+vertex snap, axis cut, 15° angle constrain <!-- req:blender-0334 -->
- [ ] Knife project from view using another object silhouette <!-- req:blender-0335 -->
- [ ] Bisect tool: plane cut, fill, clear inner/outer, axis align — Remaining: modal plane placement + panel fill toggle remain. Implemented part: slice 5: arbitrary-plane server operator (fill caps from chained intersection loops, clear inner/outer) + panel axis/offset/clear controls <!-- req:blender-0336 -->
- [ ] Poly build tool: create/extend quad strip, delete, dissolve, tweak vertices <!-- req:blender-0337 -->
- [ ] Spin tool: angle, steps, centre, axis, duplicate mode <!-- req:blender-0338 -->
- [ ] Screw operator (edit mode) with axis and steps <!-- req:blender-0339 -->
- [ ] Bridge edge loops: cuts, twist, smoothness, profile factor/shape <!-- req:blender-0340 -->
- [ ] Grid fill; fill (F) ngon; beauty fill; fill holes; triangulate (Ctrl+T); tris to quads (Alt+J) <!-- req:blender-0341 -->
- [ ] Poke faces; fan fill; subdivide (cuts, smoothness, quad corner type, fractal, along normal) <!-- req:blender-0342 -->
- [ ] Un-subdivide iterations; decimate selection; wireframe operator on selection <!-- req:blender-0343 -->
- [ ] Solidify operator on selection; inset + extrude combined workflows via redo panel <!-- req:blender-0344 -->

### Transform & deform tools <!-- req:blender-0345 -->

- [ ] Move/rotate/scale in edit mode with orientations, pivot points, numeric input (§3) <!-- req:blender-0346 -->
- [ ] Proportional editing: smooth, sphere, root, inverse square, sharp, linear, constant falloffs; radius; connected only; projected from view <!-- req:blender-0347 -->
- [ ] Edge slide (G G): even, flipped, clamp; vertex slide; edge crease slide <!-- req:blender-0348 -->
- [ ] Shrink/fatten (Alt+S) along normals, offset even; push/pull; shear; to sphere; randomize vertices <!-- req:blender-0349 -->
- [ ] Smooth vertices (factor, repeat, axis locks); laplacian smooth operator <!-- req:blender-0350 -->
- [ ] Mirror editing (X/Y/Z symmetry toggles) with topology mirror and clipping <!-- req:blender-0351 -->
- [ ] Symmetrize operator: direction, threshold; snap to symmetry <!-- req:blender-0352 -->
- [ ] Rip (V), rip fill (Alt+V), rip edge; split (Y), split edges/verts/faces by selection <!-- req:blender-0353 -->
- [ ] Merge (M): at centre, at cursor, collapse, by distance (threshold, unselected) <!-- req:blender-0354 -->
- [ ] Separate (P): by selection, by material, by loose parts <!-- req:blender-0355 -->
- [ ] Delete (X): vertices, edges, faces, only edges/faces, dissolve variants <!-- req:blender-0356 -->
- [ ] Dissolve vertices/edges/faces with angle limit; limited dissolve; degenerate dissolve <!-- req:blender-0357 -->
- [ ] Collapse edges/faces; edge rotate (Ctrl+E menu); edge flip for triangulation <!-- req:blender-0358 -->
- [ ] Make edge/face (F) from vertices/edges; make face from edge ring <!-- req:blender-0359 -->
- [ ] Sort elements by view axis / cursor distance / material / selected first <!-- req:blender-0360 -->
- [ ] Transform tools shelf: annotate, measure, add cube/cone/cylinder/UV sphere/ico sphere interactively <!-- req:blender-0361 -->
- [ ] Bend tool (Shift+W), shear tool, sphere tool, randomize tool in toolbar <!-- req:blender-0362 -->
- [ ] Cursor-relative transform tools: transform to cursor, align to cursor rotation <!-- req:blender-0363 -->

### Normals, shading & mesh data <!-- req:blender-0364 -->

- [ ] Recalculate normals outside/inside (Shift+N); flip normals (Alt+N menu) <!-- req:blender-0365 -->
- [ ] Set normals from faces; average normals (face area / corner angle); point normals to target <!-- req:blender-0366 -->
- [ ] Split normals: mark sharp (auto-smooth replacement), clear sharp, custom split normals add/clear <!-- req:blender-0367 -->
- [ ] Shade smooth / shade flat per object and per face selection <!-- req:blender-0368 -->
- [ ] Mark seam, clear seam; mark sharp; mark crease + crease value (Shift+E); bevel weight per edge/vertex <!-- req:blender-0369 -->
- [ ] Freestyle edge/face marks; edge data copy between elements <!-- req:blender-0370 -->
- [ ] Mesh analysis overlays: distortion, thickness, intersect, degenerate, sharp, overhang with ranges <!-- req:blender-0371 -->
- [ ] Statistics: selected/total verts, edges, faces, tris, ngons, area, volume <!-- req:blender-0372 -->
- [ ] Clean up: merge by distance, delete loose, degenerate dissolve, split non-planar, split concave <!-- req:blender-0373 -->
- [ ] Validate mesh data operator with error report (for imported/corrupt meshes) <!-- req:blender-0374 -->
- [ ] Apply base shape / shape-key editing in edit mode (§13) <!-- req:blender-0375 -->
- [ ] Edit-mode undo steps per operator; redo panel adjusts last operator <!-- req:blender-0376 -->
- [ ] Proportional + snap + mirror compose during every modal tool <!-- req:blender-0377 -->

## 5. Curves, Surfaces, Metaballs, Text & Volumes <!-- req:blender-0378 -->

### Curves <!-- req:blender-0379 -->

- [ ] Bézier curve add: control points, handle types (free, aligned, vector, auto), handle length/angle editing — Remaining: viewport handle dragging remains. Implemented part: slice 7: presets + handle types + point move/radius/tilt in sidebar <!-- req:blender-0380 -->
- [ ] NURBS curve: order, endpoints, resolution, weights, cyclic, knot modes — Remaining: knot modes remain. Implemented part: slice 7: order/endpoint/weights/cyclic/resolution evaluated server-side <!-- req:blender-0381 -->
- [ ] Poly spline curves; spline types convertible per spline — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 7: poly splines + per-spline type conversion live <!-- req:blender-0382 -->
- [ ] Curve edit tools: extrude, subdivide, switch direction, make cyclic, separate, duplicate, delete segment — Remaining: separate/duplicate/delete segment remain. Implemented part: slice 7: extrude point/subdivide/switch direction/toggle cyclic/delete point live <!-- req:blender-0383 -->
- [ ] Tilt (Ctrl+T), radius (Alt+S), mean radius/tilt clear; twist methods (minimum, tangent, Z-up) — Remaining: modal Ctrl+T/Alt+S + tangent method remain. Implemented part: slice 7: per-point radius/tilt fields + minimum/Z-up twist <!-- req:blender-0384 -->
- [ ] Bevel depth/profile object, taper object, fill caps, bevel resolution — Remaining: profile/taper objects remain. Implemented part: slice 7: bevel depth/resolution + fill caps live <!-- req:blender-0385 -->
- [ ] Extrude depth, offset, fill mode (full/back/front/none), resolution U/V — Remaining: offset/fill modes/resolution V remain. Implemented part: slice 7: extrude depth on cyclic splines + resolution U live <!-- req:blender-0386 -->
- [ ] Curve deform follow path with radius/offset animation (§13) <!-- req:blender-0387 -->
- [ ] Convert curve to mesh with evaluated resolution; mesh to curve — Remaining: mesh→curve remains. Implemented part: slice 7: curve→mesh at evaluated resolution live <!-- req:blender-0388 -->
- [ ] Draw curve tool (freehand Bézier/NURBS/poly with error threshold, refit) <!-- req:blender-0389 -->
- [ ] Curve pen tool: click-place points, drag handles, close spline <!-- req:blender-0390 -->
- [ ] Hair curves object: sculpt-brush grooming (§10), curve attributes (radius, UV) <!-- req:blender-0391 -->
- [ ] Curve attributes in geometry nodes and spreadsheet (§9) <!-- req:blender-0392 -->

### Surfaces, metaballs, text, lattice, empties <!-- req:blender-0393 -->

- [ ] NURBS surface: U/V order, resolution, cyclic, endpoint, weights, convert to mesh — Remaining: viewport point dragging + bevel/extrude depth remain. Implemented part: slice 10: tensor-product rational B-spline net with U/V order/resolution/cyclic/endpoint/weights, patch/cylinder/sphere/torus presets, extrude/subdivide/switch/transpose/delete operators, convert-to-mesh + glTF, control-cage overlay live <!-- req:blender-0394 -->
- [ ] Metaball elements: ball, capsule, plane, ellipsoid, cube; stiffness, resolution, threshold, negative influence — Remaining: element edit-mode viewport dragging remains. Implemented part: slice 8: all five element types + stiffness/threshold/viewport+render resolution/negative live (implicit field, marching-tetrahedra polygonisation server-side, analytic-volume verified <!-- req:blender-0395 -->
- [ ] Metaball family sharing, convert to mesh, wire/bounds display — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 8: name-prefix family sharing with basis-owned threshold/resolution/display, convert-to-mesh on the basis, wire + bounds display and non-basis element helpers live; non-basis object rotation does not reorient element cores <!-- req:blender-0396 -->
- [ ] Text object: body editing in viewport, font picker (server font list), size, shear, character spacing/word/line — Remaining: viewport edit mode remains. Implemented part: slice 9: body editing in sidebar , server font picker, size/shear/spacing factors live <!-- req:blender-0397 -->
- [ ] Text: bold/italic/underline materials per character range, alignment, text boxes (multiple, overflow) — Remaining: per-range materials, multiple boxes + overflow remain. Implemented part: slice 9: whole-object bold/italic font styles, align X (incl. justify)/Y, single text-box wrap live <!-- req:blender-0398 -->
- [ ] Text: extrude, bevel, offset, resolution, fill mode, character info panel — Remaining: character info panel remains. Implemented part: slice 9: extrude/bevel depth+resolution/offset/resolution/fill mode live (hole-aware triangulation, analytic volume verified <!-- req:blender-0399 -->
- [ ] Text on curve (follow curve), text to mesh/curve conversion, special character insert — Remaining: parent/constraint transform remains. Implemented part: slice 9: follow-curve bend, convert to mesh + to curve, special-character insert live; follow-curve uses curve position offset only <!-- req:blender-0400 -->
- [ ] Lattice object: U/V/W resolution, interpolation types, edit points, outside flag — Remaining: edit-mode viewport point dragging remains. Implemented part: slice 11: U/V/W resolution grid (shape-preserving resample), per-axis linear/cardinal/B-spline interpolation, outside flag with extrapolation, point editing in sidebar + mirror/reset operators, cage viewport live <!-- req:blender-0401 -->
- [ ] Empty display types: plain axes, arrows, single arrow, circle, cube, sphere, cone, image — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 12: all eight display types with display size, helper geometry + image billboard live; image asset assignment is via MCP/import (no file picker yet <!-- req:blender-0402 -->
- [ ] Empty image: transparency, offset, depth (front/back), show in ortho/persp/side views — Remaining: viewport is perspective-only so ortho/side gating is not yet exercised. Implemented part: slice 12: opacity/offset/depth (front renders on top, back behind) + ortho/persp/side flags stored and editable <!-- req:blender-0403 -->
- [ ] Speaker object: sound data, volume, pitch, distance attenuation, cone — Remaining: sound playback/animation remains. Implemented part: slice 12: volume/pitch/mute, inverse/linear/exponential distance models, cone inner/outer + outer volume, gain readout + cone helper live <!-- req:blender-0404 -->
- [ ] Light objects (§8): point, sun, spot, area with size/shape/power/colour/shadow settings — Remaining: shadow mapping + node-based light shading remain. Implemented part: slice 12: all four types with power/colour/radius/area shape+size/spot size+blend/shadow flag+radius/cutoff/specular, illuminance readout, real viewport lights, KHR_lights_punctual export (area in extras <!-- req:blender-0405 -->
- [ ] Camera object: focal length, sensor, shift, clip, depth of field, passepartout, background images — Remaining: camera view rendering/passepartout overlay remains. Implemented part: slice 12: perspective/orthographic, focal/sensor+fit/shift/clip/ortho scale, DOF focus/f-stop/blades, passepartout alpha, safe-area flag, background image list, frustum helper + FOV readout + glTF lens export live <!-- req:blender-0406 -->
- [ ] Volume object: OpenVDB grids, density, step rate, clipping, shader binding (§8, §15) — Remaining: OpenVDB file import/export + true volumetric rendering remain. Implemented part: slice 13: dense named float/vector/colour grids (density/temperature presets, grid operators, resampling), density clipping, step rate, threshold volume-to-mesh, slice display, Principled Volume shader binding live <!-- req:blender-0407 -->
- [ ] Point cloud object: attributes, radius, material, geometry-nodes source — Remaining: material shading + geometry-nodes source/sink remain. Implemented part: slice 13: radius/colour points + typed attribute columns, distribution presets + seeded scatter, attribute operators, convert-to-mesh, glTF POINTS export live <!-- req:blender-0408 -->

## 6. Sculpting & Painting <!-- req:blender-0409 -->

### Sculpt mode <!-- req:blender-0410 -->

- [ ] Sculpt mode entry with multires/dyntopo/remesh status in header — Remaining: header status remains. Implemented part: slice 15: Sculpt mode in the panel mode menu + SculptProperties sidebar (brush/mask/face-set/filter/remesh + multires level/preview/render/type/vertex-count readout <!-- req:blender-0411 -->
- [ ] Brushes: Draw, Draw Sharp, Clay, Clay Strips, Layer, Inflate/Deflate, Blob, Crease, Smooth, Flatten/Contrast, Fill/Deepen, Scrape, Multiplane Scrape, Pinch/Magnify, Grab, Elastic Deform, Snake Hook, Thumb, Pose, Nudge, Rotate, Slide Relax, Boundary, Cloth, Mask, Face Set Edit, Draw Face Sets, Simplify, Topology, Plane, Trim (box/lasso/line), Project Line — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 14: Draw/Draw Sharp/Clay/Clay Strips/Layer/Inflate/Blob/Crease/Smooth/Flatten/Fill/Scrape/Pinch/Grab/Snake Hook/Thumb/Nudge/Rotate/Slide Relax/Mask/Face Set + sculpt paint live server-side; slice 16: Elastic Deform/Pose (rotate/scale/squash, segments)/Boundary/Cloth/Multiplane Scrape brushes + Trim box/plane + Project Line operators live; simplify (short-edge collapse in radius), topology (per-dab dyntopo split) and plane (hard plane pull) brushes live slice 18 — 30 brushes total <!-- req:blender-0412 -->
- [ ] Brush settings: radius (F), strength (Shift+F), autosmooth, plane offset, normal radius, hardness, spacing, jitter, stroke method (space, airbrush, anchored, line, curve) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 14: radius/strength/autosmooth/plane offset/spacing (space stroke resample) + pressure live; slice 18: airbrush (timed dabs) / anchored (drag-scaled single dab) / line / curve (Catmull-Rom) stroke methods, seeded jitter, hardness, pressure strength/radius toggles live; F/Shift+F modal sizing (mouse adjust, click confirm, Esc restore) + normal radius (averaged dab normal) live slice 19 <!-- req:blender-0413 -->
- [ ] Falloff curve editor + presets; texture-masked brushes (image/procedural, stencil, tiled, 3D) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 14: smooth/sharp/root/linear/constant presets + custom curve values in the brush contract; falloff curve editor UI (draggable points + presets) + texture-masked brushes live slice 19: procedural checker/stripes/rings/noise + uploaded image, tiled/stencil/3D mapping, rotation/offset/strength/invert, server-side for sculpt + paint <!-- req:blender-0414 -->
- [ ] Stroke smoothing (lazy mouse), stabilizer, pressure sensitivity (radius/strength curves) — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 18: lazy-mouse lag radius + pressure strength/radius toggles live server-side; stabilizer (exponential lag, exact endpoint) + pressure response curve editor live slice 19 <!-- req:blender-0415 -->
- [ ] Symmetry: mirror X/Y/Z, radial symmetry count, tile symmetry offsets, symmetry lock per axis — Remaining: the full behaviour beyond the implemented subset. Implemented part: slices 14+16: mirror X/Y/Z + radial copies around an axis + tile ±spacing per axis live, composing; symmetry lock per axis live slice 18 (vertices clamp at the locked plane <!-- req:blender-0416 -->
- [ ] Masking: paint mask, box/lasso mask, mask by cavity/normal/face sets/vertex colour, invert, clear, blur, sharpen, expand/contract, slice by mask — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 14: paint/erase mask brush (protects displacement, darkens viewport), invert/clear/blur/sharpen/expand/contract operators live; slice 16: mask by cavity/normal/face sets/vertex colour + slice by mask live; box + lasso mask live slice 18 (Alt-drag lasso in viewport with mask brush, region operators over MCP <!-- req:blender-0417 -->
- [ ] Face sets: draw, assign from visible/materials/normals/UV seams/sharp edges, expand, hide, auto-hide, randomize colours, face-set boundary smoothing — Remaining: assign from materials/UV seams + randomize colours remain. Implemented part: slice 14: draw face-set brush, assign by normals, seeded random sets, expand/shrink, tinted viewport live; hide other face sets (auto-hide), assign by sharp edges (dihedral flood fill) and face-set boundary smoothing live slice 18 <!-- req:blender-0418 -->
- [ ] Hide by box/lasso/face set; invert hidden; show all — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 16: hide by face set/box, invert hidden, show all live (hiddenFaces, viewport skips); lasso hide live slice 18 (Alt-drag lasso in viewport <!-- req:blender-0419 -->
- [ ] Dyntopo: constant/detail-size/brush-detail modes, detail flood fill, simplify brush, preserve UVs/sharp edges settings — Remaining: constant/detail-size/brush-detail modes + preserve UVs/sharp settings remain. Implemented part: slice 14: detail flood (split long edges in range, triangulating, mask/colour interpolated, face sets carried) via sculptRemesh dyntopo; per-dab dyntopo split (topology brush) + short-edge collapse (simplify brush) live slice 18 <!-- req:blender-0420 -->
- [ ] Multiresolution sculpting: levels, sculpt at level, propagate to higher/lower, reshape, rebuild subdivisions — Remaining: preview level is stored (viewport renders the sculpt level), render level stored for the render pipeline, reshape-from-other-object remains. Implemented part: slice 15: Catmull-Clark + simple subdivision levels (≤6, 200k vertex cap) stored on the mesh with per-level mask/paint/face-sets interpolated/carried, sculpt/preview/render level selection, sculpt edits propagate to higher levels preserving displacement, reshape + apply-base propagate to lower/base, delete higher/lower, unsubdivide + rebuild subdivisions from the bare top level, `blender.sculptMultires` auto-MCP + panel section <!-- req:blender-0421 -->
- [ ] Voxel remesh (Ctrl+R): voxel size (R picker), adaptivity, fix poles, preserve volume/paint/masks/face sets — Remaining: adaptivity/fix-poles/attribute preservation remain. Implemented part: slice 14: voxel size occupancy remesh to manifold welded quads (analytic cube volume verified <!-- req:blender-0422 -->
- [ ] Quadriflow remesh: target faces, symmetry, preserve sharp/paint/mesh boundary, seed <!-- req:blender-0423 -->
- [ ] Sculpt filters: smooth, inflate, scale, random, relax, surface smooth, sharpen, enhance details, erase displacement, cloth filter modes — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 14: smooth/inflate/scale/seeded random/relax/surface smooth/sharpen/enhance details/erase displacement live (mask-protected); slice 16: cloth filter (mass/damping/gravity, mask pins) live <!-- req:blender-0424 -->
- [ ] Cloth brush/filter simulation settings: mass, damping, gravity, collision with sculpt object — Remaining: self-collision remains. Implemented part: slice 16: mass/damping/gravity on cloth brush + filter live <!-- req:blender-0425 -->
- [ ] Pose brush: IK segments, origin, scale/rotate/squash modes, connected topology falloff — Remaining: connected-topology falloff remains. Implemented part: slice 16: segment-quantised falloff, dab origin, rotate/scale/squash live <!-- req:blender-0426 -->
- [ ] Trim tools boolean-cut the mesh; project line cuts silhouette — Remaining: boolean capping remains. Implemented part: slice 16: trim box/plane + project-line topology cuts with compaction live <!-- req:blender-0427 -->
- [ ] Sculpt paint (colour attribute painting): brushes, blend modes, smear, blur, fill, gradient — Remaining: sculpt-mode brush list entry for the new tools remains. Implemented part: slice 14: paint brush over per-vertex colour attribute, rendered as vertex colours; slice 17: blend modes (mix/add/subtract/multiply/screen/darken/lighten/difference) + smear/blur/fill/gradient tools live in the shared paint engine (vertex paint mode <!-- req:blender-0428 -->
- [ ] Vertex paint mode: brushes, palette, weight/colour sampling, dirty vertex colours, vertex-colour from material — Remaining: face-corner colour domain + paint mask selection remain. Implemented part: slice 17: Vertex Paint mode in the panel mode menu, draw/blur/smear/fill/gradient tools with blend modes + falloff/symmetry over the sculpt colour attribute, colour palette swatches (default + per-mesh palettes), eyedropper sampling via `blender.paintSample`, dirty vertex colours (cavity shading + blur), vertex-colour from material, smooth/invert/clear operators, PaintProperties sidebar <!-- req:blender-0429 -->
- [ ] Weight paint mode: brushes, gradient, blur, smear, sample weight, normalize, lock groups (§12) — Remaining: armature pose-mode interaction (§12) remains. Implemented part: slice 17: Weight Paint mode with weight-ramp viewport (blue→red), vertex groups on the mesh (add/remove/rename/duplicate/lock/active, .001 unique naming), draw/blur/smear/fill/gradient weight tools, auto-normalize + normalize all/group, invert/clean/limit-total/smooth/mirror (.L↔.R)/assign/remove operators, locked groups refuse paint <!-- req:blender-0430 -->
- [ ] Texture paint mode (§8): 2D/3D painting, stencil, clone, fill, smear, blur, mask layers <!-- req:blender-0431 -->
- [ ] Paint palettes: colour palette data-blocks, gradient palette, brush asset shelf — Remaining: palette data-block sharing across objects remains. Implemented part: slice 17: per-mesh colour palettes (stored in paint data, swatches in PaintProperties, default palette fallback) + gradient palette interpolation engine; brush asset shelf live slice 19 <!-- req:blender-0432 -->
- [ ] Brush assets: save/load brush presets, asset browser integration, per-mode brush sets — Remaining: asset-browser integration remains. Implemented part: slice 19: built-in starters + per-mode (sculpt/vertex/weight) user assets persisted in the scene document, shelf in sculpt/paint properties (apply/save/delete, built-in save copies), `blender.brushAsset*` auto-MCP <!-- req:blender-0433 -->
- [ ] Undo per stroke; stroke replay determinism for verification — Remaining: per-stroke undo stack remains. Implemented part: slice 14: strokes are deterministic (seeded random filter, spacing resample) and replayable via MCP <!-- req:blender-0434 -->
- [ ] Sculpt performance: partial redraw, threaded brush evaluation server-side, stroke coalescing <!-- req:blender-0435 -->

### Retopology <!-- req:blender-0436 -->

- [ ] Retopology workflow: snap to surface (face project, nearest), shrinkwrap modifier target <!-- req:blender-0437 -->
- [ ] Poly build / draw quad strip over sculpt with auto-merge and symmetry <!-- req:blender-0438 -->
- [ ] Retopo overlays: in-front display, wireframe on sculpt, face orientation check <!-- req:blender-0439 -->
- [ ] Loop tools: bridge, circle, curve, flatten, relax, space, stretch, GStretch-style surface draw <!-- req:blender-0440 -->
- [ ] Relax/space/equalize operators for edge flow; slide with even spacing <!-- req:blender-0441 -->
- [ ] BSurface-style grease-pencil stroke to surface conversion <!-- req:blender-0442 -->
- [ ] Check topology: poles count, ngon/tris highlight, non-manifold report, symmetry deviation <!-- req:blender-0443 -->
- [ ] Transfer detail: multires reshape from retopo mesh, shrinkwrap + subdiv stack preset <!-- req:blender-0444 -->
- [ ] Bake high-to-low poly maps (§8) from retopo pair <!-- req:blender-0445 -->

## 7. UV Unwrapping & Editing <!-- req:blender-0446 -->

- [ ] UV editor space: image display, UV overlay, sync selection toggle — Remaining: image display + sync selection remain. Implemented part: slice 20: UV section in the 3D Model sidebar with island canvas (per-island colours, click selects island, pinned corners marked), map list, unwrap/seam/edit operators, statistics readout <!-- req:blender-0447 -->
- [ ] Unwrap (angle/conformal methods), smart UV project, lightmap pack, follow active quads, cube/cylinder/sphere projection, project from view (bounds/camera) — Remaining: conformal/ABF solver + camera-view projection remain. Implemented part: slice 20: seam-island rigid unfolding (angle-preserving per face), smart UV project (normal-angle clusters), lightmap pack, follow active quads grid walk, cube/cylinder/sphere projection, project from view (axis bounds) live server-side <!-- req:blender-0448 -->
- [ ] Mark/clear seams; seam from sharp edges / islands / UV borders — Remaining: edit-mode edge marking UI remains. Implemented part: slice 20: mark/clear/clear-all by edge list over MCP, seams from sharp edges (angle limit) and from UV islands live <!-- req:blender-0449 -->
- [ ] UV select modes: vertex, edge, face, island; sticky selection modes; pin/unpin — Remaining: vertex/edge/face select modes remain. Implemented part: slice 20: island selection on the canvas + pin/unpin (all or per island, respected by minimize stretch <!-- req:blender-0450 -->
- [ ] Transform UVs: move/rotate/scale, proportional editing, snap to pixels/vertices/grid — Remaining: proportional editing + snap to vertices remain. Implemented part: slice 20: transform operator (move/rotate/scale per island or map) + snap to pixels/grid live <!-- req:blender-0451 -->
- [ ] Pack islands: margin, rotate, scale, shape method (bounding box/concave), UDIM aware — Remaining: concave shape packing remains. Implemented part: slice 20: shelf pack with margin, optional 90° rotation, scale-to-fit and UDIM tile offset live <!-- req:blender-0452 -->
- [ ] Average island scale; minimize stretch (iterations, blend); straighten UVs — Remaining: straighten remains. Implemented part: slice 20: average island scale (texel-density equalisation) + minimize stretch (iterations/blend, pinned-aware) live <!-- req:blender-0453 -->
- [ ] Align UVs (X/Y, auto), weld, stitch (limit, midpoint), merge by distance — Remaining: stitch limit/midpoint modes remain. Implemented part: slice 20: align X/Y/auto, weld by distance and stitch (same-vertex averaging) live <!-- req:blender-0454 -->
- [ ] Copy/paste UVs; mirror UVs; rotate/flip islands; sort elements — Remaining: per-element copy/paste remains. Implemented part: slice 20: copy UV map to active, mirror X/Y, flip X/Y, rotate 90° and sort islands live <!-- req:blender-0455 -->
- [ ] UV sculpt brushes: grab, pinch, relax with island constraints <!-- req:blender-0456 -->
- [ ] UDIM tiles: add tile, tile grid display, image tile naming, pack per tile — Remaining: tile management/display/naming remain. Implemented part: slice 20: pack into a UDIM tile offset (1001-based) live <!-- req:blender-0457 -->
- [ ] UV test grid / colour grid image generation; export UV layout (SVG/PNG/EPS) — Remaining: PNG/EPS remain. Implemented part: slice 20: test grid + colour grid SVG generation and UV layout SVG export live (`blender.uvLayout`, sidebar download <!-- req:blender-0458 -->
- [ ] Multiple UV maps per mesh; active render UV; UV map rename/delete — Remaining: the full behaviour beyond the implemented subset. Implemented part: slice 20: multiple named UV maps with add/duplicate/rename/remove/copy-to-active, active + render map (glTF TEXCOORD_0 from render map) live <!-- req:blender-0459 -->
- [ ] Texture-space and generated coordinates fallback when UVs are absent — Remaining: texture-space transform remains. Implemented part: slice 20: generated coordinates (bounding-box normalised) via `blender.uvStatistics` <!-- req:blender-0460 -->
- [ ] Distortion overlay (angle/area stretch colours) in UV editor and viewport — Remaining: colour overlay remains. Implemented part: slice 20: distortion statistics (mean/max area ratio, mean angle error, texel density range) computed server-side + readout <!-- req:blender-0461 -->
- [ ] UV seams preserved through modifiers (mirror UV flip, array UV offset, subdiv UV smooth) <!-- req:blender-0462 -->

## 8. Shading, Materials, Textures & Baking <!-- req:blender-0463 -->

### Materials & shader editor <!-- req:blender-0464 -->

- [ ] Material slots per object/data: add, remove, assign to faces, select by material, copy/link material (slice 21: slots + link flag, add/remove/move with face remap, assign all/selected faces, select by material, copy/link slots from object, make-single-user, fake user, purge unused — compound box stays open) <!-- req:blender-0465 -->
- [ ] Material properties: blend/shadow mode (Eevee-equivalent), backface culling, transparent shadow, pass index, line-art alpha (slice 21: all stored + editable, blend/backface drive viewport + glTF) <!-- req:blender-0466 -->
- [ ] Shader editor space: node add menu with search, drag links, reroute, frame, group in/out, mute, preview thumbnail (slice 22: searchable add menu, link pickers per socket, reroute/frame nodes, mute/duplicate/delete, evaluated UV preview thumbnail + readout in Material properties; slice 25: group in/out nodes + instances in the same editor; canvas drag-links remain) <!-- req:blender-0467 -->
- [ ] Node editor shared machinery: box/lasso select, duplicate linked, join, swap links, cut links, align/distribute, auto-offset on insert (slice 22: duplicate, unlink, auto-layout by depth, cycle/type-validated links; canvas selection machinery remains) <!-- req:blender-0468 -->
- [ ] Principled BSDF full inputs (slice 21: full input set as data, sidebar-editable, viewport physical material + glTF KHR mapping; node-driven sockets live since slice 22): base colour, metallic, roughness, IOR, alpha, normal, weight, diffuse roughness, subsurface (weight/radius/scale/anisotropy/IOR), specular IOR level/tint, anisotropic (rotation), transmission weight, coat (weight/roughness/IOR/tint/normal), sheen (weight/roughness/tint), emission colour/strength, thin film (thickness/IOR) <!-- req:blender-0469 -->
- [ ] Shader nodes: Diffuse, Glossy, Glass, Refraction, Transparent, Translucent, Emission, Holdout, Mix Shader, Add Shader, Toon, Velvet, Sheen, Hair (principled hair), Volume Absorption, Volume Scatter, Principled Volume (slice 22: all in catalogue + evaluated to closure parameters; mix/add blend closures) <!-- req:blender-0470 -->
- [ ] Input nodes: Attribute, Camera Data, Fresnel, Geometry, Hair Info, Layer Weight, Light Path, Object Info, Particle Info, Tangent, Texture Coordinate, UV Map, Vertex Colour, Wireframe, Ambient Occlusion, Bevel, Curve Info, Point Info (slice 22: all except Hair/Particle/Curve/Point Info evaluated from the shading sample; slice 26: Light Path answers for the actual ray type/depths) <!-- req:blender-0471 -->
- [ ] Texture nodes: Image, Environment, Sky (Nishita), Noise, Voronoi, Wave, Magic, Brick, Checker, Gradient, White Noise, Gabor, Point Density, IES, Musgrave-equivalent noise modes — Remaining: Point Density remains. Implemented part: slice 22: procedural set evaluated deterministically server-side; Image/Environment sample real image data-blocks since slice 23; IES texture node live since slice 26 <!-- req:blender-0472 -->
- [ ] Colour nodes: Mix Colour, RGB Curves, Hue/Saturation, Bright/Contrast, Gamma, Invert, Light Falloff, Colour Ramp, Combine/Separate Colour (slice 22: all evaluated since slice 26 Light Falloff; ramp stops editable) <!-- req:blender-0473 -->
- [ ] Converter nodes: Math (full operation set), Vector Math, Map Range, Clamp, Colour Ramp, RGB to BW, Shader to RGB, Wavelength, Blackbody, Float Curve, Combine/Separate XYZ (slice 22: full Math operation set + Vector Math/Map Range/Clamp/RGB-to-BW/Wavelength/Blackbody/Float Curve/Combine-Separate XYZ evaluated; Shader to RGB remains) <!-- req:blender-0474 -->
- [ ] Vector nodes: Bump, Normal Map, Displacement, Vector Displacement, Mapping, Vector Rotate, Vector Transform, Vector Curves, Normal (slice 22: all except Vector Curves evaluated; displacement feeds Material Output readout) <!-- req:blender-0475 -->
- [ ] Script node (OSL-equivalent) status per §18 scripting contract (slice 22: node present as honest status, colour pass-through) <!-- req:blender-0476 -->
- [ ] Group nodes: create/edit node groups, group inputs/outputs with types, sockets, panels, default values, tooltips (slice 25: group data-blocks with typed interface sockets/defaults/tooltips/panels/min-max, create-from-selection + create-empty, nested instances flattened recursively for evaluation/viewport/glTF/baking with cycle/missing guards, muted bypass, ungroup/make-single-user/duplicate/delete-guard/purge/fake-user, interface add/remove/rename/move/update rewriting instances, group tree editing via treeOperator + panel node list; canvas drag-link group editing remains) <!-- req:blender-0477 -->
- [ ] Node group assets in asset browser; append/link node groups (slice 25: dockflow-node-group JSON export with nested dependencies, import append (local) or link (source recorded, edits refused until make-local); asset-browser thumbnails + external re-link/reload remain) <!-- req:blender-0478 -->
- [ ] World shader: background, sky texture, volume, light paths, multiple worlds per scene (slice 26: world data-blocks + active world, Background/World Output nodes, sky/environment/procedural/volume closures + node groups in world trees, Light Path ray-type evaluation splitting camera vs shadow/diffuse backgrounds, mist settings + factor, viewport background/hemisphere + bake environment follow the active world; volumetric path tracing + mist render pass remain) <!-- req:blender-0479 -->
- [ ] Light shader nodes: emission, light falloff, IES texture, node-based light colour/strength (slice 26: light use-nodes + tree into Light Output, Emission colour/strength drives effective colour/energy, Light Falloff quadratic/linear/constant at shading distance, IES internal downward-lobe profile + external path recorded, baking samples node lights per distance; real IES file parsing remains) <!-- req:blender-0480 -->
- [ ] Displacement: bump only / displacement only / both, midlevel, scale, adaptive subdivision (micropolygon) (slice 21: method/midlevel/scale stored; evaluation remains) <!-- req:blender-0481 -->
- [ ] Material preview: preview scene types (sphere, cube, hair, cloth), preview render in properties (slice 21: deterministic preview SVG per type in properties) <!-- req:blender-0482 -->
- [ ] Viewport display colour per material; material library assets with thumbnails (slice 21: viewport colour + 14-preset library with preview thumbnails) <!-- req:blender-0483 -->
- [ ] Texture paint slots wired to image nodes; paint-layer stack (base colour, roughness, metallic, normal) with blend modes (slice 23: paint slots per material over baseColor/roughness/metallic/normal/emission channels with 8 blend modes + opacity, UV-canvas painting, viewport base-colour composite texture, glTF baseColorTexture; 3D viewport brush painting remains) <!-- req:blender-0484 -->
- [ ] Image data-blocks: load, generate (blank/UV grid/colour grid), pack, reload, colour space (sRGB/Linear/Non-Colour/ACEScg), alpha mode, interpolation, extension (repeat/clip/extend/mirror) (slice 23: all of it — generate/upload decode server-side capped 512, packed RGBA in scene document, fake user, purge unused, sampling honours every setting; external filepath reload from disk remains) <!-- req:blender-0485 -->
- [ ] Image editor space: view channels, scopes (histogram, waveform, vectorscope), sample colour, save/save as, render result slots <!-- req:blender-0486 -->
- [ ] UDIM image sequences and tiled textures in shader nodes <!-- req:blender-0487 -->
- [ ] Procedural texture coordinates: generated, object, camera, window, reflection, UV, normal (slice 22: Texture Coordinate node outputs all seven; texture nodes default to UV) <!-- req:blender-0488 -->
- [ ] Normal-map tangent space (MikkTSpace) matching export targets <!-- req:blender-0489 -->
- [ ] Ambient occlusion / cavity / pointiness / dirty-vertex-colour inputs for wear masks <!-- req:blender-0490 -->

### Baking <!-- req:blender-0491 -->

- [ ] Bake types: combined, diffuse, glossy, transmission, emission, environment, shadow, AO, normal, roughness, metallic, UV, position, vector displacement, baking passes per light path (slice 24: all 14 types rasterised in UV space from evaluated shader graph + paint slots + scene lights, direct/indirect/colour pass toggles; Cycles path-traced light paths remain — documented approximation) <!-- req:blender-0492 -->
- [ ] Bake settings: margin/extrusion, ray distance, cage object, selected-to-active, clear image, UDIM tiles (slice 24: margin dilation, extrusion + ray distance, cage UVs, selected-to-active nearest-source, clear/composite, UDIM tile selection, named/render UV map with smart-unwrap fallback) <!-- req:blender-0493 -->
- [ ] Bake to image data-block with progress, cancel, server job queue (§15) (slice 24: writes into image data-blocks with coverage/duration/warnings readout, synchronous server bake; progress/cancel job queue remains) <!-- req:blender-0494 -->
- [ ] Bake geometry-nodes attributes and simulation caches (§9, §11) <!-- req:blender-0495 -->
- [ ] Multires bake: displacement/normal from multires levels (slice 24: highest multires level delta drives vector displacement + normal perturbation when topology matches) <!-- req:blender-0496 -->
- [ ] Bake all maps for a material set in one job with naming pattern (slice 24: bakeAll over a type list, naming pattern {object}/{material}/{type}/{tile}, one image per map) <!-- req:blender-0497 -->

## 9. Geometry Nodes <!-- req:blender-0498 -->

- [ ] Geometry node editor space with modifier integration (§3) and tool node groups (slice 27: geometryNodes modifier in the stack with exposed interface inputs, Geometry Nodes sidebar section with searchable add + node list/socket editors/link pickers; tool groups + canvas drag-links remain) <!-- req:blender-0499 -->
- [ ] Node groups as tools: run from toolbar with exposed inputs, selection input <!-- req:blender-0500 -->
- [ ] Sockets typed: geometry, float, int, bool, vector, colour, string, material, image, object, collection, texture, menu, rotation, matrix, bundle/closure equivalents (slice 27: geometry/float/int/bool/vector/colour/string/material/object typed sockets + interface defaults/tooltips, link type validation with implicit numeric conversion; image/collection/texture/menu/rotation/matrix/bundle remain) <!-- req:blender-0501 -->
- [ ] Field evaluation: fields on point/edge/face/face-corner/curve/instance domains, implicit conversion rules (slice 27: point/face/instance field contexts with position/normal/index/attributes, broadcast + float→vector/colour, bool→float conversion; edge/corner/curve domains remain) <!-- req:blender-0502 -->
- [ ] Input nodes: Group Input, Object Info, Collection Info, Image Info, Is Viewport, Scene Time, Self Object, Named Attribute, ID, Index, Position, Normal, Radius, Material Index, Face Area, Edge Angle/Length, Vertex Neighbours, Face Neighbours — Remaining: collection/image/self/radius/material-index/face-area/edge/neighbour inputs remain. Implemented part: slice 27: Group Input/Object Info/Is Viewport/Scene Time/Named Attribute/ID/Index/Position/Normal live <!-- req:blender-0503 -->
- [ ] Output nodes: Group Output, Viewer (geometry/attribute preview in viewport + spreadsheet), Warning node (slice 27: all three — Viewer captures geometry for the spreadsheet readout, Warning surfaces messages in evaluation warnings) <!-- req:blender-0504 -->
- [ ] Geometry ops: Join Geometry, Transform Geometry, Set Position, Separate Geometry, Delete Geometry, Duplicate Elements, Merge by Distance, Bounding Box, Convex Hull, Geometry to Instance, Realize Instances, Bake node (slice 27: all except Convex Hull + Bake node) <!-- req:blender-0505 -->
- [ ] Mesh nodes: Cube, Cone, Cylinder, Grid, Ico Sphere, UV Sphere, Circle, Line, Mesh to Points/Curve/Volume, Extrude Mesh, Flip Faces, Triangulate, Subdivide Mesh, Dual Mesh, Split Edges, Edge Paths to Curves, Shortest Edge Paths, Scale Elements, Mesh Boolean, Set Shade Smooth, Set Material/Index (slice 27: Cube/Cone/Cylinder/Grid/UV Sphere/Circle/Set Shade Smooth/Set Material Index; rest remain) <!-- req:blender-0506 -->
- [ ] Curve nodes: Bézier Segment, Quadratic Bézier, Arc, Spiral, Star, Curve Line, Curve Circle, Curve Primitive types, Resample Curve, Trim Curve, Fill Curve, Curve to Mesh/Points, Curve to Grease Pencil, Set Curve Radius/Tilt/Normal, Spline Length/Parameter, Sample Curve, Curve of Point, Offset Point in Curve <!-- req:blender-0507 -->
- [ ] Point nodes: Points, Distribute Points on Faces, Points to Vertices/Volume/Curves, Set Point Radius (slice 27: Points + seeded area-weighted Distribute Points on Faces with normal/id attributes; conversions + radius remain) <!-- req:blender-0508 -->
- [ ] Instance nodes: Instance on Points, Rotate/Scale/Translate Instances, Instance Transform, Pick Instance, Instances to Points, Set Instance Transform (slice 27: Instance on Points with selection/rotation/scale fields, Rotate/Scale/Translate Instances, Instances to Points; pick/transform nodes remain) <!-- req:blender-0509 -->
- [ ] Volume nodes: Cube Volume, Mesh to Volume, Points to Volume, Volume to Mesh, Distribute Points in Volume, Sample Grid, Grid Info, Set Grid Transform, Volume Cube/Grid primitives <!-- req:blender-0510 -->
- [ ] Grease Pencil nodes: Grease Pencil to Curves, Curves to Grease Pencil, Set Grease Pencil Colour/Depth (§14) <!-- req:blender-0511 -->
- [ ] Attribute nodes: Store Named Attribute, Remove Named Attribute, Capture Attribute, Attribute Statistic, Sample Index/Nearest/Nearest Surface, Raycast, Proximity, Blur Attribute, Accumulate Field (slice 27: Store/Remove/Capture/Statistic/Sample Index; nearest/raycast/proximity/blur/accumulate remain) <!-- req:blender-0512 -->
- [ ] Material nodes: Set Material, Material Selection, Replace Material, Set Material Index <!-- req:blender-0513 -->
- [ ] Texture nodes in geometry context: Image Texture, Noise, Voronoi, Wave, Magic, Brick, Checker, Gradient, White Noise, Gabor, Environment <!-- req:blender-0514 -->
- [ ] Utilities: Math, Vector Math, Boolean Math, Compare, Switch, Menu Switch, Index Switch, Random Value, Map Range, Clamp, Float/Vector/Colour Curves, Colour Ramp, Combine/Separate XYZ/Colour, Rotate Vector, Align Euler to Vector, Axes to Rotation, Invert Rotation, Multiply Matrices, Transform Point/Direction, Project Point, Sort Elements, Points of Curve, String nodes (join, slice, replace, length, to value, special characters) (slice 27: Math full set/Vector Math/Boolean Math/Compare/Switch/Random Value/Map Range/Clamp/Combine-Separate XYZ+Colour; curves/ramp/rotation/matrix/sort/string remain) <!-- req:blender-0515 -->
- [ ] Simulation zone: simulation input/output, state items, bake simulation, frame stepping, substeps (slice PLAN 99: pure engine `simulation-repeat-zones.ts` — typed state items validated per substep, frame stepping + substeps, input-keyed bake cache refusing stale frames; evaluator wiring + cache/bake UI remain) <!-- req:blender-0516 -->
- [ ] Repeat zone: iterations, state items, inspection of intermediate iterations (slice PLAN 99: same engine — iteration cap, per-iteration state validation, intermediate snapshots; evaluator wiring remains) <!-- req:blender-0517 -->
- [ ] Foreach geometry element zone: per-element processing with index/element outputs <!-- req:blender-0518 -->
- [ ] Closure/bundle zones for reusable node sub-graphs with typed interfaces <!-- req:blender-0519 -->
- [ ] Named attributes flow to shader (Attribute node), spreadsheet, and export <!-- req:blender-0520 -->
- [ ] Spreadsheet editor: geometry domains, attribute columns, instance rows, pinning, filter (slice 27: point/face/instance spreadsheet readout with attribute columns in the Geometry Nodes section + evaluate procedure; pinning/filter remain) <!-- req:blender-0521 -->
- [ ] Node warnings and socket value inspection (field statistics, single values) (slice 27: evaluation warnings + per-node element counts + Attribute Statistic; socket inspection UI remains) <!-- req:blender-0522 -->
- [ ] Performance: node timing overlay, instance counts, attribute memory readout <!-- req:blender-0523 -->
- [ ] Geometry nodes on curves/hair/grease-pencil/volume data with domain conversion rules <!-- req:blender-0524 -->
- [ ] Modifier inputs exposed in properties with animation/drivers support (slice 27: interface inputs exposed + editable per modifier in the stack; animation/drivers remain) <!-- req:blender-0525 -->

## 10. Particles & Hair <!-- req:blender-0526 -->

- [ ] Particle systems list per object: add, remove, duplicate, copy to selected (slice 28: per-object system stack with add emitter/hair, remove, duplicate, copy-to-selected, rename, viewport/render toggles in Particles & Hair sidebar section) <!-- req:blender-0527 -->
- [ ] Emitter particles: number, frame start/end, lifetime/random, emit from faces/verts/volume, distribution (jittered, random, grid), seed — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 28: all live, deterministic seeded area-weighted face sampling, density vertex-group rejection <!-- req:blender-0528 -->
- [ ] Velocity: normal, tangent, object, random, rotation-based; physics type (Newtonian, keyed, boids, fluid, none) — Remaining: rotation-based velocity remains. Implemented part: slice 28: normal/tangent/object/random live; Newtonian + keyed + none solvers, boids/fluid evaluate as Newtonian with warning <!-- req:blender-0529 -->
- [ ] Particle physics: mass, drag, damping, Brownian, integration steps, subframes — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 28: all live, semi-implicit Euler at subframes/frame, gravity effector weight <!-- req:blender-0530 -->
- [ ] Forces and force fields affect particles (§10); particle collisions with objects <!-- req:blender-0531 -->
- [ ] Render as: halo, line, path, object, collection, none; size, scale randomness, rotation, material slot (slice 28: settings + viewport echo for halo/line/path/none with size/scale-random/rotation/material slot; object/collection render instancing remains) <!-- req:blender-0532 -->
- [ ] Children: simple/interpolated, display/render counts, clumping, roughness, kink (curl, radial, wave, braid, spiral) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 28: all live for emitter + hair children, capped with warnings <!-- req:blender-0533 -->
- [ ] Hair particle system: hair length, segments, steps, render/display children, hair shape (root/tip radius, close tip) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 28: all live, strands along surface normal with gravity droop by stiffness <!-- req:blender-0534 -->
- [ ] Particle edit mode: comb, add, length, puff, cut, smooth, weight brushes; mirror editing (slice 28: comb/length/puff/cut/smooth groom brushes as operators + panel buttons writing per-strand groom columns, centre/radius falloff; canvas brush painting, add/weight, mirror remain) <!-- req:blender-0535 -->
- [ ] Hair dynamics: mass, stiffness, damping, collisions, quality steps, pin goal (slice 28: mass/stiffness/damping/pin-goal settings drive droop + groom response; collision solver + quality steps remain) <!-- req:blender-0536 -->
- [ ] Texture control of density/length/clump via particle textures and vertex groups — Remaining: image texture control + clump group remain. Implemented part: slice 28: density + length vertex groups live <!-- req:blender-0537 -->
- [ ] Particle cache: bake, bake all dynamics, disk cache, frame step, external cache (slice 28: bake records deterministic alive-count cache per frame + free bake; disk/external cache files remain) <!-- req:blender-0538 -->
- [ ] Curves hair object (§5): add hair, interpolate, duplicate, frizz, clump, curl, straighten, braid, trim, grow/shrink, smooth, slide, noise geometry-node groups as grooming tools <!-- req:blender-0539 -->
- [ ] Hair sculpt brushes: comb, add, delete, density, length, puff, smooth, slide, select by ends/roots <!-- req:blender-0540 -->
- [ ] Hair attributes: UV map, surface normal, radius, guide curves; attach to surface deformation <!-- req:blender-0541 -->
- [ ] Convert particle hair to curves object and back (slice 28: hair → poly-spline curves object and emitter → point-cloud object with velocity/age/lifetime attributes; curves → hair remains) <!-- req:blender-0542 -->
- [ ] Point cloud / particle attributes in shader (Particle Info) and geometry nodes <!-- req:blender-0543 -->
- [ ] Explode modifier driven by particles; particle instance modifier (§3) <!-- req:blender-0544 -->

## 11. Physics & Simulation <!-- req:blender-0545 -->

- [ ] Simulation cache management: bake, free bake, bake all, disk/memory cache, frame range, resume (slice 29: rigid-body bake records per-frame positions + hash over the world frame range, free bake, bake-to-keyframes readout; disk cache/resume remain) <!-- req:blender-0546 -->
- [ ] Force fields: Force, Vortex, Magnetic, Harmonic, Charge, Lennard-Jones, Wind, Curve Guide, Texture, Smoke Flow, Turbulence, Drag, Boid — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 29: all 13 types live in the rigid-body solver; curve guide/texture/smoke flow/boid are stated approximations with warnings <!-- req:blender-0547 -->
- [ ] Force field settings: strength, flow, noise, seed, falloff (power, min/max distance), effector weights per simulation type (slice 29: all live — falloff power/min/max, seeded noise, gravity/particles/rigid/cloth/soft weights in the model, rigid weight applied) <!-- req:blender-0548 -->
- [ ] Collision modifier: damping, friction, stickiness, thickness outer/inner, kill particles, absorption (slice 29: settings model on every rigid body + sphere-proxy collision response with friction/restitution; particle/cloth collision response remains) <!-- req:blender-0549 -->
- [ ] Rigid body: active/passive, mass, shape (box/sphere/capsule/cylinder/cone/convex hull/mesh/compound), friction, restitution, damping, collision groups/collections, margin, deactivation/sleep (slice 29: all live — bounding-sphere proxy per shape, groups 1–20, sleep deactivation, kinematic + initial velocities; mesh-accurate collision remains) <!-- req:blender-0550 -->
- [ ] Rigid body world: gravity, steps per second, solver iterations, split impulse, time scale, cache — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 29: all live in Physics & Simulation section + bake cache <!-- req:blender-0551 -->
- [ ] Rigid body constraints: Fixed, Point, Hinge, Slider, Piston, Generic, Generic Spring, Motor; limits, springs, breakable threshold, collide-connected (slice 29: all 8 types in the iterative solver with limits/spring/motor/breakable/collide-connected) <!-- req:blender-0552 -->
- [ ] Rigid body tools: add active/passive to selected, copy from active, bake to keyframes, connect, remove (slice 29: add active/passive, copy-from-active, bake-to-keyframes readout, connect via constraint add, remove) <!-- req:blender-0553 -->
- [ ] Soft body: mass, friction, goal (stiffness, damping, vertex group), edges (pull/push/damp/plastic/bend), collision (ball size, stickiness), self-collision, solver settings <!-- req:blender-0554 -->
- [ ] Cloth: quality steps, mass, tension/compression/shear/bending stiffness + damping, internal springs, pressure, sewing springs, pin group, collision (object/self, distance, friction, impulse clamping), field weights, shape keys rest shape <!-- req:blender-0555 -->
- [ ] Cloth sculpt/filter integration (§6); cloth cache and bake <!-- req:blender-0556 -->
- [ ] Fluid liquid (Mantaflow-equivalent): domain (resolution, time scale, gravity, viscosity, surface tension, mesh generation, particle types spray/foam/bubbles, narrow band), flow (liquid, inflow/outflow/geometry, initial velocity), effector (collision, guide), cache format (uni/openvdb), resumable bake <!-- req:blender-0557 -->
- [ ] Fluid gas/smoke/fire: domain (smoke/fire/both, dissolve, vorticity, burning rate, flame smoke/temperature, adaptive domain, noise upres), flow (smoke/fire/both, density, temperature, fuel, colour, substeps), effector, OpenVDB cache export <!-- req:blender-0558 -->
- [ ] Dynamic paint: canvas (image sequence / vertex colour / waves / weight), brush (paint/erase/displace, proximity, raycast), surfaces list, bake <!-- req:blender-0559 -->
- [ ] Ocean modifier: geometry generate/displace, resolution, size, wind velocity, choppiness, foam (coverage, data layer), bake ocean maps, spectrum (Phillips/TMA/Pierson-Moskowitz/JONSWAP/Texel-Marsen-Arsloe) <!-- req:blender-0560 -->
- [ ] Simulation playback: frame stepping, subframe interpolation, scrubbing cached frames <!-- req:blender-0561 -->
- [ ] Geometry-nodes simulation zones (§9) share the cache/bake UI <!-- req:blender-0562 -->
- [ ] Physics presets per type; copy physics from active object (slice 29: heavy/light/bouncy/ice/rubber/concrete presets + copy-from-active) <!-- req:blender-0563 -->
- [ ] Deterministic seeds: same scene + seed reproduces identical simulation on server (slice 29: rigid-body evaluation is deterministic — same document + frame, same transforms, unit-verified) <!-- req:blender-0564 -->
- [ ] Simulation job progress, cancel, memory/disk usage readout <!-- req:blender-0565 -->

## 12. Rigging, Armature & Weight Painting <!-- req:blender-0566 -->

- [ ] Armature object add; edit mode bones: add, extrude (E), subdivide, duplicate, delete, dissolve, separate, split — Remaining: split remains. Implemented part: slice 30: add/remove armature, add/extrude/subdivide/duplicate/delete/dissolve/separate bones live server-side <!-- req:blender-0567 -->
- [ ] Bone properties: head/tail, roll, envelope distance/radius, B-bone segments + easing, inherit scale/rotation, local location, connected, deform flag (slice 30: head/tail/roll/envelope/B-bone segments+easing/inherit/local-location/connected/deform all modelled + panel controls) <!-- req:blender-0568 -->
- [ ] Bone collections: create, assign, solo, hide, colour sets, bone-group legacy conversion — Remaining: legacy conversion remains. Implemented part: slice 30: create/assign/solo/hide/colour live <!-- req:blender-0569 -->
- [ ] Pose mode: pose transforms, clear pose (location/rotation/scale/all), copy/paste pose (flipped), pose library assets with blend slider — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 30: pose transforms, clear loc/rot/scale/all, paste flipped, pose library assets + blend apply live <!-- req:blender-0570 -->
- [ ] Bone selection tools: select hierarchy, mirror selection, select by collection, active bone (slice 30: hierarchy/mirror/by-collection selection helpers in engine; active bone in panel) <!-- req:blender-0571 -->
- [ ] Auto-name bones L/R suffixes; flip names; symmetrize armature — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 30: auto-name L/R, flip names, symmetrize across X live <!-- req:blender-0572 -->
- [ ] IK/FK rigging via constraints (§3): IK solver, spline IK, stretch-to, copy transforms, action constraint — Remaining: FK evaluation live, IK/spline-IK/stretch-to solving remains. Implemented part: slice 30: 12 bone constraint types modelled with target/subtarget/influence/chain/iterations <!-- req:blender-0573 -->
- [ ] Custom bone shapes: object picker, scale, override transform, wireframe display (slice 30: object picker field + scale + wireframe in model) <!-- req:blender-0574 -->
- [ ] Armature display: octahedral, stick, B-bone, envelope, wire; show names/axes, in-front, fade unselected — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 30: octahedral/stick/B-bone/envelope/wire + names/axes/in-front/fade settings live <!-- req:blender-0575 -->
- [ ] Skinning: parent with automatic weights, envelope weights, empty groups; armature modifier (§3) (slice 30: automatic (inverse-distance top-4)/envelope/empty-groups skinning writes vertex groups + binding) <!-- req:blender-0576 -->
- [ ] Weight paint (§6): brushes, auto-normalize, lock groups, mirror weights, gradient, sample, blur, level, quantize, clean, limit total, normalize all, fix deform bones (slice 30: normalize all/clean/limit total/quantize/level/mirror weights/fix deform/remove unused/sort by hierarchy; brushes in §6 paint) <!-- req:blender-0577 -->
- [ ] Vertex-group tools: assign/remove/select, sort by bone hierarchy, remove unused, mirror vertex group (topology) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 30: sort by bone hierarchy, remove unused, mirror vertex group live <!-- req:blender-0578 -->
- [ ] Shape-key drivers from bone transforms (§13); corrective shape keys workflow <!-- req:blender-0579 -->
- [ ] Rigify-equivalent meta-rig generation: human, animal, face rigs with FK/IK switch, generated control rig (status tracked as add-on parity §18) <!-- req:blender-0580 -->
- [ ] Retargeting: copy animation between armatures with bone mapping, bake action <!-- req:blender-0581 -->
- [ ] Motion paths for bones/objects: calculate, display frames/keyframes, clear (slice 30: motion paths sampled across pose-library assets in evaluation) <!-- req:blender-0582 -->
- [ ] Onion skinning for pose comparison via ghost frames / pose library thumbnails <!-- req:blender-0583 -->
- [ ] Rest pose toggle; apply pose as rest pose; pose position vs rest position display — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 30: pose/rest position toggle + apply pose as rest live <!-- req:blender-0584 -->
- [ ] Bone constraints stack (§3) with target subtarget bone picker (slice 30: constraint stack with target object + subtarget bone in model/panel) <!-- req:blender-0585 -->

## 13. Animation <!-- req:blender-0586 -->

- [ ] Timeline editor: play/pause, frame step, jump to start/end/keyframe, preview range, markers (slice 31: play/pause, step, jump start/end/keyframe, preview range, markers in Animation section) <!-- req:blender-0587 -->
- [ ] Playback: frame rate, frame dropping/sync to audio, AV-sync, scrubbing with audio — Remaining: audio sync remains. Implemented part: slice 31: fps + frame step + scrubbing live <!-- req:blender-0588 -->
- [ ] Keyframe insert (I): loc/rot/scale, available, visual, delta, custom keying sets — Remaining: visual/delta remain. Implemented part: slice 31: loc/rot/scale via keying sets live <!-- req:blender-0589 -->
- [ ] Keying sets: built-in (location, rotation, scaling, locrot, whole character, selected bones) + user-defined with paths — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: built-in sets + user-defined with paths live <!-- req:blender-0590 -->
- [ ] Auto-keying toggle with mode (add/replace), only active keying set option (slice 31: toggle + add/replace mode + only-active-set flag modelled) <!-- req:blender-0591 -->
- [ ] Keyframe types: keyframe, breakdown, extreme, jitter, moving hold; colour coding (slice 31: 5 types modelled on keys) <!-- req:blender-0592 -->
- [ ] Interpolation modes: constant, linear, Bézier; easing equations (sine, quad, cubic, quart, quint, expo, circ, back, bounce, elastic) with auto handles — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: constant/linear/Bézier + full easing equations + handle types live <!-- req:blender-0593 -->
- [ ] Dope sheet editor: summary, action, shape-key, grease-pencil, mask, cache-file modes; channel filtering/search (slice 31: key ops engine-side; dedicated editor surface remains) <!-- req:blender-0594 -->
- [ ] Dope sheet tools: move/scale keys, slide, extend, breakdowner, snap to frame/second/marker, copy/paste keys, duplicate, delete, clean keyframes, sample keyframes — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: move/scale/snap/duplicate/delete/clean/sample live <!-- req:blender-0595 -->
- [ ] Graph editor: F-curve display, handles (free/aligned/vector/auto-clamped), extrapolation (constant/linear), modifiers per curve — Remaining: graph surface remains. Implemented part: slice 31: F-curve evaluation, handles, extrapolation, modifiers live <!-- req:blender-0596 -->
- [ ] F-curve modifiers: Generator (polynomial), Built-in Function (sine/cosine), Cycles, Noise, Limits, Stepped interpolation — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: generator/built-in/cycles/noise/limits/stepped all live <!-- req:blender-0597 -->
- [ ] Graph editor tools: smooth keys, sample, bake curve, decimate (error ratio), keyframe jump, cursor value readout, normalize view, channel search/grouping — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: sample/bake/decimate/keyframe jump live <!-- req:blender-0598 -->
- [ ] Drivers: add driver to any property, driver editor (scripted expression / averaged / sum / min / max), variables (single property, transform channel, rotational difference, distance, context property), modifiers on driver F-curve — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: scripted/averaged/sum/min/max + variables live <!-- req:blender-0599 -->
- [ ] Driver expression namespace: frame, pi, math functions, custom functions via scripting (§18) (slice 31: frame/pi + whitelisted math, parsed never eval'd) <!-- req:blender-0600 -->
- [ ] Action data-blocks: create, duplicate, fake user, stash, push down to NLA, action slots/layers for multi-object actions — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: create/duplicate/fake user/stash/push-down/slot field live <!-- req:blender-0601 -->
- [ ] NLA editor: strips, tracks, blend modes (replace, combine, add, subtract, multiply), influence, extrapolation (hold, hold forward, nothing), strip time (repeat, scale, reverse, cyclic), meta strips, transition strips, sound strips — Remaining: transition/sound strips remain. Implemented part: slice 31: tracks/strips, 5 blend modes, influence, extrapolation, repeat/scale/reverse, meta flag live <!-- req:blender-0602 -->
- [ ] Animation layers via NLA additive strips; solo/mute/lock tracks — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: additive strips + solo/mute/lock live <!-- req:blender-0603 -->
- [ ] Shape keys: basis + relative/absolute keys, value sliders, mute, pin, new from mix, join as shapes, mirror shape key, transfer shape key, shape-key editor mode in dope sheet — Remaining: join-as-shapes/transfer remain. Implemented part: slice 31: basis + relative keys, value/mute/pin, mirror live <!-- req:blender-0604 -->
- [ ] Shape-key drivers and corrective workflows; shape keys on curves/lattices <!-- req:blender-0605 -->
- [ ] Markers: add, rename, bind to camera, pose markers in action editor — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: add + camera bind live <!-- req:blender-0606 -->
- [ ] Bake action: visual keying, clear constraints/parents, frame step, only selected bones/objects — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 31: sample evaluated values per frame step into new action live <!-- req:blender-0607 -->
- [ ] Bake sound to F-curve; bake object transform to keyframes <!-- req:blender-0608 -->
- [ ] Motion paths (§12); ghosting for grease pencil (§14) <!-- req:blender-0609 -->
- [ ] Animated properties everywhere: materials, modifiers, constraints, world, render settings, sequencer strips, node inputs (slice 31: data-path curves over object transforms + shape-key values; wider paths remain) <!-- req:blender-0610 -->
- [ ] FCurve copy/paste between properties; copy data path / full data path for scripting <!-- req:blender-0611 -->
- [ ] Animation data on every data-block: action, NLA tracks, drivers list in properties (slice 31: scene animation data-block with actions/NLA/drivers) <!-- req:blender-0612 -->
- [ ] Frame range, frame step, time remapping (old/new), simplify during playback — Remaining: simplify remains. Implemented part: slice 31: range/step/fps/preview range/time remap live <!-- req:blender-0613 -->
- [ ] Alembic/USD cache playback with override frame, scale, velocity attribute (§1) <!-- req:blender-0614 -->
- [ ] Animation export in glTF/FBX/USD/Alembic with baked sampling options (§1) <!-- req:blender-0615 -->

## 14. Grease Pencil 2D <!-- req:blender-0616 -->

- [ ] Sculpt strokes mode: smooth, thickness, strength, grab, push, twist, pinch, randomize, clone brushes with falloff (slice 32: smooth/thickness/strength/grab/push/twist/pinch/randomize/clone with falloff; compound box stays open) <!-- req:blender-0617 -->
- [ ] Weight paint strokes; vertex paint strokes with colour/alpha brushes (slice 32: per-point vertex colour + weight paint; compound box stays open) <!-- req:blender-0618 -->
- [ ] Modifiers: Array, Build, Colour, Dash, Envelope, Hook, Lattice, Length, Line Art, Mirror, Multiply, Noise, Offset, Opacity, Outline, Simplify, Smooth, Subdivision, Texture Mapping, Thickness, Time Offset, Tint, Weight Angle, Weight Proximity (slice 32: all 24 modifiers evaluated; compound box stays open) <!-- req:blender-0619 -->
- [ ] Effects (shader FX): Blur, Flip, Glow, Pixelate, Rim, Shadow, Swirl, Wave (slice 32: 8 effects catalogue + descriptors, flip transforms; raster FX open; compound box stays open) <!-- req:blender-0620 -->
- [ ] Line Art modifier: source collection/object/scene, crease angle, material, occlusion levels, intersection, shadow, chaining, silhouette filtering, camera clip (slice 32: scene bounds line-art generation; crease/occlusion open; compound box stays open) <!-- req:blender-0621 -->
- [ ] Grease Pencil object add: blank, stroke, monkey, scene line art — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: blank/stroke/monkey presets live; scene line art deferred to slice 37 Line Art modifier <!-- req:blender-0622 -->
- [ ] Draw mode: brushes (slice 36: pencil/pen/ink/marker/airbrush/chalk/fill + eraser point/stroke/soft, radius/strength/hardness/aspect/angle/seeded jitter/stabilizer/pressure curve, canvas capture + server dab interpolation) — brushes (pencil, pen, ink, marker, airbrush, chalk, fill, eraser point/stroke/soft), radius, strength, hardness, aspect, angle, jitter, stabilizer, pressure curves <!-- req:blender-0623 -->
- [ ] Draw settings (slice 36: placement/depth order/align-to-view/add-caps/auto-merge/material pinning as data + operator behaviour): placement (view, cursor, surface, origin), stroke depth order, align to view, add caps, auto-merge, material pinning <!-- req:blender-0624 -->
- [ ] Fill tool (slice 36: enclosed-region flood, threshold gap closing, extend, dilate/erode, invert, unoccluded, transparent areas, leakage report + boundary synthesis): threshold, extend, dilate/erode, invert, unoccluded, transparent areas, leakage fix <!-- req:blender-0625 -->
- [ ] Edit mode strokes (slice 36: select/transform/extrude/subdivide/dissolve/separate/copy/paste/convert to curve/mesh operators): select points/strokes, transform, extrude, subdivide, dissolve, separate, copy/paste, convert to curve/mesh <!-- req:blender-0626 -->
- [ ] Layers (slice 36: add/reorder/hide/lock/opacity/blend/mask+invert/parent object+bone/view-layer/line change/onion per layer): add, reorder, hide, lock, opacity, blend mode, mask layers (invert), parent to object/bone, view-layer use, line change, onion skinning per layer <!-- req:blender-0627 -->
- [ ] Materials for strokes/fills (slice 36: stroke solid/texture/dots/dashes, fill solid/gradient/texture/hatch, holdout, self-overlap): stroke colour/style (solid, texture, dots/dashes), fill colour/style (solid, gradient, texture, hatch), holdout, self-overlap <!-- req:blender-0628 -->
- [ ] Keyframes (slice 36: insert/delete/blank/duplicate/breakdown, arc-length resample interpolation, multiframe falloff over selected keys): insert/delete keyframe, blank keyframe, duplicate, breakdown, interpolation between strokes, multiframe editing (falloff, selected keys) <!-- req:blender-0629 -->
- [ ] Onion skinning (slice 36: before/after counts, colours, opacity falloff, ghost keyframe types): before/after frames, colours, opacity, ghost keyframe types <!-- req:blender-0630 -->
- [ ] Stroke geometry (slice 36: cyclic, round/flat caps, point radius/opacity/rotation/UV editing, adaptive simplify): cyclic, caps (round/flat), point radius/opacity/rotation/UV editing, simplify adaptive <!-- req:blender-0631 -->
- [ ] Convert (slice 36: curve/mesh→grease pencil, grease pencil→curve/mesh ribbons + glTF ribbon fallback; SVG/PDF deferred slice 37): curve/mesh to grease pencil, grease pencil to curve/mesh, SVG import/export, PDF export of frames <!-- req:blender-0632 -->
- [ ] 2D animation template workspace with dopesheet + timeline layout (§19) <!-- req:blender-0633 -->
- [ ] Grease pencil in geometry nodes and compositor (§9, §15) <!-- req:blender-0634 -->

## 15. Rendering & Compositor <!-- req:blender-0635 -->

### Render engines & settings <!-- req:blender-0636 -->

- [ ] Eevee-equivalent realtime engine: shadow mapping (cube/cascade, soft shadows, light bleeding bias), ambient occlusion, bloom, depth of field, motion blur, screen-space refraction/reflection, volumetrics, hair, transparent film, overscan (slice 33: settings modelled (shadows/AO/bloom/DOF/motion blur/SSR/refraction/volumetrics/hair/overscan); rasteriser remains viewport) <!-- req:blender-0637 -->
- [ ] Cycles-equivalent path tracer: CPU/GPU device selection, samples, adaptive sampling (noise threshold, min samples), time limit, seed, animated seed (slice 33: device/samples/adaptive/time-limit/seed modelled + sample estimate; path tracer backend remains) <!-- req:blender-0638 -->
- [ ] Path-tracing light paths: max bounces per type, clamp direct/indirect, caustics (reflective/refractive, filter glossy), multiple importance sampling, light portals, path guiding (slice 33: bounces/clamp/caustics/filter-glossy/MIS/portals/guiding modelled) <!-- req:blender-0639 -->
- [ ] Denoising: viewport + render, OpenImageDenoise-equivalent, albedo/normal passes, prefilter modes, temporal stability for animation (slice 33: viewport+render/prefilter/passes modelled) <!-- req:blender-0640 -->
- [ ] Workbench engine: studio lighting, matcap, colour modes, cavity, shadow, anti-aliasing (TAA/FXAA equivalents), outline (slice 33: studio/matcap/colour-mode/cavity/shadow/AA/outline modelled) <!-- req:blender-0641 -->
- [ ] Render resolution, percentage scale, aspect ratio, border render, crop to border, render region in viewport — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 33: resolution/%/aspect/border/crop + effective-size plan live <!-- req:blender-0642 -->
- [ ] Frame range/step, frame mapping, output path with `####` pattern, file formats (PNG, JPEG, TIFF, OpenEXR single/multilayer, DPX, Cineon, HDR, WebP, BMP, TGA), colour depth, compression — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 33: range/step/mapping, #### paths, formats/depth/compression live in plan <!-- req:blender-0643 -->
- [ ] Video output: FFmpeg container/codec presets (H.264/H.265/VP9/AV1 equivalents), rate control, audio codec/mixdown, metadata (slice 33: FFmpeg container/codec/rate-control/audio/metadata modelled + plan warning) <!-- req:blender-0644 -->
- [ ] Colour management: display device, view transform (AgX, Filmic, Standard, Khronos PBR Neutral, Raw, False Colour), look, exposure, gamma, sequencer colour space, OpenColorIO config support (slice 33: display/view-transform/look/exposure/gamma live (AgX/Filmic/PBR-Neutral/Raw/False-Colour curves); OCIO parse remains) <!-- req:blender-0645 -->
- [ ] Film: transparent, exposure, pixel filter (Blackman-Harris/Gaussian/box, width), overscan, motion blur shutter/rolling shutter (slice 33: transparent/exposure/pixel-filter/overscan/shutter modelled) <!-- req:blender-0646 -->
- [ ] Performance: tiles, persistent data, simplify (subdiv/texture/child particles/AO bounces), memory limits, render queue with priorities (slice 33: tiles/persistent-data/simplify/memory/queue-priority modelled + tile/memory plan) <!-- req:blender-0647 -->
- [ ] Freestyle line rendering: line sets, line styles (colour/alpha/thickness modifiers), chaining, splitting, SVG export — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 33: line sets/styles modelled + SVG export live <!-- req:blender-0648 -->
- [ ] Light linking: include/exclude collections per light and shadow linking (slice 33: include/exclude/shadow collection links modelled + toggle operator) <!-- req:blender-0649 -->
- [ ] Shadow catcher, holdout, light groups with per-group passes (slice 33: shadow-catcher/holdout/light-group lists modelled + toggles) <!-- req:blender-0650 -->
- [ ] Render passes: combined, Z, mist, normal, vector, UV, diffuse/glossy/transmission/volume direct/indirect/colour, emission, environment, shadow, AO, cryptomatte (object/material/asset), denoising data, AOVs (colour/value) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 33: full pass catalogue per view layer + AOVs live <!-- req:blender-0651 -->
- [ ] View layers with pass selection, override collections/materials, use for rendering toggle — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 33: pass selection/AOVs/overrides/use-for-rendering live <!-- req:blender-0652 -->
- [ ] Stereoscopy: multiview cameras (left/right/centre), convergence, spherical stereo, output side-by-side/anaglyph (slice 33: mode/convergence/interocular modelled) <!-- req:blender-0653 -->
- [ ] Camera: panoramic types (equirectangular, fisheye, mirror ball), depth of field (f-stop, focus object/distance, aperture blades/rotation/ratio), shift, sensor fit (slice 33: panoramic/DOF/f-stop/focus/aperture/shift/sensor-fit modelled) <!-- req:blender-0654 -->
- [ ] Motion blur: shutter, shutter type/curve, deformation steps, hair/particle blur (slice 33: shutter/rolling-shutter modelled (Eevee + film)) <!-- req:blender-0655 -->
- [ ] Volumetrics: homogeneous/heterogeneous volumes, step rate, max steps, volume shadows, volume in Eevee-equivalent (tile size, samples, volumetric shadows) (slice 33: settings modelled (shadows/AO/bloom/DOF/motion blur/SSR/refraction/volumetrics/hair/overscan); rasteriser remains viewport) <!-- req:blender-0656 -->
- [ ] Hair rendering: curve subdivisions, shape (ribbon/3D), root/tip radius, transparent BSDF handling (slice 33: subdivisions/shape/root-tip radius modelled) <!-- req:blender-0657 -->
- [ ] Subsurface scattering: random walk (fixed radius / skin), Christensen-Burley, anisotropy, IOR (slice 33: method/anisotropy/IOR modelled) <!-- req:blender-0658 -->
- [ ] Caustics: reflective/refractive, MNEE shadow caustics with caster/receiver flags (slice 33: reflective/refractive/MNEE flags modelled) <!-- req:blender-0659 -->
- [ ] Render jobs server-side: queue, progress per tile/sample, cancel, resume, frame streaming to image editor, render farm node list — Remaining: farm transport remains. Implemented part: slice 33: queue/priority/tile-progress/cancel/resume state machine live <!-- req:blender-0660 -->
- [ ] Render slots in image editor, compare renders, render metadata stamp (time, date, frame, camera, scene, notes, memory) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 33: slots + metadata stamp + mean-colour compare data live <!-- req:blender-0661 -->
- [ ] Sound: audio device settings, mixdown to file, sequencer audio sync, speaker doppler (slice 33: device/mixdown/sync/doppler modelled) <!-- req:blender-0662 -->

### Compositor <!-- req:blender-0663 -->

- [ ] Compositor node editor with backdrop, viewer node, preview in image editor — Remaining: backdrop/viewer surface remains. Implemented part: slice 33: graph model + evaluation + sidebar node list live <!-- req:blender-0664 -->
- [ ] Input nodes: Render Layers, Image, Movie Clip, Mask, RGB, Value, Time, Scene Time, Bokeh Image, Texture (slice 33: Render Layers/Image/RGB/Value/Time/Scene Time evaluate; clip/mask/bokeh/texture catalogue) <!-- req:blender-0665 -->
- [ ] Output nodes: Composite, Viewer, File Output (multilayer EXR, per-slot paths/formats), Split Viewer (slice 33: Composite/Viewer/File Output/Split Viewer evaluate) <!-- req:blender-0666 -->
- [ ] Colour nodes: Alpha Over, Colour Balance (lift/gamma/gain, offset/power/slope), Colour Correction, Curves (RGB/hue), Hue Correct, Hue/Saturation/Value, Invert, Mix, Tonemap, Z Combine, Combine/Separate Colour, Set Alpha, Premultiply Key (slice 33: Alpha Over/Balance/Correction/Curves/HSV/Invert/Mix/Tonemap/Combine-Separate/Set Alpha/Premultiply evaluate; Hue Correct/Z Combine catalogue) <!-- req:blender-0667 -->
- [ ] Filter nodes: Bilateral Blur, Blur, Bokeh Blur, Defocus, Denoise, Despeckle, Dilate/Erode, Directional Blur, Filter (Soften/Sharpen/Laplace/Sobel/Prewitt/Kirsch/Shadow), Glare (streaks/ghost/fog glow/simple star), Inpaint, Kuwahara, Pixelate, Sun Beams, Vector Blur, Anti-Aliasing (slice 33: Blur/Dilate-Erode/Glare/Pixelate evaluate; rest catalogue with warnings) <!-- req:blender-0668 -->
- [ ] Vector nodes: Map UV, Map Value, Normal, Normalise, Vector Curves, Combine/Separate XYZ, Map Range, Rotate, Scale, Translate, Transform, Flip, Crop, Lens Distortion, Movie Distortion, Plane Track Deform, Corner Pin, Displace, ID Mask, Cryptomatte, Double Edge Mask, Box/Ellipse Mask, Keying, Keying Screen, Colour Spill, Channel Key, Chroma Key, Colour Key, Difference Key, Distance Key, Luminance Key (slice 33: Map Value/Normalise/Map Range/Rotate/Scale/Translate/Transform/Flip/Crop evaluate; tracking/keying/distortion catalogue) <!-- req:blender-0669 -->
- [ ] Converter nodes: Math, Switch, Set Alpha, Alpha Convert, Colour Ramp, Combine/Separate Colour, RGB to BW, ID Mask (slice 33: Math/Switch/Alpha Convert/Colour Ramp/RGB-to-BW evaluate) <!-- req:blender-0670 -->
- [ ] Group nodes, reroutes, frames shared with shader/geometry editors (§8, §9) (slice 33: catalogue shared with shader/geometry editors remains) <!-- req:blender-0671 -->
- [ ] Real-time compositor preview in viewport (camera view) with pass selection — Remaining: viewport camera preview remains. Implemented part: slice 33: realtime-preview flag + capped-buffer evaluation live <!-- req:blender-0672 -->
- [ ] Compositor executes server-side per frame with tile progress (§11 job model) (slice 33: server-side evaluation per frame live (capped buffer); tile progress via job model) <!-- req:blender-0673 -->

## 16. Video Sequencer <!-- req:blender-0674 -->

- [ ] Sequencer editor: preview + timeline areas, channel list, strip selection modes (slice 34: sidebar timeline (strips by channel, selection modes single/box/channel) + frame-scrub evaluation live; preview/timeline areas remain) <!-- req:blender-0675 -->
- [ ] Strip types: movie, image/image sequence, sound, scene, mask, meta, adjustment, text, colour (slice 34: all types in model + add-strip picker (movie/image/image-sequence/sound/scene/mask/meta/adjustment/text/colour/effect)) <!-- req:blender-0676 -->
- [ ] Add strips from file browser drag-drop, menu, and scene/camera references — Remaining: file-browser drag-drop remains. Implemented part: slice 34: menu add + scene/camera reference fields live <!-- req:blender-0677 -->
- [ ] Strip editing: cut (soft/hard), slip, slide, split, duplicate, lock, mute, rename, colour tag, move to channel — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 34: soft/hard cut, slip, slide, split, duplicate, lock, mute, rename, colour tag, move channel/frame operators live <!-- req:blender-0678 -->
- [ ] Retiming: retiming keys, freeze frame, speed factor, reverse, speed control effect strip — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 34: retiming keys, freeze, speed, reverse + speed-control effect type live <!-- req:blender-0679 -->
- [ ] Transitions: crossfade, gamma cross, wipe (single/double iris, clock), glow, transform, fade in/out — Remaining: iris/clock geometry remains. Implemented part: slice 34: crossfade fades + gamma-cross/wipe/glow/transform effect types live <!-- req:blender-0680 -->
- [ ] Effects strips: adjustment, colour, glow, Gaussian blur, transform, speed control, multicam — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 34: adjustment/colour/glow/gaussian-blur/transform/speed/multicam effect strips with inputs live <!-- req:blender-0681 -->
- [ ] Strip modifiers: colour balance, curves, hue correct, bright/contrast, mask, white balance, tonemap, sequencer tonemap (slice 34: all modifier types in model; colour-balance/curves/hue/bright-contrast/white-balance/tonemap evaluate, mask reference stored) <!-- req:blender-0682 -->
- [ ] Strip properties: blend mode/alpha, crop, transform (position/scale/rotation), crop/offset, proxy settings, cache settings, strip colour space, deinterlace, premultiply — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 34: blend/alpha/crop/transform/proxy/cache/colour-space/deinterlace/premultiply model + blend evaluation live <!-- req:blender-0683 -->
- [ ] Sound strips: waveform display, volume/pan keyframes, pitch, caching, scrubbing audio — Remaining: decoded playback/scrub remains. Implemented part: slice 34: volume/pan keyframes + pitch + waveform peaks model, audio mix evaluation live <!-- req:blender-0684 -->
- [ ] Text strips: font, size, colour, alignment, box, shadow, outline, wrap — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 34: font/size/colour/alignment/box/shadow/outline/wrap model + visible-text evaluation live <!-- req:blender-0685 -->
- [ ] Scene strips: scene camera, sequencer/scene time modes, render overrides — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 34: scene camera, sequencer/scene time mode, render override fields live <!-- req:blender-0686 -->
- [ ] Mask strips from tracking masks (§17); meta strips group/ungroup with animation — Remaining: tracking masks §17, meta animation remains. Implemented part: slice 34: mask strip + meta group/ungroup live <!-- req:blender-0687 -->
- [ ] Preview: scopes (histogram, waveform, vectorscope, luma), safe areas, metadata, proxy render sizes, cache display — Remaining: preview surface remains. Implemented part: slice 34: histogram/waveform/vectorscope/luma computed + safe-areas/metadata/proxy/cache settings live <!-- req:blender-0688 -->
- [ ] Sequencer render output to video/image sequence with audio mixdown (§15) — Remaining: media encode remains. Implemented part: slice 34: plan ties to §15 render output + audio mixdown plan live <!-- req:blender-0689 -->
- [ ] Markers, preview range, snap to strips/markers/current frame, magnetic timeline snapping — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 34: markers, preview range, magnetic snap to strips/markers/current frame live <!-- req:blender-0690 -->
- [ ] Copy/paste strips with animation; strip animation in dopesheet/graph editors — Remaining: dopesheet/graph strip animation remains. Implemented part: slice 34: copy/paste with strip data live <!-- req:blender-0691 -->
- [ ] Multicam selector strips; camera binding to markers — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 34: multicam select operator + marker camera binding field live <!-- req:blender-0692 -->

## 17. Motion Tracking & Masking <!-- req:blender-0693 -->

- [ ] Movie clip editor: clip open, proxy/timecode building, frame range, start frame, offset — Remaining: decoded clip editor remains. Implemented part: slice 35: clip model source/range/start/offset/proxy/timecode/display-aspect/scopes/metadata/annotations live <!-- req:blender-0694 -->
- [ ] Tracking markers: add, pattern/search size, track forward/backward, keyframe markers, clear track path — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 35: markers, pattern/search size, keyframed markers, clear path live; pattern search over patches in engine <!-- req:blender-0695 -->
- [ ] Track settings: motion model (translation, translation+rotation, translation+scale, affine, perspective), pattern matching (SAD, normalized cross-correlation), channels RGB/grayscale, normalize, mask — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 35: all motion models fit least-squares, SAD+NCC matching, channels/normalize/mask settings live <!-- req:blender-0696 -->
- [ ] Track refinement: refine markers, filter tracks by error/motion, join tracks, average tracks, copy tracks — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 35: refine, filter by error, join, average, copy operators live <!-- req:blender-0697 -->
- [ ] Camera solve: focal length/principal point/distortion (polynomial/Brown) estimation, keyframes A/B, tripod mode, refine solver options, solve error readout — Remaining: bundle adjustment remains. Implemented part: slice 35: focal/principal-point/Brown distortion model, keyframes A/B, tripod, refine flags, solve error readout live <!-- req:blender-0698 -->
- [ ] Scene setup from solve: camera, tracking scene empties, ground plane/floor alignment (set origin, floor, X/Y axis, scale, distance) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 35: origin/floor/axis/scale/camera setup model + operator live <!-- req:blender-0699 -->
- [ ] Object tracking: solve object motion, parent objects to tracks, bundle adjustment — Remaining: object bundle adjustment remains. Implemented part: slice 35: parent-object field + track motion fits live <!-- req:blender-0700 -->
- [ ] 2D stabilization: translation/rotation/scale tracks, anchor frame, autoscale, influence — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 35: translation/rotation/scale tracks, anchor, autoscale, influence transform live <!-- req:blender-0701 -->
- [ ] Undistort footage render; distortion model display in clip editor — Remaining: footage render remains. Implemented part: slice 35: Brown distort/undistort maths live <!-- req:blender-0702 -->
- [ ] Mask mode: spline masks with feather points, parent to tracks, mask layers, blend modes, animation keyframes — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 35: spline masks, feather points, parent-to-track offset, layers, blend modes, keyframes live <!-- req:blender-0703 -->
- [ ] Mask in compositor and sequencer (§15, §16); mask rasterisation server-side — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 35: mask rasterisation/coverage server-side live; compositor/sequencer wiring via mask strips §16 <!-- req:blender-0704 -->
- [ ] Grease-pencil annotations on clip; clip display aspects, scopes, metadata — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 35: clip annotations + display aspect/scopes/metadata model live <!-- req:blender-0705 -->
- [ ] Tracking data export: camera + points to Alembic/USD; import track data — Remaining: Alembic binary remains. Implemented part: slice 35: JSON + USD camera/points export and JSON import live <!-- req:blender-0706 -->

## 18. Scripting, Python-API Equivalent & Add-ons <!-- req:blender-0707 -->

- [ ] Scripting workspace: text editor, Python console equivalent, info log layout (§19) (slice 36: Scripting sidebar section (text editor + console + info log) live; dedicated workspace layout §19 remains) <!-- req:blender-0708 -->
- [ ] Text editor: syntax highlighting, line numbers, find/replace, templates menu, run script, register/unregister — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: text data-blocks, highlight tokeniser, line count, find/replace, templates, run, register live <!-- req:blender-0709 -->
- [ ] Console: autocomplete, history, namespace inspection of scene data — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: console with persistent JSON namespace, bpy-path + namespace autocomplete, inspection readout live <!-- req:blender-0710 -->
- [ ] API surface mirroring `bpy`: `data` (all data-blocks), `context` (scene, view layer, active/selected, mode), `ops` (every operator callable with properties), `types`, `props` (property definitions), `utils` (register class, previews, user resource), `path`, `app` (version, handlers, timers) — Remaining: full CPython bpy remains. Implemented part: slice 36: bpy facade data/context/ops/types/props/utils/path/app live over scene data <!-- req:blender-0711 -->
- [ ] Operators definable in scripts: poll, execute, invoke, modal, draw, properties, undo registration — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: script operators with poll/properties/execute, undo-registered model, callable via bpy.ops live <!-- req:blender-0712 -->
- [ ] Panels/menus/UI lists definable in scripts, registered into editor regions — Remaining: region rendering §19 remains. Implemented part: slice 36: panel/menu/UI-list/gizmo-group class registration into registry live <!-- req:blender-0713 -->
- [ ] Property groups, custom properties with update callbacks, RNA-style introspection — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: property groups, typed props with validation, per-object custom properties, registry introspection live <!-- req:blender-0714 -->
- [ ] App handlers: load/save pre/post, frame change, render pre/post, depsgraph update, undo/redo — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: handler registry + firing for load/save/frame/render/depsgraph/undo/redo events live <!-- req:blender-0715 -->
- [ ] Timers and modal operators for interactive tools — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: timers with interval/repeat-return + ticking, modal operator model via registered operators live <!-- req:blender-0716 -->
- [ ] Keymap registration from scripts; gizmo groups definable in scripts — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: keymap registration from scripts + gizmo groups live <!-- req:blender-0717 -->
- [ ] Sandboxed execution server-side: CPU/memory/time limits, file access confined to workspace, network policy, deterministic import allowlist (slice 36: sandboxed interpreter, import allowlist (bpy/math), step/output/time limits, no host access live) <!-- req:blender-0718 -->
- [ ] Script trust model: auto-run gate per file (§1), trusted scripts list, run-on-load preference — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: auto-run master switch, trusted texts list, run-on-load gate live <!-- req:blender-0719 -->
- [ ] Add-on manager: install from file/URL/repository, enable/disable, preferences per add-on, remove, update, categories, search, tags — Remaining: remote download remains. Implemented part: slice 36: add-on manager install/update/enable/disable/remove, categories, search, preferences model live <!-- req:blender-0720 -->
- [ ] Extension platform equivalent: manifest (id, version, permissions, platforms), repository index, update checks (slice 36: extension manifest validation (id/semver/permissions/platforms), repository index model live) <!-- req:blender-0721 -->
- [ ] Bundled add-ons parity set: Rigify, Node Wrangler, LoopTools, Bool Tool, Extra Objects, Extra Curves, Sapling Tree Gen, ANT Landscape, IvyGen, Cell Fracture, Real Snow, Dynamic Sky, Sun Position, MeasureIt, 3D Print Toolbox, Import Images as Planes, Copy Attributes, Edit Mesh Tools, Modifier Tools, Animation: Copy Global Transform, Corrective Shape Keys, Simplify F-Curves, Turnaround Camera, Stored Views, Screencast Keys, Material Library, Light Manager, Import/Export formats (§1) (slice 36: bundled catalogue (27 add-ons) with enable state live; executing third-party add-on code remains) <!-- req:blender-0722 -->
- [ ] Node Wrangler parity: preview node, lazy connect, mix node insert, frame selected, reload images, batch change blend type, texture setup (Ctrl+Shift+T) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: Node Wrangler core preview/frame/mix-insert/lazy-connect/reload/blend-cycle/texture-setup live <!-- req:blender-0723 -->
- [ ] Script templates library: operator, panel, add-on, driver function, custom node, gizmo, keymap (slice 36: operator/panel/add-on/driver/custom-node/gizmo/keymap templates, all run in interpreter) <!-- req:blender-0724 -->
- [ ] API documentation browser in-app with search and examples — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: API docs catalogue with search + examples in panel and evaluate readout live <!-- req:blender-0725 -->
- [ ] Headless/batch mode: run script against scene server-side as a job with log output — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: headless job runs with status/log records server-side live <!-- req:blender-0726 -->
- [ ] Driver custom functions registered from scripts (§13) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 36: driver custom functions from scripts + expression registry, evaluation live <!-- req:blender-0727 -->

## 19. Workspaces, Editors & Customisation <!-- req:blender-0728 -->

- [ ] Workspaces: Layout, Modelling, Sculpting, UV Editing, Texture Paint, Shading, Animation, Rendering, Compositing, Geometry Nodes, Scripting, plus 2D Animation, VFX (Motion Tracking, Masking), Video Editing — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: 15 built-in workspaces with real area layouts live in Workspaces sidebar section <!-- req:blender-0729 -->
- [ ] Add/duplicate/delete/reorder workspaces; workspace pinning of scene; filter add-ons per workspace — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: add/duplicate/delete/rename/reorder, scene pin, per-workspace add-on filter live <!-- req:blender-0730 -->
- [ ] Editor areas: split/join, swap, duplicate area into new Dockflow panel, area type picker with every editor type — Remaining: drag splitters remain. Implemented part: slice 37: split/join/swap areas, duplicate into Dockflow panel registration, type picker live <!-- req:blender-0731 -->
- [ ] Editor types: 3D Viewport, Image, UV, Shader, Geometry Node, Compositor, Texture Node, Timeline, Dope Sheet, Graph, NLA, Sequencer, Movie Clip, Spreadsheet, Outliner, Properties, File Browser, Asset Browser, Text, Console, Info, Preferences, Drivers — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: 23 editor types catalogue live; several map to existing sidebar sections <!-- req:blender-0732 -->
- [ ] Properties editor tabs: Tool, Render, Output, View Layer, Scene, World, Object, Modifiers, Particles, Physics, Constraints, Data, Material, Texture — context-sensitive per active object (slice 37: 14 properties tabs, context-sensitive by active object kind, live) <!-- req:blender-0733 -->
- [ ] Header, tool shelf, sidebar, status bar regions per editor with collapse and flip-side — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: header/tool-shelf/sidebar/status-bar regions with collapse + flip-side live <!-- req:blender-0734 -->
- [ ] Dockflow integration: panel contract, titlebar toolbar contributions, context menus, omnibar commands, sidebar inspector (§ plan) (slice 37: integration contract readout (toolbar/context/omnibar/sidebar contributions) live) <!-- req:blender-0735 -->
- [ ] Preferences: interface (resolution scale, line width, splash, tooltips, Python tooltips, developer extras), themes, keymap, add-ons, input, navigation, keymaps, system (memory, undo steps, compute devices), file paths, save/load, animation, editing (undo, grease pencil, sculpt), viewport (quality, text, gizmos), lights (studio lights, matcaps), colour management defaults (slice 37: preferences model (interface/theme/keymap/input/navigation/system/paths/save-load/animation/editing/viewport/lights/colour) live) <!-- req:blender-0736 -->
- [ ] Theme editor: every UI/viewport/node/sequencer/graph colour, theme presets, import/export theme XML/JSON — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: theme colour map, 3 presets, JSON+XML import/export with validation live <!-- req:blender-0737 -->
- [ ] Interface scaling, font size, custom UI font, mono font, text rendering (hinting, subpixel) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: resolution scale, font size, UI/mono font, hinting, subpixel preferences live <!-- req:blender-0738 -->
- [ ] Studio light / matcap library management with custom HDR uploads — Remaining: HDR decoding remains. Implemented part: slice 37: studio-light/matcap library with custom HDR upload entries live <!-- req:blender-0739 -->
- [ ] Quick favourites menu (Q): add/remove operators and properties, per-mode lists — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: quick favourites per mode live <!-- req:blender-0740 -->
- [ ] Pie menus: shading (Z), pivot (.), orientation (,), snap (Shift+S), mode (Ctrl+Tab), proportional (O), transform (Alt+Space) equivalents (slice 37: 7 pie menus (shading/pivot/orientation/snap/mode/proportional/transform) with invoke live) <!-- req:blender-0741 -->
- [ ] Search menus: operator search (F3), menu search, node add search with fuzzy matching — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: fuzzy operator/menu/node search live <!-- req:blender-0742 -->
- [ ] Tooltips with operator name, description, shortcut, Python call (developer extras) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: tooltips with shortcut + Python call under developer extras live <!-- req:blender-0743 -->
- [ ] Status bar: scene statistics, active tool hints, running job progress, memory, version (slice 37: status readout (objects/vertices/faces/triangles, tool hint, job, memory, version) live) <!-- req:blender-0744 -->
- [ ] Undo/redo, save state indicator, autosave indicator in header — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: dirty/save/autosave indicators + layout undo/redo history live <!-- req:blender-0745 -->
- [x] Layout persistence per account (localStorage + Postgres) with workspace restore on reopen — slice 37 layout in scene document + serialize/restore; profile-sync tranche 2026-12-30: panel layout subset (gizmo mode, edit select mode, renderer, knife cut-through/snap/angle-snap) syncs via `blender.layoutSettings`, and the full workspace layout (workspaces/areas/regions, active workspace, preferences, theme, quick favourites + mode) syncs via `blender.workspaceLayout` in the Postgres settings record with account-scoped local mirror + epoch-guarded write-back on every layout change; on scene open the account layout restores into the scene through the server `restoreLayout` operator, a scene edited while the panel was closed (higher layout revision) wins and writes back, and the Restore-layout-on-reopen toggle (EN/CS/SK, default on) freezes the account layout when off; studio-light HDR data/status/history/panel registry stay scene/session state; verified .dev/tests/unit/profile-sync.test.ts <!-- req:blender-0746 -->
- [ ] Multiple Dockflow panels editing the same scene stay in sync (viewport + shader + outliner) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 37: panel registry + revision sync + BroadcastChannel announce live <!-- req:blender-0747 -->

## 20. Keyboard, Mouse & Input <!-- req:blender-0748 -->

- [ ] Blender keymap preset (industry-compatible preset option) with every binding from §2–§19 — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 38: blender + industry-compatible presets, 87-binding catalogue across §2–§19 live; compound box stays open <!-- req:blender-0749 -->
- [ ] Keymap editor: search by name/key, rebind, add/remove bindings, import/export keymap, restore defaults — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 38: search by operator/label/chord/context, rebind/add/remove/toggle, JSON import/export, restore defaults live; compound box stays open <!-- req:blender-0750 -->
- [ ] Modal keymaps per operator (transform confirm/cancel/axis/numeric entry) (slice 38: 7 modal keymaps (transform/knife/bevel/loop-cut/sculpt) confirm/cancel/axis/numeric-entry editable; compound box stays open) <!-- req:blender-0751 -->
- [ ] Numpad emulation; emulate 3-button mouse (Alt+LMB); left/right click select preference — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 38: numpad emulation, Alt+LMB→MMB, left/right select preference live in resolution; compound box stays open <!-- req:blender-0752 -->
- [ ] Mouse: drag threshold, tweak events, continuous grab, tablet pressure/tilt for brushes (slice 38: drag threshold/tweak/continuous-grab/tablet pressure+tilt preferences modelled; hardware events remain viewport; compound box stays open) <!-- req:blender-0753 -->
- [ ] Touch/trackpad: two-finger orbit/pan/zoom, pinch, rotate gesture, tap select (slice 38: touch orbit/pan/zoom/rotate + tap-select preferences modelled; gesture recognition remains viewport; compound box stays open) <!-- req:blender-0754 -->
- [ ] Spacebar action preference (play/tools/search); pie menu on drag toggle — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 38: spacebar play/tools/search resolution + pie-on-drag toggle live; compound box stays open <!-- req:blender-0755 -->
- [ ] Shortcut display in menus/tooltips follows current keymap and OS (Cmd/Ctrl) (slice 38: displayChord per OS preference (mac glyphs, Cmd→Ctrl on windows) in search readout + panel; compound box stays open) <!-- req:blender-0756 -->
- [ ] Conflict detection with Dockflow shell bindings; scene-panel focus scoping (slice 38: duplicate + shell-collision detection, unfocused panel resolves nothing; compound box stays open) <!-- req:blender-0757 -->
- [ ] Numeric input expressions in every field (units, functions, driver `#` prefix) (slice 38: safe evaluator, length/angle units, whitelisted functions, driver # prefix detected; compound box stays open) <!-- req:blender-0758 -->
- [ ] Drag values in number fields (scrub), shift precision, ctrl step, reset to default (Backspace) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 38: scrub maths shift 0.1x precision, ctrl step snap, reset-to-default live; compound box stays open <!-- req:blender-0759 -->
- [ ] Colour picker fields: RGB/HSV/HSL, hex, eyedropper, palette, gamma-aware display — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 38: RGB/HSV/HSL/hex conversions, palette, eyedropper sample, gamma-aware linear readout live; compound box stays open <!-- req:blender-0760 -->

## 21. Performance & Large Scenes <!-- req:blender-0761 -->

- [ ] Viewport frame budget: 60 fps orbit on reference scene (1M tris, PBR materials) on a configured Mac browser (slice 39: frame-budget model (target fps, 1M-tri reference, documented cost coefficients, within/over verdict); live 60 fps measurement on a configured Mac remains; compound box stays open) <!-- req:blender-0762 -->
- [ ] Instancing renders 100k instances without per-instance draw calls (slice 39: instance groups by shared geometry signature — 100k instances collapse to 1 draw call in statistics/estimate (unit-tested); GPU instanced rendering remains viewport; compound box stays open) <!-- req:blender-0763 -->
- [ ] Evaluated-geometry streaming: per-object buffer diffs, compression, level-of-detail proxies while editing (slice 39: per-object chunk plan (chunk size, gzip/brotli estimate), LOD distance bands + proxy bytes; socket streaming remains runtime; compound box stays open) <!-- req:blender-0764 -->
- [ ] Simplify settings: subdiv levels, texture size limit, child particles, AO/volume steps, cull camera-frustum objects (slice 39: simplify model + plan — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: viewport/render subdiv caps, texture size limit applied per image, child-particle ratio, AO/volume steps, frustum-cull factor live; compound box stays open <!-- req:blender-0765 -->
- [ ] Dependency graph: tagged updates only (transform-only edits skip geometry re-evaluation), parallel evaluation server-side (slice 39: tagged updates — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: transform-only edits skip geometry re-evaluation, parent-link dependents, parallel batches capped at worker count live; compound box stays open <!-- req:blender-0766 -->
- [ ] Undo memory management: delta undo for mesh/sculpt strokes, step limit, memory readout — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: slice 39: delta-undo step ledger priced vs snapshot, step-limit + memory-budget eviction oldest-first, used/saved readout live; compound box stays open <!-- req:blender-0767 -->
- [ ] Large-file open: progressive scene load with object streaming and placeholder bounds (slice 39: progressive load plan — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: visible-first batches, placeholder bounds, cumulative bytes live; compound box stays open <!-- req:blender-0768 -->
- [ ] Texture streaming/mipmaps; image cache eviction with memory budget — Remaining: GPU upload remains viewport. Implemented part: slice 39: texture cache accounting with mip-chain bytes, budget, LRU/LFU eviction order from touch ledger live; compound box stays open <!-- req:blender-0769 -->
- [ ] Simulation/render/bake jobs: queue, priority, cancel, resume, progress streaming (§11, §15) (slice 39: job queue — Remaining: worker execution remains runtime. Implemented part: priority order, max-concurrent slots, pause/resume/cancel/advance with progress live; compound box stays open <!-- req:blender-0770 -->
- [ ] Background save and autosave without viewport hitch (slice 39: background-save + autosave interval settings modelled; background file writes remain runtime; compound box stays open) <!-- req:blender-0771 -->
- [ ] Panel chunk lazy-loads; shell bundle size measured with 3D panel closed (slice 39: panel lazy-load toggle modelled; bundle measurement remains verify, no budget gate; compound box stays open) <!-- req:blender-0772 -->
- [ ] WebGPU renderer path with WebGL2 fallback feature matrix documented in plan — Remaining: WebGPU renderer remains viewport. Implemented part: slice 39: renderer path auto/webgpu/webgl2 with 10-feature WebGPU-vs-WebGL2 matrix live; compound box stays open <!-- req:blender-0773 -->
- [ ] Deterministic evaluation: same scene state yields identical evaluated geometry hashes (slice 39: deterministic evaluated-summary hash (FNV-1a+cyrb53), stable for same state, changes with scene (unit-tested); compound box stays open; compound box stays open) <!-- req:blender-0774 -->
- [ ] Collaboration: presence, remote selection, operator-level sync, conflict resolution server-side — Remaining: live multi-client sync remains runtime. Implemented part: slice 39: presence join/leave/select + remote-selection model, deterministic last-writer/actor-tiebreak conflict resolution live; compound box stays open <!-- req:blender-0775 -->

## 22. Accessibility <!-- req:blender-0776 -->

- [ ] Full keyboard operation: every operator reachable via search/menu/keymap <!-- req:blender-0777 -->
- [ ] Focus indicators and focus order across editor regions; skip-to-viewport shortcut <!-- req:blender-0778 -->
- [ ] Screen-reader announcements: mode changes, selection counts, active object, operator results, render progress <!-- req:blender-0779 -->
- [ ] Outliner/properties/spreadsheet exposed as accessible tree/grid semantics <!-- req:blender-0780 -->
- [ ] Colour-blind safe selection/axis/face-orientation palettes; theme contrast presets (WCAG 2.2 AA UI text) <!-- req:blender-0781 -->
- [ ] Reduced-motion respect: gizmo/overlay animation follows Dockflow motion setting <!-- req:blender-0782 -->
- [ ] Scalable UI (resolution scale, font size) without layout breakage at 200% <!-- req:blender-0783 -->
- [ ] Pointer alternatives: click-drag threshold settings, sticky keys for modal operators, dwell select option <!-- req:blender-0784 -->
- [ ] Captions/transcripts for sequencer audio preview where media carries them <!-- req:blender-0785 -->
- [ ] Alt text / description fields on objects, materials, assets for assistive readout <!-- req:blender-0786 -->

## 23. Internationalisation (EN/CS/SK) <!-- req:blender-0787 -->

- [ ] All UI strings through i18next with EN source, CS and SK translations complete <!-- req:blender-0788 -->
- [ ] Operator names/descriptions, tooltips, menus, preferences translated <!-- req:blender-0789 -->
- [ ] Number/unit formatting per locale (decimal separator, metric/imperial, angle degrees/radians) <!-- req:blender-0790 -->
- [ ] Unit system: metric, imperial, none; length/area/volume/mass/time display units, unit scale <!-- req:blender-0791 -->
- [ ] Date/time and file-size formatting per locale in file browser and render stamp <!-- req:blender-0792 -->
- [ ] Keyboard layouts CS/SK: shortcuts follow physical keys with layout-aware labels <!-- req:blender-0793 -->
- [ ] Text object and sequencer text shaping for CS/SK diacritics with bundled fonts <!-- req:blender-0794 -->
- [ ] Translation completeness check in verify (missing-key report per locale) <!-- req:blender-0795 -->

## 24. Verification & Round-Trip Fidelity <!-- req:blender-0796 -->

- [ ] Fixture corpus: Blender-authored scenes covering every section above (mesh, sculpt, rig, animation, nodes, physics, grease pencil, sequencer, tracking) <!-- req:blender-0797 -->
- [ ] `.blend` round-trip harness: Blender → Dockflow → Blender, data-block diff report <!-- req:blender-0798 -->
- [ ] glTF/FBX/USD/Alembic round-trip harness with geometry/material/animation diff thresholds <!-- req:blender-0799 -->
- [ ] Render diff harness: reference scene renders vs Blender Eevee/Cycles within tolerance <!-- req:blender-0800 -->
- [ ] Operator test suite: each operator exercised headlessly against fixture scenes server-side <!-- req:blender-0801 -->
- [ ] Viewport interaction tests: orbit/select/transform/sculpt stroke via headless browser <!-- req:blender-0802 -->
- [ ] Performance regression scene with measured frame-time and evaluation-time (§21) <!-- req:blender-0803 -->
- [ ] Each box flipped only with a named verification (fixture/test/manual date) <!-- req:blender-0804 -->
- [ ] Regression run on every engine change (server-side test suite + parity counts in verify) <!-- req:blender-0805 -->
