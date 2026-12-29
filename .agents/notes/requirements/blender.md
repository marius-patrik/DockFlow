# Blender — Blender Parity Checklist

## Implemented requirements

Status: partial (PRD §5.18). Panel id `blender`, component
`packages/client/src/panels/BlenderPanel.tsx`. Blender parity checklist
[`blender.md`](blender.md) carries 731
compound boxes, flipping only when every clause in a box verifies;
parity work is deferred behind the client-working freeze.

### Purpose

A Blender-parity 3D editor inside the Dockflow shell: modelling,
sculpting, shading, animation, simulation and rendering for anyone,
with heavy evaluation on the server and the client as viewport and
controls.

### Behaviour

- WebGPU viewport with object and edit modes; server mesh operators;
  modifier and constraint stacks evaluated server-side.
- Curve, metaball, text, NURBS-surface, lattice, volume and
  point-cloud objects; sculpt and paint modes with a full brush
  system; UV unwrapping and editing.
- Shading and materials with a shader node graph, texture paint and
  baking, geometry nodes, particles and hair, rigid-body physics.
- Rigging and armature, animation (actions, F-curves, NLA, drivers,
  shape keys), grease pencil, motion tracking and masking, a video
  sequencer.
- Rendering and compositor settings with pass catalogues; scripting
  and add-ons through a sandboxed Python-subset interpreter.
- Tools live in the global toolbar, menus, keybindings and omnibar
  contributions; the panel body stays content-focused. The panel
  renders its own toolbar only when the global toolbar is unplaced.

### API / data

- tRPC router `blender` (`packages/server/src/blender.ts` plus the
  `packages/server/src/blender-*.ts` procedure modules), session-gated and
  owner-scoped; every procedure is auto-projected as an MCP tool, so
  agents drive the same operations as the UI.
- Scenes persist per account in Postgres (`blender_scenes`,
  `packages/client/src/db/tables/blender-scenes.ts`) with a localStorage mirror; the
  newer copy wins on sign-in.
- Mesh, modifier, physics and render evaluation runs server-side;
  the client sends edits and renders results.

### Configuration

- No dedicated `settings.yaml` section today; scene, workspace and
  tool state persist with the scene and per account.
- Shell-wide keys (density, motion, icon sizes, toolbar placement)
  apply to this panel like every other. A new key lands only with a
  live consumer in this panel — a setting that changes nothing is a
  bug.

### Invariants

- Server evaluation is authoritative: the viewport shows the
  evaluated result, never a client-side approximation presented as
  final.
- A parity box flips only on end-to-end verification of every clause.
- Panel failure stays inside its error boundary; corrupt saved
  layouts skip unknown panels instead of breaking the shell.
- Human and agent paths share procedures, permissions and
  confirmation gates.

### Verification

- `.dev/scripts/blender-smoke.ts` exercises procedures and MCP projection;
  unit tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console.
- UI changes carry screenshots; behaviour changes flip the matching
  requirements box in the same change.

### Links

- PRD §5.18: [`../../PRD.md`](../../PRD.md)
- Requirements: [`blender.md`](blender.md)
- Plan: [`../plans/blender-editor.md`](../plans/blender-editor.md)
  (slice plans alongside it: `blender-animation.md`,
  `blender-armature.md`, `blender-geometry-nodes.md`,
  `blender-grease-pencil.md`, `blender-particles.md`,
  `blender-physics.md`)
- Decisions: [`../decisions/0022-parity-checklists.md`](../decisions/0022-parity-checklists.md),
  [`../decisions/0017-server-processing-client-frontend.md`](../decisions/0017-server-processing-client-frontend.md),
  [`../decisions/0028-entire-app-api-as-mcp.md`](../decisions/0028-entire-app-api-as-mcp.md)

## Parity checklist

> **Status (2026-12-29): parity deferred.** Freeze until PLAN TODO is zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. `.agents/PLAN.md` is canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box below checked + verified.** Not "mostly works", not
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

## Architecture (maintainer rule)

- **Authoritative processing is server-side; the client is frontend only.**
  Scene state, history, dependency-graph evaluation, geometry kernels,
  simulation, baking, path tracing, compositing, tracking solves, and every
  import/export conversion execute on the server.
- **Client renders the viewport and captures input.** The client holds a
  renderable view model (evaluated geometry buffers, selection, gizmo and
  brush state), echoes transforms and brush strokes optimistically at frame
  rate, and reconciles with server diffs; the server result is the truth.
- **Latency strategy:** optimistic local echo for transforms, gizmos, modal
  operators and sculpt strokes; debounced/coalesced operator batches over
  websocket; streamed evaluated-geometry diffs for server-originated change
  (modifier re-evaluation, simulation frames, co-author edits). Full split,
  interaction tiers and measured latency (no budget gate): `.agents/notes/plans/blender-editor.md`.
- Corollaries: offline = queued operators replayed on reconnect (the client
  keeps a view model, the engine stays server-side); large scenes stream
  evaluated buffers per object/collection; render/simulation jobs run as
  cancellable server jobs with progress, frame streaming and resume.

## 1. File, Scenes & Data-Blocks

- [ ] New file from template: General, 2D Animation, Sculpting, VFX, Video Editing
- [ ] New file from custom startup template; save startup file
- [ ] Open `.blend` (current + older Blender versions, forward-compat warning)
- [ ] Open recent files list (pinned, remove, clear)
- [ ] Recover last session; recover auto-save; recover unsaved scene
- [ ] Save (in place); Save As; Save Copy; incremental save (numbered suffix)
- [ ] Auto-save toggle + interval; temporary-file location setting
- [ ] Compress file on save toggle; relative/absolute path remapping on save
- [ ] Load UI / load factory settings toggles on open
- [ ] Trusted-file prompt for .dev/scripts/drivers on open (auto-run Python gate)
- [ ] File metadata: author, title, description, keywords, licence fields
- [ ] Multiple scenes per file: add, duplicate (link data / full copy), delete, rename
- [ ] Scene switching; scene strip in sequencer references another scene
- [ ] View layers: add, duplicate, delete, rename, enable/disable per render
- [ ] View layer passes and overrides (§15)
- [ ] World data-block: add, duplicate, delete, rename, fake user (slice 26: all of it + set-active/purge-unused, multiple worlds per scene, mist settings; compound box stays open)
- [ ] Data-block model: objects, meshes, curves, materials, textures, images, actions, node trees, collections, armatures, cameras, lights, fonts, sounds, movie clips, masks, palettes, brushes, workspaces
- [ ] Data-block user count display; fake-user pin; orphan purge (recursive)
- [ ] Rename data-block everywhere (outliner, properties, search)
- [ ] Duplicate data-block with/without linked data (single-user copy)
- [ ] Append data-blocks from another file (objects, materials, node groups, actions, collections, worlds, scenes)
- [ ] Link data-blocks from another file (live reference, reload on change)
- [ ] Library override: make override of linked object/collection, edit overridden properties, reset, resync
- [ ] Proxy legacy files converted to library overrides on load
- [ ] Relocate / find missing files (textures, libraries, caches, fonts, sounds)
- [ ] Pack resources into file (textures, fonts, sounds); unpack with path options
- [ ] External data: make paths relative/absolute, report missing, pack/unpack all
- [ ] Asset browser: mark asset, catalogs (create, rename, move, delete), tags, description, author, licence
- [ ] Asset browser: drag asset into scene (append/link/override), asset shelf in viewport
- [ ] Asset libraries: local, per-account server library, shared library paths
- [ ] Pose library assets (§12); material/object/node-group assets
- [ ] Undo history panel: jump to step, undo/redo depth setting
- [ ] Global undo across modes; per-mode undo steps labelled with operator name
- [ ] Redo panel (adjust last operator) after every operator with properties
- [ ] Operator search (F3): run any operator by name with property defaults
- [ ] Info editor: operator log, copy operator as script call
- [ ] Splash screen: version, recent files, templates, release notes link
- [ ] Quit with unsaved-changes prompt; save-on-quit preference
- [ ] File browser editor: navigation, bookmarks, recent, system locations, thumbnails, sort, filter, search
- [ ] File browser: create/rename/delete folders and files, drag-drop import
- [ ] Image/movie/sound/font pickers reuse the file browser with type filters
- [ ] Drag-and-drop file onto viewport imports by type (blend append, image as plane/reference, mesh import)
- [ ] Clipboard: copy/paste objects between scenes and files (buffer paste)
- [ ] Copy/paste data-block references (material, modifier, constraint, node group)

### Import

- [ ] Import glTF 2.0 (`.gltf`/`.glb`): meshes, materials, textures, skinning, shape keys, animation, cameras, lights, collections
- [ ] Import FBX: meshes, armatures, animation, materials, shape keys, custom properties, axis/unit conversion
- [ ] Import OBJ: objects/groups, materials (`.mtl`), UVs, normals, vertex colours, axis options
- [ ] Import USD (`.usd`/`.usda`/`.usdc`/`.usdz`): prims, materials (UsdPreviewSurface), skinning, animation, cameras, lights, volumes, point clouds
- [ ] Import STL (binary + ASCII), unit/scale options
- [ ] Import Alembic (`.abc`): meshes, curves, point clouds, transforms, cache playback
- [ ] Import PLY: mesh, vertex colours, custom attributes
- [ ] Import Collada (`.dae`): meshes, armatures, animation, materials
- [ ] Import X3D, VRML, DXF, SVG-as-curves, Grease Pencil SVG
- [ ] Import BVH motion capture onto armature; import motion-capture marker data
- [ ] Import images as planes / reference / background / empty-image objects
- [ ] Import video as movie clip, plane, or sequencer strip by drop target
- [ ] Import OpenVDB (`.vdb`) volumes with grids and shader binding
- [ ] Import point clouds (PLY/USD/Alembic) with attributes
- [ ] Import options per format: scale, forward/up axis, split by object/material, merge vertices, smooth shading, import normals
- [ ] Import report: objects, materials, warnings, missing textures surfaced in UI

### Export

- [ ] Export glTF 2.0 (`.gltf`/`.glb`): selection/scene, modifiers applied or kept, materials, textures embedded/external, skinning, shape keys, animation (actions/NLA), cameras, lights, custom properties, Draco compression option
- [ ] Export FBX: axis/unit, smoothing, tangent space, armature + leaf bones, bake animation, shape keys, materials
- [ ] Export OBJ: selection, modifiers, UVs, normals, materials, vertex colours, axis options
- [ ] Export USD: prim hierarchy, materials, skinning, animation, cameras, lights, volumes, instanceable collections
- [ ] Export STL: selection, modifiers, scale, ASCII/binary
- [ ] Export Alembic: animated meshes/curves/point clouds, frame range, subdiv, UVs, attributes
- [ ] Export PLY, Collada, X3D, DXF, SVG (Grease Pencil / line art)
- [ ] Export `.blend` round-trip: open → save → reopen in Blender with scene intact (§24)
- [ ] Export selected / active collection / whole scene scope on every format
- [ ] Apply-modifiers, triangulate, and unit-scale options on every mesh export
- [ ] Export presets: save, load, delete per format; last-used options remembered
- [ ] Batch export: multiple objects/collections to separate files with naming pattern

## 2. Viewport, Navigation & Display

- [ ] Orbit (MMB drag), pan (Shift+MMB), dolly/zoom (wheel, Ctrl+MMB), roll
- [ ] Trackball vs turntable orbit style; orbit sensitivity; invert axes options
- [ ] View all (Home), view selected (Numpad .), view active camera (Numpad 0)
- [ ] Front/back/left/right/top/bottom orthographic views (Numpad 1/3/7 + Ctrl)
- [ ] Perspective/orthographic toggle (Numpad 5); local view (/) isolate selection
- [ ] Camera view: lock camera to view, camera passepartout, safe areas, composition guides
- [ ] Fly/walk navigation (Shift+`) with speed, gravity, collision options
- [ ] Zoom to mouse position; auto depth (pick depth under cursor); zoom border (Shift+B)
- [ ] Clip start/end, focal length, sensor fit viewport settings
- [ ] Navigation gizmo (axis ball): click axis, drag orbit, ortho/persp toggle
- [ ] Viewport shading modes: wireframe, solid, material preview, rendered (Z pie)
- [ ] Solid shading: studio lights, matcap, flat colour, random colour, texture, vertex colour, single colour
- [ ] Solid shading options: cavity (world/screen), shadow, depth of field preview, outline
- [ ] X-ray toggle (Alt+Z) with opacity; wireframe overlay opacity
- [ ] Overlays toggle (Shift+Alt+Z): grid, floor, axes, cursor, annotations, stats
- [ ] Grid: scale, subdivisions, adaptive fade, axis colours, unit display
- [ ] Overlays: object origins, relationship lines, motion paths, bones, wireframe, face orientation, normals, sharp edges, seams, creases, bevel weights, attribute text
- [ ] Statistics overlay: objects, vertices, edges, faces, triangles, memory
- [ ] 3D cursor: place (Shift+RMB / Shift+S), snap menu, cursor orientation/rotation
- [ ] Transform orientation gizmo display per mode; gizmo size/opacity settings
- [ ] Tool shelf (T): tools per mode with icons, active tool settings in titlebar row
- [ ] Sidebar (N): Item, Tool, View tabs; add-on tabs; numeric transform fields
- [ ] Header menus per editor/mode: View, Select, Add, Object/Mesh/…, with search
- [ ] Quad view (Ctrl+Alt+Q): four synced views, lock rotation options
- [ ] Multiple viewport editors with independent shading, view layer, local collections
- [ ] Local collections per viewport (visibility independent of scene)
- [ ] Viewport render image/animation (OpenGL/Eevee-equivalent preview render)
- [ ] Viewport annotations: draw notes in 3D, annotation layers, onion-skin style display
- [ ] Measure tool: ruler segments, angle, snap to geometry, annotate measurements
- [ ] Screenshot / render viewport region to image editor or file
- [ ] Fullscreen area toggle (Ctrl+Space); maximise area; focus mode
- [ ] Stereo 3D display modes (anaglyph, interlace, side-by-side) for camera view
- [ ] Viewport colour management matches render (§15): view transform, look, exposure
- [ ] Adaptive subdivision / simplify viewport display (§21)
- [ ] Depth picking accuracy: select through, occluded element dimming in edit mode
- [ ] Face-centre dots, vertex size, edge width display settings
- [ ] Theme colours for every viewport element (§19)

## 3. Object Mode

### Add & primitives

- [ ] Add mesh primitives: plane, cube, circle, UV sphere, ico sphere, cylinder, cone, torus, grid, monkey (Suzanne)
- [ ] Add curve, surface, metaball, text, armature, lattice, empty, image, light, camera, speaker, force field, collection instance, Grease Pencil (§5, §12, §14) — partial slice 7: curve presets (Bézier/circle/NURBS/poly) in Add menu; partial slice 11: Lattice in Add menu; partial slice 12: empty (8 display types)/light (4 types)/camera/speaker in Add menu; armature/image/force field/collection instance/Grease Pencil remain
- [ ] Primitive creation options in redo panel: segments, radius, depth, fill type, location, rotation, enter-edit-mode toggle
- [ ] Add objects at 3D cursor with cursor orientation option
- [ ] Add-ons' extra objects surface in the Add menu (§18)

### Selection

- [ ] Click select, shift-click extend, box select (B), circle select (C), lasso select
- [ ] Select all (A), deselect all (Alt+A), invert selection (Ctrl+I)
- [ ] Select by type, by collection, by material, by linked data, by trait (similar)
- [ ] Select active camera, select hierarchy (parent/children), select grouped (Shift+G)
- [ ] Active object concept: last selected highlighted, drives properties/modifiers
- [ ] Outliner selection sync both ways; box-select in outliner
- [ ] Selection stored per scene/view layer; selection sets via collections and vertex groups
- [ ] Hide selected (H), hide unselected (Shift+H), reveal all (Alt+H)
- [ ] Disable selection per object/collection (selectability toggle)
- [ ] Local view isolate with frame-selected on enter/exit

### Transforms

- [ ] Move (G), rotate (R), scale (S) modal operators with axis constraint (X/Y/Z, Shift+axis plane)
- [ ] Numeric input during modal transform (typed values, expressions, units)
- [ ] Precision mode (Shift), snap increment (Ctrl), snap + precision combined
- [ ] Trackball rotate (R R), resize per axis, scale cage tool
- [ ] Transform gizmos: move, rotate, scale, combined; gizmo orientation follows transform orientation
- [ ] Transform orientations: global, local, normal, gimbal, view, cursor, custom (create from selection, rename, delete)
- [ ] Pivot point: bounding-box centre, 3D cursor, individual origins, median point, active element
- [ ] Proportional editing in object mode: falloff types, radius wheel, connected only
- [ ] Snap: increment, vertex, edge, face, volume, edge centre, edge perpendicular, face project, face nearest
- [ ] Snap base: closest, centre, median, active; snap target rotation alignment; snap to self, peel objects
- [ ] Snap during gizmo drag, modal transform, knife, retopology tools
- [ ] Apply transform: location, rotation, scale, all; apply to delta transforms
- [ ] Delta transforms (location/rotation/scale offsets above base transform)
- [ ] Clear transform: location (Alt+G), rotation (Alt+R), scale (Alt+S), origin
- [ ] Mirror object (Ctrl+M + axis), interactive mirror tool
- [ ] Duplicate (Shift+D), linked duplicate (Alt+D) sharing data-block
- [ ] Delete (X) with confirm options; delete hierarchy
- [ ] Join objects (Ctrl+J), separate by material/loose parts/selection (edit mode P)
- [ ] Convert object type: mesh ↔ curve ↔ text ↔ metaball ↔ Grease Pencil, evaluated conversion — partial slice 7: curve→mesh evaluated conversion live
- [ ] Parent (Ctrl+P): object, armature deform, bone, bone relative, vertex, vertex triangle, curve deform, lattice deform, path constraint
- [ ] Clear parent (Alt+P): keep transform / clear transform / clear inverse
- [ ] Parent inverse matrix editing; make parent without inverse
- [ ] Track: damped track, track-to via constraint shortcuts (Ctrl+T)
- [ ] Copy transforms / copy attributes between objects (Ctrl+L link menu)
- [ ] Make single user: object, object + data, materials, animation
- [ ] Make local: linked data to local with selection scope
- [ ] Randomize transform operator with seed and per-axis ranges
- [ ] Align objects to each other / to view / to cursor; distribute along axis
- [ ] Visual transform to loc/rot/scale (bake evaluated transform into channels)
- [ ] Transform locks per channel (location/rotation/scale lock toggles)
- [ ] Rotation modes: XYZ/Euler orders, quaternion, axis-angle, with conversion preserving pose
- [ ] Object properties: name, type, transform, delta, relations, collections, instancing, visibility, viewport display, shading, ray visibility, line art, motion blur, custom properties
- [ ] Custom properties on every data-block: add, edit, type (float/int/bool/string/array), driver, copy to selected
- [ ] Object colour and viewport display type: textured, solid, wire, bounds (box/sphere/cone/cylinder/capsule)
- [ ] Show name, axis, wireframe, all edges, texture space, shadow, in-front toggles
- [ ] Ray visibility toggles: camera, diffuse, glossy, transmission, shadow, scatter
- [ ] Holdout and shadow-catcher flags (Cycles-equivalent, §15)
- [ ] Motion blur object settings: deforming, steps
- [ ] Pass index and cryptomatte object/material asset naming (§15)

### Origins & geometry placement

- [ ] Set origin: to geometry, to cursor, to centre of mass (surface/volume), origin to selection
- [ ] Move origin only (affect-only origins toggle) with snapping
- [ ] Affect-only parents / locations toggles during transform
- [ ] Geometry to origin, origin to geometry operators
- [ ] Texture space: auto, location/size editing, texture-space visualisation

### Collections & outliner

- [ ] Create collection (M move to collection, Shift+M link to collection)
- [ ] Nested collections; collection colour tags; rename, duplicate, delete (with/without objects)
- [ ] Collection visibility: viewport hide, render disable, exclude from view layer, holdout, indirect-only
- [ ] Collection instancing: add collection instance object, instance offset editing
- [ ] Outliner display modes: view layer, scenes, data API, orphan data, Blender file
- [ ] Outliner filters: object types, state (selected/active/hidden), search with exact/contains
- [ ] Outliner columns: restrict toggles (selectable, hide viewport, disable render), data-block icons
- [ ] Drag-drop reparenting and collection moves in outliner; sort alphabetically toggle
- [ ] Sync selection, auto-scroll to active, expand/collapse all
- [ ] Collection properties: line art usage, custom properties, override rules

### Instancing & duplication

- [ ] Instancing on vertices / faces of an object (instance display, scale by face)
- [ ] Collection instances with per-instance override of visibility
- [ ] Geometry-nodes instancing (§9) and particle instancing (§10) render identically
- [ ] Make instances real (convert to objects, keep hierarchy option)
- [ ] Duplicate linked shares mesh/material/animation data; edits propagate
- [ ] Alt+D instanced sculpt/model edits reflect across instances live
- [ ] Instance count and memory statistics in status bar

### Constraints (full list)

Slice 3 partial (2026-12-27, boxes stay unchecked until full behaviour
verifies): stack UI add/reorder/mute/influence, Copy Location/Rotation/
Scale/Transforms, Limit Location/Rotation/Scale, Damped Track.

- [ ] Constraint stack UI: add, reorder, copy to selected, mute, influence slider, expand/collapse
- [ ] Constraint spaces: world, local, local with parent, custom space object/bone
- [ ] Camera Solver constraint; Object Solver constraint; Follow Track constraint
- [ ] Copy Location; Copy Rotation; Copy Scale; Copy Transforms
- [ ] Limit Distance; Limit Location; Limit Rotation; Limit Scale (with soft limits, affect transform)
- [ ] Maintain Volume; Transformation (map range per channel); Transform Cache (Alembic/USD)
- [ ] Clamp To; Damped Track; Locked Track; Track To; Stretch To
- [ ] Inverse Kinematics (chain length, pole target/angle, iterations, stretch, rotation limits)
- [ ] Spline IK (chain scaling modes, XZ/Y scale, joint binding)
- [ ] Action constraint (action range mapped to target transform)
- [ ] Armature constraint (multi-bone weighted); Child Of (set/clear inverse)
- [ ] Floor (min/max, offset, sticky); Follow Path (offset, follow curve, forward/up axes)
- [ ] Pivot (pivot point object, rotation range); Shrinkwrap (surface modes, distance, cull)
- [ ] Constraint evaluation order with drivers and dependency graph (§13)
- [ ] Bake constraint result to keyframes (visual keying)

### Modifiers (full stack)

Slice 3 partial (2026-12-27, boxes stay unchecked until full behaviour
verifies): stack UI add/reorder/duplicate/mute/apply, Array, Mirror,
Subdivision (Catmull-Clark/Simple), Solidify, Simple Deform, Triangulate,
Smooth; evaluated viewport + glTF export.

- [ ] Modifier stack UI: add menu by category, reorder (drag/buttons), apply, apply as shape key, duplicate, copy to selected, move to first/last
- [ ] Per-modifier: show in viewport, show in render, show in edit mode, on-cage display, realtime toggle
- [ ] Modifier warnings surfaced (missing object, invalid vertex group) with fix hints
- [ ] Generate — Array (count, offset object/relative/constant, fit length/curve, merge, UV offset, caps)
- [ ] Generate — Bevel (width modes, segments, profile, angle/weight/vertex-group limits, miter, shading)
- [ ] Generate — Boolean (exact/fast solver, union/difference/intersect, operand object/collection, self-intersection, hole tolerant)
- [ ] Generate — Build (frame start/length, randomize, reverse)
- [ ] Generate — Decimate (collapse, un-subdivide, planar modes; ratio, angle, symmetry, vertex groups)
- [ ] Generate — Edge Split (angle, sharp edges)
- [ ] Generate — Geometry Nodes (node group picker, exposed inputs, bake panel §9)
- [ ] Generate — Mask (vertex group / armature mode, invert)
- [ ] Generate — Mirror (axes, bisect, flip, mirror object, clipping, merge, UV mirror/flip)
- [ ] Generate — Multiresolution (subdivide simple/catmull-clark/linear, sculpt levels, render level, reshape, apply base)
- [ ] Generate — Remesh (blocks/smooth/sharp/voxel modes, octree depth, voxel size, adaptivity)
- [ ] Generate — Screw (axis, angle, steps, render steps, screw offset, merge, smooth shading)
- [ ] Generate — Skin (branch smoothing, symmetry, mark root/loose, radii editing)
- [ ] Generate — Solidify (thickness, offset, rim, crease, material offset, vertex groups, complex mode)
- [ ] Generate — Subdivision Surface (catmull-clark/simple, levels viewport/render, optimal display, creases, quality, UV smooth)
- [ ] Generate — Triangulate (quad/ngon methods, minimum vertices)
- [ ] Generate — Volume to Mesh (density threshold, adaptivity, smooth shading)
- [ ] Generate — Weld (distance, vertex-group mode, connected/all)
- [ ] Generate — Wireframe (thickness, offset, crease, material offset, boundary, replace original)
- [ ] Deform — Armature (object, vertex groups / bone envelopes, preserve volume)
- [ ] Deform — Cast (sphere/cylinder/cuboid, factor, radius, size, vertex group)
- [ ] Deform — Corrective Smooth (factor, iterations, scale, only smooth, bind)
- [ ] Deform — Curve (curve object, deformation axis, vertex group)
- [ ] Deform — Displace (texture, direction, strength, midlevel, vertex group, UV/local coords)
- [ ] Deform — Hook (object/bone, falloff, vertex group, reset/recenter, bind)
- [ ] Deform — Laplacian Deform (anchors vertex group, iterations, bind)
- [ ] Deform — Lattice (lattice object, strength, vertex group) — partial slice 11: lattice object + strength live (both evaluated transforms, viewport/evaluated/apply/glTF); vertex group remains (no vertex groups in the model yet)
- [ ] Deform — Mesh Deform (cage object, precision, bind, dynamic)
- [ ] Deform — Shrinkwrap (nearest surface/project/target normal modes, offset, cull, auxiliary target)
- [ ] Deform — Simple Deform (twist/bend/taper/stretch, axis, limits, origin object)
- [ ] Deform — Smooth (factor, iterations, axis locks, vertex group)
- [ ] Deform — Smooth by Angle (angle, keep sharp edges; replaces auto-smooth)
- [ ] Deform — Surface Deform (target, falloff, bind, sparse bind)
- [ ] Deform — Warp (from/to objects, falloff curve, texture)
- [ ] Deform — Wave (speed, height, width, narrowness, start position, lifetime, damping, falloff)
- [ ] Modify — Data Transfer (vertex/edge/loop/polygon data, mapping modes, layers, mix)
- [ ] Modify — Mesh Cache (Alembic/MDD/PC2, factor, frame, deform mode, axis mapping)
- [ ] Modify — Normal Edit (radial/directional, target object, mix, vertex group)
- [ ] Modify — Weighted Normal (weighting mode, threshold, keep sharp, face influence)
- [ ] Modify — UV Project (projectors, aspect, scale, image override)
- [ ] Modify — UV Warp (from/to objects, axis, offset, centre)
- [ ] Modify — Vertex Weight Edit (falloff curve, add/remove thresholds, mask group/texture)
- [ ] Modify — Vertex Weight Mix (mix mode/set, vertex set A/B, mask)
- [ ] Modify — Vertex Weight Proximity (target object/geometry, distances, falloff)
- [ ] Physics — Cloth, Collision, Dynamic Paint, Explode, Fluid, Ocean, Particle Instance, Particle System, Soft Body (§11)
- [ ] Modifier evaluation: dependency ordering, animated properties, drivers on modifier inputs
- [ ] Apply modifier with shape keys present (warning + apply-as-shape-key path)
- [ ] Modifier presets per type (save/load common setups)

## 4. Mesh Modelling (Edit Mode)

Slice 2 partial (2026-12-27, boxes stay unchecked until full behaviour
verifies): edit-mode toggle (Tab), vertex/edge/face select (1/2/3,
shift-add, select all/none), extrude region + individual, inset,
subdivide, poke, triangulate, bridge faces, delete faces/vertices,
flip + recalculate normals, merge by distance, proportional vertex
transform with falloffs, smooth vertices, mirror operator, shade
smooth/flat, statistics (verts/edges/faces/area/volume/non-manifold).
Operators run server-side (`blender.meshOperator`, MCP-exposed) over
the editable mesh model; smoke-verified in `.dev/scripts/blender-smoke.ts`.

### Modes & selection

- [ ] Edit mode toggle (Tab) per object type; multi-object editing
- [ ] Vertex / edge / face select modes (1/2/3), shift-click combine modes
- [ ] Box, circle, lasso select in edit mode; select through (x-ray selection)
- [ ] Select all/none/invert; checker deselect; random select with seed
- [ ] Select loop (Alt+click), ring (Ctrl+Alt+click), loop inner region, boundary loop
- [ ] Select linked (L), linked flat faces, shortest path (Ctrl+click) with face stepping
- [ ] Select similar (Shift+G): normal, area, perimeter, material, seam, sharp, crease, bevel weight, vertex group, polygon sides, coplanar, flat/smooth
- [ ] Select by trait: non-manifold, interior faces, loose geometry, faces by sides, poles by count, ungrouped vertices
- [ ] Select more/less (Ctrl+Numpad +/−), next/previous active element
- [ ] Grow/shrink selection along topology; select sharp edges by angle
- [ ] Hide/reveal selection in edit mode (H / Shift+H / Alt+H)
- [ ] Vertex groups: assign, remove, select, deselect, weight field, lock, sort, mirror, copy, clean, limit total, normalize
- [ ] Face maps / face sets on mesh data; attributes list with domain/type editing
- [ ] Custom attributes: float, int, bool, vector, colour, string; rename, convert domain, duplicate, delete
- [ ] Colour attributes (vertex colours): layers, active render layer, paint mode (§6)
- [ ] UV map layers list in mesh data (§7); shape keys list (§13)

### Create & extrude family

- [ ] Extrude region (E), extrude manifold, extrude along normals (Alt+E menu)
- [ ] Extrude individual faces; extrude to cursor (Ctrl+RMB click-extrude)
- [ ] Inset faces (I): individual, outset, depth, thickness, boundary, offset even/relative
- [ ] Bevel (Ctrl+B): width, segments, profile shape, clamp overlap, loop slide, miter types, vertex bevel (Ctrl+Shift+B) — partial slices 4–5: edge + vertex bevel width/segments/profile/clamp server operators + Ctrl+B/Ctrl+Shift+B, modal drag + loop slide + miter types remain
- [ ] Loop cut and slide (Ctrl+R): cuts count, smoothness, falloff, even, flipped — partial slices 4–5: ring walk, cuts count, slide factor, smoothness, even, flipped + Ctrl+R, falloff type + modal drag remain
- [ ] Offset edge loop (Ctrl+Shift+R); edge loop from selection
- [ ] Knife tool (K): cut through, angle constrain, snap to midpoint/vertices, axis cut, measure display, occlude toggle — partial slice 6: view-ribbon server operator + panel click path (K, Enter/Esc/Backspace, overlay, measure), occlusion depth test / cut-through, midpoint+vertex snap, axis cut, 15° angle constrain; live drag preview + per-segment angle display remain
- [ ] Knife project from view using another object silhouette
- [ ] Bisect tool: plane cut, fill, clear inner/outer, axis align — partial slice 5: arbitrary-plane server operator (fill caps from chained intersection loops, clear inner/outer) + panel axis/offset/clear controls, modal plane placement + panel fill toggle remain
- [ ] Poly build tool: create/extend quad strip, delete, dissolve, tweak vertices
- [ ] Spin tool: angle, steps, centre, axis, duplicate mode
- [ ] Screw operator (edit mode) with axis and steps
- [ ] Bridge edge loops: cuts, twist, smoothness, profile factor/shape
- [ ] Grid fill; fill (F) ngon; beauty fill; fill holes; triangulate (Ctrl+T); tris to quads (Alt+J)
- [ ] Poke faces; fan fill; subdivide (cuts, smoothness, quad corner type, fractal, along normal)
- [ ] Un-subdivide iterations; decimate selection; wireframe operator on selection
- [ ] Solidify operator on selection; inset + extrude combined workflows via redo panel

### Transform & deform tools

- [ ] Move/rotate/scale in edit mode with orientations, pivot points, numeric input (§3)
- [ ] Proportional editing: smooth, sphere, root, inverse square, sharp, linear, constant falloffs; radius; connected only; projected from view
- [ ] Edge slide (G G): even, flipped, clamp; vertex slide; edge crease slide
- [ ] Shrink/fatten (Alt+S) along normals, offset even; push/pull; shear; to sphere; randomize vertices
- [ ] Smooth vertices (factor, repeat, axis locks); laplacian smooth operator
- [ ] Mirror editing (X/Y/Z symmetry toggles) with topology mirror and clipping
- [ ] Symmetrize operator: direction, threshold; snap to symmetry
- [ ] Rip (V), rip fill (Alt+V), rip edge; split (Y), split edges/verts/faces by selection
- [ ] Merge (M): at centre, at cursor, collapse, by distance (threshold, unselected)
- [ ] Separate (P): by selection, by material, by loose parts
- [ ] Delete (X): vertices, edges, faces, only edges/faces, dissolve variants
- [ ] Dissolve vertices/edges/faces with angle limit; limited dissolve; degenerate dissolve
- [ ] Collapse edges/faces; edge rotate (Ctrl+E menu); edge flip for triangulation
- [ ] Make edge/face (F) from vertices/edges; make face from edge ring
- [ ] Sort elements by view axis / cursor distance / material / selected first
- [ ] Transform tools shelf: annotate, measure, add cube/cone/cylinder/UV sphere/ico sphere interactively
- [ ] Bend tool (Shift+W), shear tool, sphere tool, randomize tool in toolbar
- [ ] Cursor-relative transform tools: transform to cursor, align to cursor rotation

### Normals, shading & mesh data

- [ ] Recalculate normals outside/inside (Shift+N); flip normals (Alt+N menu)
- [ ] Set normals from faces; average normals (face area / corner angle); point normals to target
- [ ] Split normals: mark sharp (auto-smooth replacement), clear sharp, custom split normals add/clear
- [ ] Shade smooth / shade flat per object and per face selection
- [ ] Mark seam, clear seam; mark sharp; mark crease + crease value (Shift+E); bevel weight per edge/vertex
- [ ] Freestyle edge/face marks; edge data copy between elements
- [ ] Mesh analysis overlays: distortion, thickness, intersect, degenerate, sharp, overhang with ranges
- [ ] Statistics: selected/total verts, edges, faces, tris, ngons, area, volume
- [ ] Clean up: merge by distance, delete loose, degenerate dissolve, split non-planar, split concave
- [ ] Validate mesh data operator with error report (for imported/corrupt meshes)
- [ ] Apply base shape / shape-key editing in edit mode (§13)
- [ ] Edit-mode undo steps per operator; redo panel adjusts last operator
- [ ] Proportional + snap + mirror compose during every modal tool

## 5. Curves, Surfaces, Metaballs, Text & Volumes

### Curves

- [ ] Bézier curve add: control points, handle types (free, aligned, vector, auto), handle length/angle editing — partial slice 7: presets + handle types + point move/radius/tilt in sidebar; viewport handle dragging remains
- [ ] NURBS curve: order, endpoints, resolution, weights, cyclic, knot modes — partial slice 7: order/endpoint/weights/cyclic/resolution evaluated server-side; knot modes remain
- [ ] Poly spline curves; spline types convertible per spline — partial slice 7: poly splines + per-spline type conversion live
- [ ] Curve edit tools: extrude, subdivide, switch direction, make cyclic, separate, duplicate, delete segment — partial slice 7: extrude point/subdivide/switch direction/toggle cyclic/delete point live; separate/duplicate/delete segment remain
- [ ] Tilt (Ctrl+T), radius (Alt+S), mean radius/tilt clear; twist methods (minimum, tangent, Z-up) — partial slice 7: per-point radius/tilt fields + minimum/Z-up twist; modal Ctrl+T/Alt+S + tangent method remain
- [ ] Bevel depth/profile object, taper object, fill caps, bevel resolution — partial slice 7: bevel depth/resolution + fill caps live; profile/taper objects remain
- [ ] Extrude depth, offset, fill mode (full/back/front/none), resolution U/V — partial slice 7: extrude depth on cyclic splines + resolution U live; offset/fill modes/resolution V remain
- [ ] Curve deform follow path with radius/offset animation (§13)
- [ ] Convert curve to mesh with evaluated resolution; mesh to curve — partial slice 7: curve→mesh at evaluated resolution live; mesh→curve remains
- [ ] Draw curve tool (freehand Bézier/NURBS/poly with error threshold, refit)
- [ ] Curve pen tool: click-place points, drag handles, close spline
- [ ] Hair curves object: sculpt-brush grooming (§10), curve attributes (radius, UV)
- [ ] Curve attributes in geometry nodes and spreadsheet (§9)

### Surfaces, metaballs, text, lattice, empties

- [ ] NURBS surface: U/V order, resolution, cyclic, endpoint, weights, convert to mesh — partial slice 10: tensor-product rational B-spline net with U/V order/resolution/cyclic/endpoint/weights, patch/cylinder/sphere/torus presets, extrude/subdivide/switch/transpose/delete operators, convert-to-mesh + glTF, control-cage overlay live; viewport point dragging + bevel/extrude depth remain
- [ ] Metaball elements: ball, capsule, plane, ellipsoid, cube; stiffness, resolution, threshold, negative influence — partial slice 8: all five element types + stiffness/threshold/viewport+render resolution/negative live (implicit field, marching-tetrahedra polygonisation server-side, analytic-volume verified); element edit-mode viewport dragging remains
- [ ] Metaball family sharing, convert to mesh, wire/bounds display — partial slice 8: name-prefix family sharing with basis-owned threshold/resolution/display, convert-to-mesh on the basis, wire + bounds display and non-basis element helpers live; non-basis object rotation does not reorient element cores
- [ ] Text object: body editing in viewport, font picker (server font list), size, shear, character spacing/word/line — partial slice 9: body editing in sidebar (viewport edit mode remains), server font picker, size/shear/spacing factors live
- [ ] Text: bold/italic/underline materials per character range, alignment, text boxes (multiple, overflow) — partial slice 9: whole-object bold/italic font styles, align X (incl. justify)/Y, single text-box wrap live; per-range materials, multiple boxes + overflow remain
- [ ] Text: extrude, bevel, offset, resolution, fill mode, character info panel — partial slice 9: extrude/bevel depth+resolution/offset/resolution/fill mode live (hole-aware triangulation, analytic volume verified); character info panel remains
- [ ] Text on curve (follow curve), text to mesh/curve conversion, special character insert — partial slice 9: follow-curve bend, convert to mesh + to curve, special-character insert live; follow-curve uses curve position offset only (parent/constraint transform remains)
- [ ] Lattice object: U/V/W resolution, interpolation types, edit points, outside flag — partial slice 11: U/V/W resolution grid (shape-preserving resample), per-axis linear/cardinal/B-spline interpolation, outside flag with extrapolation, point editing in sidebar + mirror/reset operators, cage viewport live; edit-mode viewport point dragging remains
- [ ] Empty display types: plain axes, arrows, single arrow, circle, cube, sphere, cone, image — partial slice 12: all eight display types with display size, helper geometry + image billboard live; image asset assignment is via MCP/import (no file picker yet)
- [ ] Empty image: transparency, offset, depth (front/back), show in ortho/persp/side views — partial slice 12: opacity/offset/depth (front renders on top, back behind) + ortho/persp/side flags stored and editable; viewport is perspective-only so ortho/side gating is not yet exercised
- [ ] Speaker object: sound data, volume, pitch, distance attenuation, cone — partial slice 12: volume/pitch/mute, inverse/linear/exponential distance models, cone inner/outer + outer volume, gain readout + cone helper live; sound playback/animation remains
- [ ] Light objects (§8): point, sun, spot, area with size/shape/power/colour/shadow settings — partial slice 12: all four types with power/colour/radius/area shape+size/spot size+blend/shadow flag+radius/cutoff/specular, illuminance readout, real viewport lights, KHR_lights_punctual export (area in extras); shadow mapping + node-based light shading remain
- [ ] Camera object: focal length, sensor, shift, clip, depth of field, passepartout, background images — partial slice 12: perspective/orthographic, focal/sensor+fit/shift/clip/ortho scale, DOF focus/f-stop/blades, passepartout alpha, safe-area flag, background image list, frustum helper + FOV readout + glTF lens export live; camera view rendering/passepartout overlay remains
- [ ] Volume object: OpenVDB grids, density, step rate, clipping, shader binding (§8, §15) — partial slice 13: dense named float/vector/colour grids (density/temperature presets, grid operators, resampling), density clipping, step rate, threshold volume-to-mesh, slice display, Principled Volume shader binding live; OpenVDB file import/export + true volumetric rendering remain
- [ ] Point cloud object: attributes, radius, material, geometry-nodes source — partial slice 13: radius/colour points + typed attribute columns, distribution presets + seeded scatter, attribute operators, convert-to-mesh, glTF POINTS export live; material shading + geometry-nodes source/sink remain

## 6. Sculpting & Painting

### Sculpt mode

- [ ] Sculpt mode entry with multires/dyntopo/remesh status in header — partial slice 15: Sculpt mode in the panel mode menu + SculptProperties sidebar (brush/mask/face-set/filter/remesh + multires level/preview/render/type/vertex-count readout); header status remains
- [ ] Brushes: Draw, Draw Sharp, Clay, Clay Strips, Layer, Inflate/Deflate, Blob, Crease, Smooth, Flatten/Contrast, Fill/Deepen, Scrape, Multiplane Scrape, Pinch/Magnify, Grab, Elastic Deform, Snake Hook, Thumb, Pose, Nudge, Rotate, Slide Relax, Boundary, Cloth, Mask, Face Set Edit, Draw Face Sets, Simplify, Topology, Plane, Trim (box/lasso/line), Project Line — partial slice 14: Draw/Draw Sharp/Clay/Clay Strips/Layer/Inflate/Blob/Crease/Smooth/Flatten/Fill/Scrape/Pinch/Grab/Snake Hook/Thumb/Nudge/Rotate/Slide Relax/Mask/Face Set + sculpt paint live server-side; partial slice 16: Elastic Deform/Pose (rotate/scale/squash, segments)/Boundary/Cloth/Multiplane Scrape brushes + Trim box/plane + Project Line operators live; simplify (short-edge collapse in radius), topology (per-dab dyntopo split) and plane (hard plane pull) brushes live slice 18 — 30 brushes total
- [ ] Brush settings: radius (F), strength (Shift+F), autosmooth, plane offset, normal radius, hardness, spacing, jitter, stroke method (space, airbrush, anchored, line, curve) — partial slice 14: radius/strength/autosmooth/plane offset/spacing (space stroke resample) + pressure live; partial slice 18: airbrush (timed dabs) / anchored (drag-scaled single dab) / line / curve (Catmull-Rom) stroke methods, seeded jitter, hardness, pressure strength/radius toggles live; F/Shift+F modal sizing (mouse adjust, click confirm, Esc restore) + normal radius (averaged dab normal) live slice 19
- [ ] Falloff curve editor + presets; texture-masked brushes (image/procedural, stencil, tiled, 3D) — partial slice 14: smooth/sharp/root/linear/constant presets + custom curve values in the brush contract; falloff curve editor UI (draggable points + presets) + texture-masked brushes live slice 19: procedural checker/stripes/rings/noise + uploaded image, tiled/stencil/3D mapping, rotation/offset/strength/invert, server-side for sculpt + paint
- [ ] Stroke smoothing (lazy mouse), stabilizer, pressure sensitivity (radius/strength curves) — partial slice 18: lazy-mouse lag radius + pressure strength/radius toggles live server-side; stabilizer (exponential lag, exact endpoint) + pressure response curve editor live slice 19
- [ ] Symmetry: mirror X/Y/Z, radial symmetry count, tile symmetry offsets, symmetry lock per axis — partial slices 14+16: mirror X/Y/Z + radial copies around an axis + tile ±spacing per axis live, composing; symmetry lock per axis live slice 18 (vertices clamp at the locked plane)
- [ ] Masking: paint mask, box/lasso mask, mask by cavity/normal/face sets/vertex colour, invert, clear, blur, sharpen, expand/contract, slice by mask — partial slice 14: paint/erase mask brush (protects displacement, darkens viewport), invert/clear/blur/sharpen/expand/contract operators live; partial slice 16: mask by cavity/normal/face sets/vertex colour + slice by mask live; box + lasso mask live slice 18 (Alt-drag lasso in viewport with mask brush, region operators over MCP)
- [ ] Face sets: draw, assign from visible/materials/normals/UV seams/sharp edges, expand, hide, auto-hide, randomize colours, face-set boundary smoothing — partial slice 14: draw face-set brush, assign by normals, seeded random sets, expand/shrink, tinted viewport live; hide other face sets (auto-hide), assign by sharp edges (dihedral flood fill) and face-set boundary smoothing live slice 18; assign from materials/UV seams + randomize colours remain
- [ ] Hide by box/lasso/face set; invert hidden; show all — partial slice 16: hide by face set/box, invert hidden, show all live (hiddenFaces, viewport skips); lasso hide live slice 18 (Alt-drag lasso in viewport)
- [ ] Dyntopo: constant/detail-size/brush-detail modes, detail flood fill, simplify brush, preserve UVs/sharp edges settings — partial slice 14: detail flood (split long edges in range, triangulating, mask/colour interpolated, face sets carried) via sculptRemesh dyntopo; per-dab dyntopo split (topology brush) + short-edge collapse (simplify brush) live slice 18; constant/detail-size/brush-detail modes + preserve UVs/sharp settings remain
- [ ] Multiresolution sculpting: levels, sculpt at level, propagate to higher/lower, reshape, rebuild subdivisions — partial slice 15: Catmull-Clark + simple subdivision levels (≤6, 200k vertex cap) stored on the mesh with per-level mask/paint/face-sets interpolated/carried, sculpt/preview/render level selection, sculpt edits propagate to higher levels preserving displacement, reshape + apply-base propagate to lower/base, delete higher/lower, unsubdivide + rebuild subdivisions from the bare top level, `blender.sculptMultires` auto-MCP + panel section; preview level is stored (viewport renders the sculpt level), render level stored for the render pipeline, reshape-from-other-object remains
- [ ] Voxel remesh (Ctrl+R): voxel size (R picker), adaptivity, fix poles, preserve volume/paint/masks/face sets — partial slice 14: voxel size occupancy remesh to manifold welded quads (analytic cube volume verified); adaptivity/fix-poles/attribute preservation remain
- [ ] Quadriflow remesh: target faces, symmetry, preserve sharp/paint/mesh boundary, seed
- [ ] Sculpt filters: smooth, inflate, scale, random, relax, surface smooth, sharpen, enhance details, erase displacement, cloth filter modes — partial slice 14: smooth/inflate/scale/seeded random/relax/surface smooth/sharpen/enhance details/erase displacement live (mask-protected); partial slice 16: cloth filter (mass/damping/gravity, mask pins) live
- [ ] Cloth brush/filter simulation settings: mass, damping, gravity, collision with sculpt object — partial slice 16: mass/damping/gravity on cloth brush + filter live; self-collision remains
- [ ] Pose brush: IK segments, origin, scale/rotate/squash modes, connected topology falloff — partial slice 16: segment-quantised falloff, dab origin, rotate/scale/squash live; connected-topology falloff remains
- [ ] Trim tools boolean-cut the mesh; project line cuts silhouette — partial slice 16: trim box/plane + project-line topology cuts with compaction live; boolean capping remains
- [ ] Sculpt paint (colour attribute painting): brushes, blend modes, smear, blur, fill, gradient — partial slice 14: paint brush over per-vertex colour attribute, rendered as vertex colours; partial slice 17: blend modes (mix/add/subtract/multiply/screen/darken/lighten/difference) + smear/blur/fill/gradient tools live in the shared paint engine (vertex paint mode); sculpt-mode brush list entry for the new tools remains
- [ ] Vertex paint mode: brushes, palette, weight/colour sampling, dirty vertex colours, vertex-colour from material — partial slice 17: Vertex Paint mode in the panel mode menu, draw/blur/smear/fill/gradient tools with blend modes + falloff/symmetry over the sculpt colour attribute, colour palette swatches (default + per-mesh palettes), eyedropper sampling via `blender.paintSample`, dirty vertex colours (cavity shading + blur), vertex-colour from material, smooth/invert/clear operators, PaintProperties sidebar; face-corner colour domain + paint mask selection remain
- [ ] Weight paint mode: brushes, gradient, blur, smear, sample weight, normalize, lock groups (§12) — partial slice 17: Weight Paint mode with weight-ramp viewport (blue→red), vertex groups on the mesh (add/remove/rename/duplicate/lock/active, .001 unique naming), draw/blur/smear/fill/gradient weight tools, auto-normalize + normalize all/group, invert/clean/limit-total/smooth/mirror (.L↔.R)/assign/remove operators, locked groups refuse paint; armature pose-mode interaction (§12) remains
- [ ] Texture paint mode (§8): 2D/3D painting, stencil, clone, fill, smear, blur, mask layers
- [ ] Paint palettes: colour palette data-blocks, gradient palette, brush asset shelf — partial slice 17: per-mesh colour palettes (stored in paint data, swatches in PaintProperties, default palette fallback) + gradient palette interpolation engine; brush asset shelf live slice 19; palette data-block sharing across objects remains
- [ ] Brush assets: save/load brush presets, asset browser integration, per-mode brush sets — partial slice 19: built-in starters + per-mode (sculpt/vertex/weight) user assets persisted in the scene document, shelf in sculpt/paint properties (apply/save/delete, built-in save copies), `blender.brushAsset*` auto-MCP; asset-browser integration remains
- [ ] Undo per stroke; stroke replay determinism for verification — partial slice 14: strokes are deterministic (seeded random filter, spacing resample) and replayable via MCP; per-stroke undo stack remains
- [ ] Sculpt performance: partial redraw, threaded brush evaluation server-side, stroke coalescing

### Retopology

- [ ] Retopology workflow: snap to surface (face project, nearest), shrinkwrap modifier target
- [ ] Poly build / draw quad strip over sculpt with auto-merge and symmetry
- [ ] Retopo overlays: in-front display, wireframe on sculpt, face orientation check
- [ ] Loop tools: bridge, circle, curve, flatten, relax, space, stretch, GStretch-style surface draw
- [ ] Relax/space/equalize operators for edge flow; slide with even spacing
- [ ] BSurface-style grease-pencil stroke to surface conversion
- [ ] Check topology: poles count, ngon/tris highlight, non-manifold report, symmetry deviation
- [ ] Transfer detail: multires reshape from retopo mesh, shrinkwrap + subdiv stack preset
- [ ] Bake high-to-low poly maps (§8) from retopo pair

## 7. UV Unwrapping & Editing

- [ ] UV editor space: image display, UV overlay, sync selection toggle — partial slice 20: UV section in the 3D Model sidebar with island canvas (per-island colours, click selects island, pinned corners marked), map list, unwrap/seam/edit operators, statistics readout; image display + sync selection remain
- [ ] Unwrap (angle/conformal methods), smart UV project, lightmap pack, follow active quads, cube/cylinder/sphere projection, project from view (bounds/camera) — partial slice 20: seam-island rigid unfolding (angle-preserving per face), smart UV project (normal-angle clusters), lightmap pack, follow active quads grid walk, cube/cylinder/sphere projection, project from view (axis bounds) live server-side; conformal/ABF solver + camera-view projection remain
- [ ] Mark/clear seams; seam from sharp edges / islands / UV borders — partial slice 20: mark/clear/clear-all by edge list over MCP, seams from sharp edges (angle limit) and from UV islands live; edit-mode edge marking UI remains
- [ ] UV select modes: vertex, edge, face, island; sticky selection modes; pin/unpin — partial slice 20: island selection on the canvas + pin/unpin (all or per island, respected by minimize stretch); vertex/edge/face select modes remain
- [ ] Transform UVs: move/rotate/scale, proportional editing, snap to pixels/vertices/grid — partial slice 20: transform operator (move/rotate/scale per island or map) + snap to pixels/grid live; proportional editing + snap to vertices remain
- [ ] Pack islands: margin, rotate, scale, shape method (bounding box/concave), UDIM aware — partial slice 20: shelf pack with margin, optional 90° rotation, scale-to-fit and UDIM tile offset live; concave shape packing remains
- [ ] Average island scale; minimize stretch (iterations, blend); straighten UVs — partial slice 20: average island scale (texel-density equalisation) + minimize stretch (iterations/blend, pinned-aware) live; straighten remains
- [ ] Align UVs (X/Y, auto), weld, stitch (limit, midpoint), merge by distance — partial slice 20: align X/Y/auto, weld by distance and stitch (same-vertex averaging) live; stitch limit/midpoint modes remain
- [ ] Copy/paste UVs; mirror UVs; rotate/flip islands; sort elements — partial slice 20: copy UV map to active, mirror X/Y, flip X/Y, rotate 90° and sort islands live; per-element copy/paste remains
- [ ] UV sculpt brushes: grab, pinch, relax with island constraints
- [ ] UDIM tiles: add tile, tile grid display, image tile naming, pack per tile — partial slice 20: pack into a UDIM tile offset (1001-based) live; tile management/display/naming remain
- [ ] UV test grid / colour grid image generation; export UV layout (SVG/PNG/EPS) — partial slice 20: test grid + colour grid SVG generation and UV layout SVG export live (`blender.uvLayout`, sidebar download); PNG/EPS remain
- [ ] Multiple UV maps per mesh; active render UV; UV map rename/delete — partial slice 20: multiple named UV maps with add/duplicate/rename/remove/copy-to-active, active + render map (glTF TEXCOORD_0 from render map) live
- [ ] Texture-space and generated coordinates fallback when UVs are absent — partial slice 20: generated coordinates (bounding-box normalised) via `blender.uvStatistics`; texture-space transform remains
- [ ] Distortion overlay (angle/area stretch colours) in UV editor and viewport — partial slice 20: distortion statistics (mean/max area ratio, mean angle error, texel density range) computed server-side + readout; colour overlay remains
- [ ] UV seams preserved through modifiers (mirror UV flip, array UV offset, subdiv UV smooth)

## 8. Shading, Materials, Textures & Baking

### Materials & shader editor

- [ ] Material slots per object/data: add, remove, assign to faces, select by material, copy/link material (slice 21: slots + link flag, add/remove/move with face remap, assign all/selected faces, select by material, copy/link slots from object, make-single-user, fake user, purge unused — compound box stays open)
- [ ] Material properties: blend/shadow mode (Eevee-equivalent), backface culling, transparent shadow, pass index, line-art alpha (slice 21: all stored + editable, blend/backface drive viewport + glTF)
- [ ] Shader editor space: node add menu with search, drag links, reroute, frame, group in/out, mute, preview thumbnail (slice 22: searchable add menu, link pickers per socket, reroute/frame nodes, mute/duplicate/delete, evaluated UV preview thumbnail + readout in Material properties; slice 25: group in/out nodes + instances in the same editor; canvas drag-links remain)
- [ ] Node editor shared machinery: box/lasso select, duplicate linked, join, swap links, cut links, align/distribute, auto-offset on insert (slice 22: duplicate, unlink, auto-layout by depth, cycle/type-validated links; canvas selection machinery remains)
- [ ] Principled BSDF full inputs (slice 21: full input set as data, sidebar-editable, viewport physical material + glTF KHR mapping; node-driven sockets live since slice 22): base colour, metallic, roughness, IOR, alpha, normal, weight, diffuse roughness, subsurface (weight/radius/scale/anisotropy/IOR), specular IOR level/tint, anisotropic (rotation), transmission weight, coat (weight/roughness/IOR/tint/normal), sheen (weight/roughness/tint), emission colour/strength, thin film (thickness/IOR)
- [ ] Shader nodes: Diffuse, Glossy, Glass, Refraction, Transparent, Translucent, Emission, Holdout, Mix Shader, Add Shader, Toon, Velvet, Sheen, Hair (principled hair), Volume Absorption, Volume Scatter, Principled Volume (slice 22: all in catalogue + evaluated to closure parameters; mix/add blend closures)
- [ ] Input nodes: Attribute, Camera Data, Fresnel, Geometry, Hair Info, Layer Weight, Light Path, Object Info, Particle Info, Tangent, Texture Coordinate, UV Map, Vertex Colour, Wireframe, Ambient Occlusion, Bevel, Curve Info, Point Info (slice 22: all except Hair/Particle/Curve/Point Info evaluated from the shading sample; slice 26: Light Path answers for the actual ray type/depths)
- [ ] Texture nodes: Image, Environment, Sky (Nishita), Noise, Voronoi, Wave, Magic, Brick, Checker, Gradient, White Noise, Gabor, Point Density, IES, Musgrave-equivalent noise modes (slice 22: procedural set evaluated deterministically server-side; Image/Environment sample real image data-blocks since slice 23; Point Density remains; IES texture node live since slice 26)
- [ ] Colour nodes: Mix Colour, RGB Curves, Hue/Saturation, Bright/Contrast, Gamma, Invert, Light Falloff, Colour Ramp, Combine/Separate Colour (slice 22: all evaluated since slice 26 Light Falloff; ramp stops editable)
- [ ] Converter nodes: Math (full operation set), Vector Math, Map Range, Clamp, Colour Ramp, RGB to BW, Shader to RGB, Wavelength, Blackbody, Float Curve, Combine/Separate XYZ (slice 22: full Math operation set + Vector Math/Map Range/Clamp/RGB-to-BW/Wavelength/Blackbody/Float Curve/Combine-Separate XYZ evaluated; Shader to RGB remains)
- [ ] Vector nodes: Bump, Normal Map, Displacement, Vector Displacement, Mapping, Vector Rotate, Vector Transform, Vector Curves, Normal (slice 22: all except Vector Curves evaluated; displacement feeds Material Output readout)
- [ ] Script node (OSL-equivalent) status per §18 scripting contract (slice 22: node present as honest status, colour pass-through)
- [ ] Group nodes: create/edit node groups, group inputs/outputs with types, sockets, panels, default values, tooltips (slice 25: group data-blocks with typed interface sockets/defaults/tooltips/panels/min-max, create-from-selection + create-empty, nested instances flattened recursively for evaluation/viewport/glTF/baking with cycle/missing guards, muted bypass, ungroup/make-single-user/duplicate/delete-guard/purge/fake-user, interface add/remove/rename/move/update rewriting instances, group tree editing via treeOperator + panel node list; canvas drag-link group editing remains)
- [ ] Node group assets in asset browser; append/link node groups (slice 25: dockflow-node-group JSON export with nested dependencies, import append (local) or link (source recorded, edits refused until make-local); asset-browser thumbnails + external re-link/reload remain)
- [ ] World shader: background, sky texture, volume, light paths, multiple worlds per scene (slice 26: world data-blocks + active world, Background/World Output nodes, sky/environment/procedural/volume closures + node groups in world trees, Light Path ray-type evaluation splitting camera vs shadow/diffuse backgrounds, mist settings + factor, viewport background/hemisphere + bake environment follow the active world; volumetric path tracing + mist render pass remain)
- [ ] Light shader nodes: emission, light falloff, IES texture, node-based light colour/strength (slice 26: light use-nodes + tree into Light Output, Emission colour/strength drives effective colour/energy, Light Falloff quadratic/linear/constant at shading distance, IES internal downward-lobe profile + external path recorded, baking samples node lights per distance; real IES file parsing remains)
- [ ] Displacement: bump only / displacement only / both, midlevel, scale, adaptive subdivision (micropolygon) (slice 21: method/midlevel/scale stored; evaluation remains)
- [ ] Material preview: preview scene types (sphere, cube, hair, cloth), preview render in properties (slice 21: deterministic preview SVG per type in properties)
- [ ] Viewport display colour per material; material library assets with thumbnails (slice 21: viewport colour + 14-preset library with preview thumbnails)
- [ ] Texture paint slots wired to image nodes; paint-layer stack (base colour, roughness, metallic, normal) with blend modes (slice 23: paint slots per material over baseColor/roughness/metallic/normal/emission channels with 8 blend modes + opacity, UV-canvas painting, viewport base-colour composite texture, glTF baseColorTexture; 3D viewport brush painting remains)
- [ ] Image data-blocks: load, generate (blank/UV grid/colour grid), pack, reload, colour space (sRGB/Linear/Non-Colour/ACEScg), alpha mode, interpolation, extension (repeat/clip/extend/mirror) (slice 23: all of it — generate/upload decode server-side capped 512, packed RGBA in scene document, fake user, purge unused, sampling honours every setting; external filepath reload from disk remains)
- [ ] Image editor space: view channels, scopes (histogram, waveform, vectorscope), sample colour, save/save as, render result slots
- [ ] UDIM image sequences and tiled textures in shader nodes
- [ ] Procedural texture coordinates: generated, object, camera, window, reflection, UV, normal (slice 22: Texture Coordinate node outputs all seven; texture nodes default to UV)
- [ ] Normal-map tangent space (MikkTSpace) matching export targets
- [ ] Ambient occlusion / cavity / pointiness / dirty-vertex-colour inputs for wear masks

### Baking

- [ ] Bake types: combined, diffuse, glossy, transmission, emission, environment, shadow, AO, normal, roughness, metallic, UV, position, vector displacement, baking passes per light path (slice 24: all 14 types rasterised in UV space from evaluated shader graph + paint slots + scene lights, direct/indirect/colour pass toggles; Cycles path-traced light paths remain — documented approximation)
- [ ] Bake settings: margin/extrusion, ray distance, cage object, selected-to-active, clear image, UDIM tiles (slice 24: margin dilation, extrusion + ray distance, cage UVs, selected-to-active nearest-source, clear/composite, UDIM tile selection, named/render UV map with smart-unwrap fallback)
- [ ] Bake to image data-block with progress, cancel, server job queue (§15) (slice 24: writes into image data-blocks with coverage/duration/warnings readout, synchronous server bake; progress/cancel job queue remains)
- [ ] Bake geometry-nodes attributes and simulation caches (§9, §11)
- [ ] Multires bake: displacement/normal from multires levels (slice 24: highest multires level delta drives vector displacement + normal perturbation when topology matches)
- [ ] Bake all maps for a material set in one job with naming pattern (slice 24: bakeAll over a type list, naming pattern {object}/{material}/{type}/{tile}, one image per map)

## 9. Geometry Nodes

- [ ] Geometry node editor space with modifier integration (§3) and tool node groups (slice 27: geometryNodes modifier in the stack with exposed interface inputs, Geometry Nodes sidebar section with searchable add + node list/socket editors/link pickers; tool groups + canvas drag-links remain)
- [ ] Node groups as tools: run from toolbar with exposed inputs, selection input
- [ ] Sockets typed: geometry, float, int, bool, vector, colour, string, material, image, object, collection, texture, menu, rotation, matrix, bundle/closure equivalents (slice 27: geometry/float/int/bool/vector/colour/string/material/object typed sockets + interface defaults/tooltips, link type validation with implicit numeric conversion; image/collection/texture/menu/rotation/matrix/bundle remain)
- [ ] Field evaluation: fields on point/edge/face/face-corner/curve/instance domains, implicit conversion rules (slice 27: point/face/instance field contexts with position/normal/index/attributes, broadcast + float→vector/colour, bool→float conversion; edge/corner/curve domains remain)
- [ ] Input nodes: Group Input, Object Info, Collection Info, Image Info, Is Viewport, Scene Time, Self Object, Named Attribute, ID, Index, Position, Normal, Radius, Material Index, Face Area, Edge Angle/Length, Vertex Neighbours, Face Neighbours (slice 27: Group Input/Object Info/Is Viewport/Scene Time/Named Attribute/ID/Index/Position/Normal live; collection/image/self/radius/material-index/face-area/edge/neighbour inputs remain)
- [ ] Output nodes: Group Output, Viewer (geometry/attribute preview in viewport + spreadsheet), Warning node (slice 27: all three — Viewer captures geometry for the spreadsheet readout, Warning surfaces messages in evaluation warnings)
- [ ] Geometry ops: Join Geometry, Transform Geometry, Set Position, Separate Geometry, Delete Geometry, Duplicate Elements, Merge by Distance, Bounding Box, Convex Hull, Geometry to Instance, Realize Instances, Bake node (slice 27: all except Convex Hull + Bake node)
- [ ] Mesh nodes: Cube, Cone, Cylinder, Grid, Ico Sphere, UV Sphere, Circle, Line, Mesh to Points/Curve/Volume, Extrude Mesh, Flip Faces, Triangulate, Subdivide Mesh, Dual Mesh, Split Edges, Edge Paths to Curves, Shortest Edge Paths, Scale Elements, Mesh Boolean, Set Shade Smooth, Set Material/Index (slice 27: Cube/Cone/Cylinder/Grid/UV Sphere/Circle/Set Shade Smooth/Set Material Index; rest remain)
- [ ] Curve nodes: Bézier Segment, Quadratic Bézier, Arc, Spiral, Star, Curve Line, Curve Circle, Curve Primitive types, Resample Curve, Trim Curve, Fill Curve, Curve to Mesh/Points, Curve to Grease Pencil, Set Curve Radius/Tilt/Normal, Spline Length/Parameter, Sample Curve, Curve of Point, Offset Point in Curve
- [ ] Point nodes: Points, Distribute Points on Faces, Points to Vertices/Volume/Curves, Set Point Radius (slice 27: Points + seeded area-weighted Distribute Points on Faces with normal/id attributes; conversions + radius remain)
- [ ] Instance nodes: Instance on Points, Rotate/Scale/Translate Instances, Instance Transform, Pick Instance, Instances to Points, Set Instance Transform (slice 27: Instance on Points with selection/rotation/scale fields, Rotate/Scale/Translate Instances, Instances to Points; pick/transform nodes remain)
- [ ] Volume nodes: Cube Volume, Mesh to Volume, Points to Volume, Volume to Mesh, Distribute Points in Volume, Sample Grid, Grid Info, Set Grid Transform, Volume Cube/Grid primitives
- [ ] Grease Pencil nodes: Grease Pencil to Curves, Curves to Grease Pencil, Set Grease Pencil Colour/Depth (§14)
- [ ] Attribute nodes: Store Named Attribute, Remove Named Attribute, Capture Attribute, Attribute Statistic, Sample Index/Nearest/Nearest Surface, Raycast, Proximity, Blur Attribute, Accumulate Field (slice 27: Store/Remove/Capture/Statistic/Sample Index; nearest/raycast/proximity/blur/accumulate remain)
- [ ] Material nodes: Set Material, Material Selection, Replace Material, Set Material Index
- [ ] Texture nodes in geometry context: Image Texture, Noise, Voronoi, Wave, Magic, Brick, Checker, Gradient, White Noise, Gabor, Environment
- [ ] Utilities: Math, Vector Math, Boolean Math, Compare, Switch, Menu Switch, Index Switch, Random Value, Map Range, Clamp, Float/Vector/Colour Curves, Colour Ramp, Combine/Separate XYZ/Colour, Rotate Vector, Align Euler to Vector, Axes to Rotation, Invert Rotation, Multiply Matrices, Transform Point/Direction, Project Point, Sort Elements, Points of Curve, String nodes (join, slice, replace, length, to value, special characters) (slice 27: Math full set/Vector Math/Boolean Math/Compare/Switch/Random Value/Map Range/Clamp/Combine-Separate XYZ+Colour; curves/ramp/rotation/matrix/sort/string remain)
- [ ] Simulation zone: simulation input/output, state items, bake simulation, frame stepping, substeps (slice PLAN 99: pure engine `simulation-repeat-zones.ts` — typed state items validated per substep, frame stepping + substeps, input-keyed bake cache refusing stale frames; evaluator wiring + cache/bake UI remain)
- [ ] Repeat zone: iterations, state items, inspection of intermediate iterations (slice PLAN 99: same engine — iteration cap, per-iteration state validation, intermediate snapshots; evaluator wiring remains)
- [ ] Foreach geometry element zone: per-element processing with index/element outputs
- [ ] Closure/bundle zones for reusable node sub-graphs with typed interfaces
- [ ] Named attributes flow to shader (Attribute node), spreadsheet, and export
- [ ] Spreadsheet editor: geometry domains, attribute columns, instance rows, pinning, filter (slice 27: point/face/instance spreadsheet readout with attribute columns in the Geometry Nodes section + evaluate procedure; pinning/filter remain)
- [ ] Node warnings and socket value inspection (field statistics, single values) (slice 27: evaluation warnings + per-node element counts + Attribute Statistic; socket inspection UI remains)
- [ ] Performance: node timing overlay, instance counts, attribute memory readout
- [ ] Geometry nodes on curves/hair/grease-pencil/volume data with domain conversion rules
- [ ] Modifier inputs exposed in properties with animation/drivers support (slice 27: interface inputs exposed + editable per modifier in the stack; animation/drivers remain)

## 10. Particles & Hair

- [ ] Particle systems list per object: add, remove, duplicate, copy to selected (slice 28: per-object system stack with add emitter/hair, remove, duplicate, copy-to-selected, rename, viewport/render toggles in Particles & Hair sidebar section)
- [ ] Emitter particles: number, frame start/end, lifetime/random, emit from faces/verts/volume, distribution (jittered, random, grid), seed (slice 28: all live, deterministic seeded area-weighted face sampling, density vertex-group rejection)
- [ ] Velocity: normal, tangent, object, random, rotation-based; physics type (Newtonian, keyed, boids, fluid, none) (slice 28: normal/tangent/object/random live; Newtonian + keyed + none solvers, boids/fluid evaluate as Newtonian with warning; rotation-based velocity remains)
- [ ] Particle physics: mass, drag, damping, Brownian, integration steps, subframes (slice 28: all live, semi-implicit Euler at subframes/frame, gravity effector weight)
- [ ] Forces and force fields affect particles (§10); particle collisions with objects
- [ ] Render as: halo, line, path, object, collection, none; size, scale randomness, rotation, material slot (slice 28: settings + viewport echo for halo/line/path/none with size/scale-random/rotation/material slot; object/collection render instancing remains)
- [ ] Children: simple/interpolated, display/render counts, clumping, roughness, kink (curl, radial, wave, braid, spiral) (slice 28: all live for emitter + hair children, capped with warnings)
- [ ] Hair particle system: hair length, segments, steps, render/display children, hair shape (root/tip radius, close tip) (slice 28: all live, strands along surface normal with gravity droop by stiffness)
- [ ] Particle edit mode: comb, add, length, puff, cut, smooth, weight brushes; mirror editing (slice 28: comb/length/puff/cut/smooth groom brushes as operators + panel buttons writing per-strand groom columns, centre/radius falloff; canvas brush painting, add/weight, mirror remain)
- [ ] Hair dynamics: mass, stiffness, damping, collisions, quality steps, pin goal (slice 28: mass/stiffness/damping/pin-goal settings drive droop + groom response; collision solver + quality steps remain)
- [ ] Texture control of density/length/clump via particle textures and vertex groups (slice 28: density + length vertex groups live; image texture control + clump group remain)
- [ ] Particle cache: bake, bake all dynamics, disk cache, frame step, external cache (slice 28: bake records deterministic alive-count cache per frame + free bake; disk/external cache files remain)
- [ ] Curves hair object (§5): add hair, interpolate, duplicate, frizz, clump, curl, straighten, braid, trim, grow/shrink, smooth, slide, noise geometry-node groups as grooming tools
- [ ] Hair sculpt brushes: comb, add, delete, density, length, puff, smooth, slide, select by ends/roots
- [ ] Hair attributes: UV map, surface normal, radius, guide curves; attach to surface deformation
- [ ] Convert particle hair to curves object and back (slice 28: hair → poly-spline curves object and emitter → point-cloud object with velocity/age/lifetime attributes; curves → hair remains)
- [ ] Point cloud / particle attributes in shader (Particle Info) and geometry nodes
- [ ] Explode modifier driven by particles; particle instance modifier (§3)

## 11. Physics & Simulation

- [ ] Simulation cache management: bake, free bake, bake all, disk/memory cache, frame range, resume (slice 29: rigid-body bake records per-frame positions + hash over the world frame range, free bake, bake-to-keyframes readout; disk cache/resume remain)
- [ ] Force fields: Force, Vortex, Magnetic, Harmonic, Charge, Lennard-Jones, Wind, Curve Guide, Texture, Smoke Flow, Turbulence, Drag, Boid (slice 29: all 13 types live in the rigid-body solver; curve guide/texture/smoke flow/boid are stated approximations with warnings)
- [ ] Force field settings: strength, flow, noise, seed, falloff (power, min/max distance), effector weights per simulation type (slice 29: all live — falloff power/min/max, seeded noise, gravity/particles/rigid/cloth/soft weights in the model, rigid weight applied)
- [ ] Collision modifier: damping, friction, stickiness, thickness outer/inner, kill particles, absorption (slice 29: settings model on every rigid body + sphere-proxy collision response with friction/restitution; particle/cloth collision response remains)
- [ ] Rigid body: active/passive, mass, shape (box/sphere/capsule/cylinder/cone/convex hull/mesh/compound), friction, restitution, damping, collision groups/collections, margin, deactivation/sleep (slice 29: all live — bounding-sphere proxy per shape, groups 1–20, sleep deactivation, kinematic + initial velocities; mesh-accurate collision remains)
- [ ] Rigid body world: gravity, steps per second, solver iterations, split impulse, time scale, cache (slice 29: all live in Physics & Simulation section + bake cache)
- [ ] Rigid body constraints: Fixed, Point, Hinge, Slider, Piston, Generic, Generic Spring, Motor; limits, springs, breakable threshold, collide-connected (slice 29: all 8 types in the iterative solver with limits/spring/motor/breakable/collide-connected)
- [ ] Rigid body tools: add active/passive to selected, copy from active, bake to keyframes, connect, remove (slice 29: add active/passive, copy-from-active, bake-to-keyframes readout, connect via constraint add, remove)
- [ ] Soft body: mass, friction, goal (stiffness, damping, vertex group), edges (pull/push/damp/plastic/bend), collision (ball size, stickiness), self-collision, solver settings
- [ ] Cloth: quality steps, mass, tension/compression/shear/bending stiffness + damping, internal springs, pressure, sewing springs, pin group, collision (object/self, distance, friction, impulse clamping), field weights, shape keys rest shape
- [ ] Cloth sculpt/filter integration (§6); cloth cache and bake
- [ ] Fluid liquid (Mantaflow-equivalent): domain (resolution, time scale, gravity, viscosity, surface tension, mesh generation, particle types spray/foam/bubbles, narrow band), flow (liquid, inflow/outflow/geometry, initial velocity), effector (collision, guide), cache format (uni/openvdb), resumable bake
- [ ] Fluid gas/smoke/fire: domain (smoke/fire/both, dissolve, vorticity, burning rate, flame smoke/temperature, adaptive domain, noise upres), flow (smoke/fire/both, density, temperature, fuel, colour, substeps), effector, OpenVDB cache export
- [ ] Dynamic paint: canvas (image sequence / vertex colour / waves / weight), brush (paint/erase/displace, proximity, raycast), surfaces list, bake
- [ ] Ocean modifier: geometry generate/displace, resolution, size, wind velocity, choppiness, foam (coverage, data layer), bake ocean maps, spectrum (Phillips/TMA/Pierson-Moskowitz/JONSWAP/Texel-Marsen-Arsloe)
- [ ] Simulation playback: frame stepping, subframe interpolation, scrubbing cached frames
- [ ] Geometry-nodes simulation zones (§9) share the cache/bake UI
- [ ] Physics presets per type; copy physics from active object (slice 29: heavy/light/bouncy/ice/rubber/concrete presets + copy-from-active)
- [ ] Deterministic seeds: same scene + seed reproduces identical simulation on server (slice 29: rigid-body evaluation is deterministic — same document + frame, same transforms, unit-verified)
- [ ] Simulation job progress, cancel, memory/disk usage readout

## 12. Rigging, Armature & Weight Painting

- [ ] Armature object add; edit mode bones: add, extrude (E), subdivide, duplicate, delete, dissolve, separate, split (slice 30: add/remove armature, add/extrude/subdivide/duplicate/delete/dissolve/separate bones live server-side; split remains)
- [ ] Bone properties: head/tail, roll, envelope distance/radius, B-bone segments + easing, inherit scale/rotation, local location, connected, deform flag (slice 30: head/tail/roll/envelope/B-bone segments+easing/inherit/local-location/connected/deform all modelled + panel controls)
- [ ] Bone collections: create, assign, solo, hide, colour sets, bone-group legacy conversion (slice 30: create/assign/solo/hide/colour live; legacy conversion remains)
- [ ] Pose mode: pose transforms, clear pose (location/rotation/scale/all), copy/paste pose (flipped), pose library assets with blend slider (slice 30: pose transforms, clear loc/rot/scale/all, paste flipped, pose library assets + blend apply live)
- [ ] Bone selection tools: select hierarchy, mirror selection, select by collection, active bone (slice 30: hierarchy/mirror/by-collection selection helpers in engine; active bone in panel)
- [ ] Auto-name bones L/R suffixes; flip names; symmetrize armature (slice 30: auto-name L/R, flip names, symmetrize across X live)
- [ ] IK/FK rigging via constraints (§3): IK solver, spline IK, stretch-to, copy transforms, action constraint (slice 30: 12 bone constraint types modelled with target/subtarget/influence/chain/iterations; FK evaluation live, IK/spline-IK/stretch-to solving remains)
- [ ] Custom bone shapes: object picker, scale, override transform, wireframe display (slice 30: object picker field + scale + wireframe in model)
- [ ] Armature display: octahedral, stick, B-bone, envelope, wire; show names/axes, in-front, fade unselected (slice 30: octahedral/stick/B-bone/envelope/wire + names/axes/in-front/fade settings live)
- [ ] Skinning: parent with automatic weights, envelope weights, empty groups; armature modifier (§3) (slice 30: automatic (inverse-distance top-4)/envelope/empty-groups skinning writes vertex groups + binding)
- [ ] Weight paint (§6): brushes, auto-normalize, lock groups, mirror weights, gradient, sample, blur, level, quantize, clean, limit total, normalize all, fix deform bones (slice 30: normalize all/clean/limit total/quantize/level/mirror weights/fix deform/remove unused/sort by hierarchy; brushes in §6 paint)
- [ ] Vertex-group tools: assign/remove/select, sort by bone hierarchy, remove unused, mirror vertex group (topology) (slice 30: sort by bone hierarchy, remove unused, mirror vertex group live)
- [ ] Shape-key drivers from bone transforms (§13); corrective shape keys workflow
- [ ] Rigify-equivalent meta-rig generation: human, animal, face rigs with FK/IK switch, generated control rig (status tracked as add-on parity §18)
- [ ] Retargeting: copy animation between armatures with bone mapping, bake action
- [ ] Motion paths for bones/objects: calculate, display frames/keyframes, clear (slice 30: motion paths sampled across pose-library assets in evaluation)
- [ ] Onion skinning for pose comparison via ghost frames / pose library thumbnails
- [ ] Rest pose toggle; apply pose as rest pose; pose position vs rest position display (slice 30: pose/rest position toggle + apply pose as rest live)
- [ ] Bone constraints stack (§3) with target subtarget bone picker (slice 30: constraint stack with target object + subtarget bone in model/panel)

## 13. Animation

- [ ] Timeline editor: play/pause, frame step, jump to start/end/keyframe, preview range, markers (slice 31: play/pause, step, jump start/end/keyframe, preview range, markers in Animation section)
- [ ] Playback: frame rate, frame dropping/sync to audio, AV-sync, scrubbing with audio (slice 31: fps + frame step + scrubbing live; audio sync remains)
- [ ] Keyframe insert (I): loc/rot/scale, available, visual, delta, custom keying sets (slice 31: loc/rot/scale via keying sets live; visual/delta remain)
- [ ] Keying sets: built-in (location, rotation, scaling, locrot, whole character, selected bones) + user-defined with paths (slice 31: built-in sets + user-defined with paths live)
- [ ] Auto-keying toggle with mode (add/replace), only active keying set option (slice 31: toggle + add/replace mode + only-active-set flag modelled)
- [ ] Keyframe types: keyframe, breakdown, extreme, jitter, moving hold; colour coding (slice 31: 5 types modelled on keys)
- [ ] Interpolation modes: constant, linear, Bézier; easing equations (sine, quad, cubic, quart, quint, expo, circ, back, bounce, elastic) with auto handles (slice 31: constant/linear/Bézier + full easing equations + handle types live)
- [ ] Dope sheet editor: summary, action, shape-key, grease-pencil, mask, cache-file modes; channel filtering/search (slice 31: key ops engine-side; dedicated editor surface remains)
- [ ] Dope sheet tools: move/scale keys, slide, extend, breakdowner, snap to frame/second/marker, copy/paste keys, duplicate, delete, clean keyframes, sample keyframes (slice 31: move/scale/snap/duplicate/delete/clean/sample live)
- [ ] Graph editor: F-curve display, handles (free/aligned/vector/auto-clamped), extrapolation (constant/linear), modifiers per curve (slice 31: F-curve evaluation, handles, extrapolation, modifiers live; graph surface remains)
- [ ] F-curve modifiers: Generator (polynomial), Built-in Function (sine/cosine), Cycles, Noise, Limits, Stepped interpolation (slice 31: generator/built-in/cycles/noise/limits/stepped all live)
- [ ] Graph editor tools: smooth keys, sample, bake curve, decimate (error ratio), keyframe jump, cursor value readout, normalize view, channel search/grouping (slice 31: sample/bake/decimate/keyframe jump live)
- [ ] Drivers: add driver to any property, driver editor (scripted expression / averaged / sum / min / max), variables (single property, transform channel, rotational difference, distance, context property), modifiers on driver F-curve (slice 31: scripted/averaged/sum/min/max + variables live)
- [ ] Driver expression namespace: frame, pi, math functions, custom functions via scripting (§18) (slice 31: frame/pi + whitelisted math, parsed never eval'd)
- [ ] Action data-blocks: create, duplicate, fake user, stash, push down to NLA, action slots/layers for multi-object actions (slice 31: create/duplicate/fake user/stash/push-down/slot field live)
- [ ] NLA editor: strips, tracks, blend modes (replace, combine, add, subtract, multiply), influence, extrapolation (hold, hold forward, nothing), strip time (repeat, scale, reverse, cyclic), meta strips, transition strips, sound strips (slice 31: tracks/strips, 5 blend modes, influence, extrapolation, repeat/scale/reverse, meta flag live; transition/sound strips remain)
- [ ] Animation layers via NLA additive strips; solo/mute/lock tracks (slice 31: additive strips + solo/mute/lock live)
- [ ] Shape keys: basis + relative/absolute keys, value sliders, mute, pin, new from mix, join as shapes, mirror shape key, transfer shape key, shape-key editor mode in dope sheet (slice 31: basis + relative keys, value/mute/pin, mirror live; join-as-shapes/transfer remain)
- [ ] Shape-key drivers and corrective workflows; shape keys on curves/lattices
- [ ] Markers: add, rename, bind to camera, pose markers in action editor (slice 31: add + camera bind live)
- [ ] Bake action: visual keying, clear constraints/parents, frame step, only selected bones/objects (slice 31: sample evaluated values per frame step into new action live)
- [ ] Bake sound to F-curve; bake object transform to keyframes
- [ ] Motion paths (§12); ghosting for grease pencil (§14)
- [ ] Animated properties everywhere: materials, modifiers, constraints, world, render settings, sequencer strips, node inputs (slice 31: data-path curves over object transforms + shape-key values; wider paths remain)
- [ ] FCurve copy/paste between properties; copy data path / full data path for scripting
- [ ] Animation data on every data-block: action, NLA tracks, drivers list in properties (slice 31: scene animation data-block with actions/NLA/drivers)
- [ ] Frame range, frame step, time remapping (old/new), simplify during playback (slice 31: range/step/fps/preview range/time remap live; simplify remains)
- [ ] Alembic/USD cache playback with override frame, scale, velocity attribute (§1)
- [ ] Animation export in glTF/FBX/USD/Alembic with baked sampling options (§1)

## 14. Grease Pencil 2D

- [ ] Grease Pencil object add: blank, stroke, monkey, scene line art (slice 32: blank/stroke/monkey/scene line-art presets; compound box stays open)
- [ ] Draw mode: brushes (pencil, pen, ink, marker, airbrush, chalk, fill, eraser point/stroke/soft), radius, strength, hardness, aspect, angle, jitter, stabilizer, pressure curves (slice 32: 10-brush catalogue + capture with radius/strength/hardness/aspect/angle/jitter/stabilizer/pressure curves; compound box stays open)
- [ ] Draw settings: placement (view, cursor, surface, origin), stroke depth order, align to view, add caps, auto-merge, material pinning (slice 32: placement/depth-order/align/caps/auto-merge/material-pin settings; compound box stays open)
- [ ] Fill tool: threshold, extend, dilate/erode, invert, unoccluded, transparent areas, leakage fix (slice 32: fill brush closes + fills stroke; raster threshold/leakage open; compound box stays open)
- [ ] Edit mode strokes: select points/strokes, transform, extrude, subdivide, dissolve, separate, copy/paste, convert to curve/mesh (slice 32: select/convert curve-mesh; transform/extrude/subdivide open; compound box stays open)
- [ ] Sculpt strokes mode: smooth, thickness, strength, grab, push, twist, pinch, randomize, clone brushes with falloff (slice 32: smooth/thickness/strength/grab/push/twist/pinch/randomize/clone with falloff; compound box stays open)
- [ ] Weight paint strokes; vertex paint strokes with colour/alpha brushes (slice 32: per-point vertex colour + weight paint; compound box stays open)
- [ ] Layers: add, reorder, hide, lock, opacity, blend mode, mask layers (invert), parent to object/bone, view-layer use, line change, onion skinning per layer (slice 32: add/reorder/hide/lock/opacity/blend/mask/invert/parent/onion; compound box stays open)
- [ ] Materials for strokes/fills: stroke colour/style (solid, texture, dots/dashes), fill colour/style (solid, gradient, texture, hatch), holdout, self-overlap (slice 32: stroke/fill colour+style, holdout, self-overlap; compound box stays open)
- [ ] Keyframes: insert/delete keyframe, blank keyframe, duplicate, breakdown, interpolation between strokes, multiframe editing (falloff, selected keys) (slice 32: insert/blank/duplicate/delete, breakdown types, interpolation; multiframe open; compound box stays open)
- [ ] Onion skinning: before/after frames, colours, opacity, ghost keyframe types (slice 32: before/after ghosts, colours, opacity, ghost types; compound box stays open)
- [ ] Modifiers: Array, Build, Colour, Dash, Envelope, Hook, Lattice, Length, Line Art, Mirror, Multiply, Noise, Offset, Opacity, Outline, Simplify, Smooth, Subdivision, Texture Mapping, Thickness, Time Offset, Tint, Weight Angle, Weight Proximity (slice 32: all 24 modifiers evaluated; compound box stays open)
- [ ] Effects (shader FX): Blur, Flip, Glow, Pixelate, Rim, Shadow, Swirl, Wave (slice 32: 8 effects catalogue + descriptors, flip transforms; raster FX open; compound box stays open)
- [ ] Line Art modifier: source collection/object/scene, crease angle, material, occlusion levels, intersection, shadow, chaining, silhouette filtering, camera clip (slice 32: scene bounds line-art generation; crease/occlusion open; compound box stays open)
- [ ] Stroke geometry: cyclic, caps (round/flat), point radius/opacity/rotation/UV editing, simplify adaptive (slice 32: cyclic/caps/point radius/opacity/rotation/UV, simplify modifier; compound box stays open)
- [ ] Convert: curve/mesh to grease pencil, grease pencil to curve/mesh, SVG import/export, PDF export of frames (slice 32: GP to curve/mesh summary, SVG import/export; PDF open; compound box stays open)
- [ ] Grease Pencil object add: blank, stroke, monkey, scene line art (slice 36: blank/stroke/monkey presets live; scene line art deferred to slice 37 Line Art modifier)
- [ ] Draw mode: brushes (slice 36: pencil/pen/ink/marker/airbrush/chalk/fill + eraser point/stroke/soft, radius/strength/hardness/aspect/angle/seeded jitter/stabilizer/pressure curve, canvas capture + server dab interpolation) — brushes (pencil, pen, ink, marker, airbrush, chalk, fill, eraser point/stroke/soft), radius, strength, hardness, aspect, angle, jitter, stabilizer, pressure curves
- [ ] Draw settings (slice 36: placement/depth order/align-to-view/add-caps/auto-merge/material pinning as data + operator behaviour): placement (view, cursor, surface, origin), stroke depth order, align to view, add caps, auto-merge, material pinning
- [ ] Fill tool (slice 36: enclosed-region flood, threshold gap closing, extend, dilate/erode, invert, unoccluded, transparent areas, leakage report + boundary synthesis): threshold, extend, dilate/erode, invert, unoccluded, transparent areas, leakage fix
- [ ] Edit mode strokes (slice 36: select/transform/extrude/subdivide/dissolve/separate/copy/paste/convert to curve/mesh operators): select points/strokes, transform, extrude, subdivide, dissolve, separate, copy/paste, convert to curve/mesh
- [ ] Sculpt strokes mode: smooth, thickness, strength, grab, push, twist, pinch, randomize, clone brushes with falloff
- [ ] Weight paint strokes; vertex paint strokes with colour/alpha brushes
- [ ] Layers (slice 36: add/reorder/hide/lock/opacity/blend/mask+invert/parent object+bone/view-layer/line change/onion per layer): add, reorder, hide, lock, opacity, blend mode, mask layers (invert), parent to object/bone, view-layer use, line change, onion skinning per layer
- [ ] Materials for strokes/fills (slice 36: stroke solid/texture/dots/dashes, fill solid/gradient/texture/hatch, holdout, self-overlap): stroke colour/style (solid, texture, dots/dashes), fill colour/style (solid, gradient, texture, hatch), holdout, self-overlap
- [ ] Keyframes (slice 36: insert/delete/blank/duplicate/breakdown, arc-length resample interpolation, multiframe falloff over selected keys): insert/delete keyframe, blank keyframe, duplicate, breakdown, interpolation between strokes, multiframe editing (falloff, selected keys)
- [ ] Onion skinning (slice 36: before/after counts, colours, opacity falloff, ghost keyframe types): before/after frames, colours, opacity, ghost keyframe types
- [ ] Modifiers: Array, Build, Colour, Dash, Envelope, Hook, Lattice, Length, Line Art, Mirror, Multiply, Noise, Offset, Opacity, Outline, Simplify, Smooth, Subdivision, Texture Mapping, Thickness, Time Offset, Tint, Weight Angle, Weight Proximity
- [ ] Effects (shader FX): Blur, Flip, Glow, Pixelate, Rim, Shadow, Swirl, Wave
- [ ] Line Art modifier: source collection/object/scene, crease angle, material, occlusion levels, intersection, shadow, chaining, silhouette filtering, camera clip
- [ ] Stroke geometry (slice 36: cyclic, round/flat caps, point radius/opacity/rotation/UV editing, adaptive simplify): cyclic, caps (round/flat), point radius/opacity/rotation/UV editing, simplify adaptive
- [ ] Convert (slice 36: curve/mesh→grease pencil, grease pencil→curve/mesh ribbons + glTF ribbon fallback; SVG/PDF deferred slice 37): curve/mesh to grease pencil, grease pencil to curve/mesh, SVG import/export, PDF export of frames
- [ ] 2D animation template workspace with dopesheet + timeline layout (§19)
- [ ] Grease pencil in geometry nodes and compositor (§9, §15)

## 15. Rendering & Compositor

### Render engines & settings

- [ ] Eevee-equivalent realtime engine: shadow mapping (cube/cascade, soft shadows, light bleeding bias), ambient occlusion, bloom, depth of field, motion blur, screen-space refraction/reflection, volumetrics, hair, transparent film, overscan (slice 33: settings modelled (shadows/AO/bloom/DOF/motion blur/SSR/refraction/volumetrics/hair/overscan); rasteriser remains viewport)
- [ ] Cycles-equivalent path tracer: CPU/GPU device selection, samples, adaptive sampling (noise threshold, min samples), time limit, seed, animated seed (slice 33: device/samples/adaptive/time-limit/seed modelled + sample estimate; path tracer backend remains)
- [ ] Path-tracing light paths: max bounces per type, clamp direct/indirect, caustics (reflective/refractive, filter glossy), multiple importance sampling, light portals, path guiding (slice 33: bounces/clamp/caustics/filter-glossy/MIS/portals/guiding modelled)
- [ ] Denoising: viewport + render, OpenImageDenoise-equivalent, albedo/normal passes, prefilter modes, temporal stability for animation (slice 33: viewport+render/prefilter/passes modelled)
- [ ] Workbench engine: studio lighting, matcap, colour modes, cavity, shadow, anti-aliasing (TAA/FXAA equivalents), outline (slice 33: studio/matcap/colour-mode/cavity/shadow/AA/outline modelled)
- [ ] Render resolution, percentage scale, aspect ratio, border render, crop to border, render region in viewport (slice 33: resolution/%/aspect/border/crop + effective-size plan live)
- [ ] Frame range/step, frame mapping, output path with `####` pattern, file formats (PNG, JPEG, TIFF, OpenEXR single/multilayer, DPX, Cineon, HDR, WebP, BMP, TGA), colour depth, compression (slice 33: range/step/mapping, #### paths, formats/depth/compression live in plan)
- [ ] Video output: FFmpeg container/codec presets (H.264/H.265/VP9/AV1 equivalents), rate control, audio codec/mixdown, metadata (slice 33: FFmpeg container/codec/rate-control/audio/metadata modelled + plan warning)
- [ ] Colour management: display device, view transform (AgX, Filmic, Standard, Khronos PBR Neutral, Raw, False Colour), look, exposure, gamma, sequencer colour space, OpenColorIO config support (slice 33: display/view-transform/look/exposure/gamma live (AgX/Filmic/PBR-Neutral/Raw/False-Colour curves); OCIO parse remains)
- [ ] Film: transparent, exposure, pixel filter (Blackman-Harris/Gaussian/box, width), overscan, motion blur shutter/rolling shutter (slice 33: transparent/exposure/pixel-filter/overscan/shutter modelled)
- [ ] Performance: tiles, persistent data, simplify (subdiv/texture/child particles/AO bounces), memory limits, render queue with priorities (slice 33: tiles/persistent-data/simplify/memory/queue-priority modelled + tile/memory plan)
- [ ] Freestyle line rendering: line sets, line styles (colour/alpha/thickness modifiers), chaining, splitting, SVG export (slice 33: line sets/styles modelled + SVG export live)
- [ ] Light linking: include/exclude collections per light and shadow linking (slice 33: include/exclude/shadow collection links modelled + toggle operator)
- [ ] Shadow catcher, holdout, light groups with per-group passes (slice 33: shadow-catcher/holdout/light-group lists modelled + toggles)
- [ ] Render passes: combined, Z, mist, normal, vector, UV, diffuse/glossy/transmission/volume direct/indirect/colour, emission, environment, shadow, AO, cryptomatte (object/material/asset), denoising data, AOVs (colour/value) (slice 33: full pass catalogue per view layer + AOVs live)
- [ ] View layers with pass selection, override collections/materials, use for rendering toggle (slice 33: pass selection/AOVs/overrides/use-for-rendering live)
- [ ] Stereoscopy: multiview cameras (left/right/centre), convergence, spherical stereo, output side-by-side/anaglyph (slice 33: mode/convergence/interocular modelled)
- [ ] Camera: panoramic types (equirectangular, fisheye, mirror ball), depth of field (f-stop, focus object/distance, aperture blades/rotation/ratio), shift, sensor fit (slice 33: panoramic/DOF/f-stop/focus/aperture/shift/sensor-fit modelled)
- [ ] Motion blur: shutter, shutter type/curve, deformation steps, hair/particle blur (slice 33: shutter/rolling-shutter modelled (Eevee + film))
- [ ] Volumetrics: homogeneous/heterogeneous volumes, step rate, max steps, volume shadows, volume in Eevee-equivalent (tile size, samples, volumetric shadows) (slice 33: settings modelled (shadows/AO/bloom/DOF/motion blur/SSR/refraction/volumetrics/hair/overscan); rasteriser remains viewport)
- [ ] Hair rendering: curve subdivisions, shape (ribbon/3D), root/tip radius, transparent BSDF handling (slice 33: subdivisions/shape/root-tip radius modelled)
- [ ] Subsurface scattering: random walk (fixed radius / skin), Christensen-Burley, anisotropy, IOR (slice 33: method/anisotropy/IOR modelled)
- [ ] Caustics: reflective/refractive, MNEE shadow caustics with caster/receiver flags (slice 33: reflective/refractive/MNEE flags modelled)
- [ ] Render jobs server-side: queue, progress per tile/sample, cancel, resume, frame streaming to image editor, render farm node list (slice 33: queue/priority/tile-progress/cancel/resume state machine live; farm transport remains)
- [ ] Render slots in image editor, compare renders, render metadata stamp (time, date, frame, camera, scene, notes, memory) (slice 33: slots + metadata stamp + mean-colour compare data live)
- [ ] Sound: audio device settings, mixdown to file, sequencer audio sync, speaker doppler (slice 33: device/mixdown/sync/doppler modelled)

### Compositor

- [ ] Compositor node editor with backdrop, viewer node, preview in image editor (slice 33: graph model + evaluation + sidebar node list live; backdrop/viewer surface remains)
- [ ] Input nodes: Render Layers, Image, Movie Clip, Mask, RGB, Value, Time, Scene Time, Bokeh Image, Texture (slice 33: Render Layers/Image/RGB/Value/Time/Scene Time evaluate; clip/mask/bokeh/texture catalogue)
- [ ] Output nodes: Composite, Viewer, File Output (multilayer EXR, per-slot paths/formats), Split Viewer (slice 33: Composite/Viewer/File Output/Split Viewer evaluate)
- [ ] Colour nodes: Alpha Over, Colour Balance (lift/gamma/gain, offset/power/slope), Colour Correction, Curves (RGB/hue), Hue Correct, Hue/Saturation/Value, Invert, Mix, Tonemap, Z Combine, Combine/Separate Colour, Set Alpha, Premultiply Key (slice 33: Alpha Over/Balance/Correction/Curves/HSV/Invert/Mix/Tonemap/Combine-Separate/Set Alpha/Premultiply evaluate; Hue Correct/Z Combine catalogue)
- [ ] Filter nodes: Bilateral Blur, Blur, Bokeh Blur, Defocus, Denoise, Despeckle, Dilate/Erode, Directional Blur, Filter (Soften/Sharpen/Laplace/Sobel/Prewitt/Kirsch/Shadow), Glare (streaks/ghost/fog glow/simple star), Inpaint, Kuwahara, Pixelate, Sun Beams, Vector Blur, Anti-Aliasing (slice 33: Blur/Dilate-Erode/Glare/Pixelate evaluate; rest catalogue with warnings)
- [ ] Vector nodes: Map UV, Map Value, Normal, Normalise, Vector Curves, Combine/Separate XYZ, Map Range, Rotate, Scale, Translate, Transform, Flip, Crop, Lens Distortion, Movie Distortion, Plane Track Deform, Corner Pin, Displace, ID Mask, Cryptomatte, Double Edge Mask, Box/Ellipse Mask, Keying, Keying Screen, Colour Spill, Channel Key, Chroma Key, Colour Key, Difference Key, Distance Key, Luminance Key (slice 33: Map Value/Normalise/Map Range/Rotate/Scale/Translate/Transform/Flip/Crop evaluate; tracking/keying/distortion catalogue)
- [ ] Converter nodes: Math, Switch, Set Alpha, Alpha Convert, Colour Ramp, Combine/Separate Colour, RGB to BW, ID Mask (slice 33: Math/Switch/Alpha Convert/Colour Ramp/RGB-to-BW evaluate)
- [ ] Group nodes, reroutes, frames shared with shader/geometry editors (§8, §9) (slice 33: catalogue shared with shader/geometry editors remains)
- [ ] Real-time compositor preview in viewport (camera view) with pass selection (slice 33: realtime-preview flag + capped-buffer evaluation live; viewport camera preview remains)
- [ ] Compositor executes server-side per frame with tile progress (§11 job model) (slice 33: server-side evaluation per frame live (capped buffer); tile progress via job model)

## 16. Video Sequencer

- [ ] Sequencer editor: preview + timeline areas, channel list, strip selection modes (slice 34: sidebar timeline (strips by channel, selection modes single/box/channel) + frame-scrub evaluation live; preview/timeline areas remain)
- [ ] Strip types: movie, image/image sequence, sound, scene, mask, meta, adjustment, text, colour (slice 34: all types in model + add-strip picker (movie/image/image-sequence/sound/scene/mask/meta/adjustment/text/colour/effect))
- [ ] Add strips from file browser drag-drop, menu, and scene/camera references (slice 34: menu add + scene/camera reference fields live; file-browser drag-drop remains)
- [ ] Strip editing: cut (soft/hard), slip, slide, split, duplicate, lock, mute, rename, colour tag, move to channel (slice 34: soft/hard cut, slip, slide, split, duplicate, lock, mute, rename, colour tag, move channel/frame operators live)
- [ ] Retiming: retiming keys, freeze frame, speed factor, reverse, speed control effect strip (slice 34: retiming keys, freeze, speed, reverse + speed-control effect type live)
- [ ] Transitions: crossfade, gamma cross, wipe (single/double iris, clock), glow, transform, fade in/out (slice 34: crossfade fades + gamma-cross/wipe/glow/transform effect types live; iris/clock geometry remains)
- [ ] Effects strips: adjustment, colour, glow, Gaussian blur, transform, speed control, multicam (slice 34: adjustment/colour/glow/gaussian-blur/transform/speed/multicam effect strips with inputs live)
- [ ] Strip modifiers: colour balance, curves, hue correct, bright/contrast, mask, white balance, tonemap, sequencer tonemap (slice 34: all modifier types in model; colour-balance/curves/hue/bright-contrast/white-balance/tonemap evaluate, mask reference stored)
- [ ] Strip properties: blend mode/alpha, crop, transform (position/scale/rotation), crop/offset, proxy settings, cache settings, strip colour space, deinterlace, premultiply (slice 34: blend/alpha/crop/transform/proxy/cache/colour-space/deinterlace/premultiply model + blend evaluation live)
- [ ] Sound strips: waveform display, volume/pan keyframes, pitch, caching, scrubbing audio (slice 34: volume/pan keyframes + pitch + waveform peaks model, audio mix evaluation live; decoded playback/scrub remains)
- [ ] Text strips: font, size, colour, alignment, box, shadow, outline, wrap (slice 34: font/size/colour/alignment/box/shadow/outline/wrap model + visible-text evaluation live)
- [ ] Scene strips: scene camera, sequencer/scene time modes, render overrides (slice 34: scene camera, sequencer/scene time mode, render override fields live)
- [ ] Mask strips from tracking masks (§17); meta strips group/ungroup with animation (slice 34: mask strip + meta group/ungroup live; tracking masks §17, meta animation remains)
- [ ] Preview: scopes (histogram, waveform, vectorscope, luma), safe areas, metadata, proxy render sizes, cache display (slice 34: histogram/waveform/vectorscope/luma computed + safe-areas/metadata/proxy/cache settings live; preview surface remains)
- [ ] Sequencer render output to video/image sequence with audio mixdown (§15) (slice 34: plan ties to §15 render output + audio mixdown plan live; media encode remains)
- [ ] Markers, preview range, snap to strips/markers/current frame, magnetic timeline snapping (slice 34: markers, preview range, magnetic snap to strips/markers/current frame live)
- [ ] Copy/paste strips with animation; strip animation in dopesheet/graph editors (slice 34: copy/paste with strip data live; dopesheet/graph strip animation remains)
- [ ] Multicam selector strips; camera binding to markers (slice 34: multicam select operator + marker camera binding field live)

## 17. Motion Tracking & Masking

- [ ] Movie clip editor: clip open, proxy/timecode building, frame range, start frame, offset (slice 35: clip model source/range/start/offset/proxy/timecode/display-aspect/scopes/metadata/annotations live; decoded clip editor remains)
- [ ] Tracking markers: add, pattern/search size, track forward/backward, keyframe markers, clear track path (slice 35: markers, pattern/search size, keyframed markers, clear path live; pattern search over patches in engine)
- [ ] Track settings: motion model (translation, translation+rotation, translation+scale, affine, perspective), pattern matching (SAD, normalized cross-correlation), channels RGB/grayscale, normalize, mask (slice 35: all motion models fit least-squares, SAD+NCC matching, channels/normalize/mask settings live)
- [ ] Track refinement: refine markers, filter tracks by error/motion, join tracks, average tracks, copy tracks (slice 35: refine, filter by error, join, average, copy operators live)
- [ ] Camera solve: focal length/principal point/distortion (polynomial/Brown) estimation, keyframes A/B, tripod mode, refine solver options, solve error readout (slice 35: focal/principal-point/Brown distortion model, keyframes A/B, tripod, refine flags, solve error readout live; bundle adjustment remains)
- [ ] Scene setup from solve: camera, tracking scene empties, ground plane/floor alignment (set origin, floor, X/Y axis, scale, distance) (slice 35: origin/floor/axis/scale/camera setup model + operator live)
- [ ] Object tracking: solve object motion, parent objects to tracks, bundle adjustment (slice 35: parent-object field + track motion fits live; object bundle adjustment remains)
- [ ] 2D stabilization: translation/rotation/scale tracks, anchor frame, autoscale, influence (slice 35: translation/rotation/scale tracks, anchor, autoscale, influence transform live)
- [ ] Undistort footage render; distortion model display in clip editor (slice 35: Brown distort/undistort maths live; footage render remains)
- [ ] Mask mode: spline masks with feather points, parent to tracks, mask layers, blend modes, animation keyframes (slice 35: spline masks, feather points, parent-to-track offset, layers, blend modes, keyframes live)
- [ ] Mask in compositor and sequencer (§15, §16); mask rasterisation server-side (slice 35: mask rasterisation/coverage server-side live; compositor/sequencer wiring via mask strips §16)
- [ ] Grease-pencil annotations on clip; clip display aspects, scopes, metadata (slice 35: clip annotations + display aspect/scopes/metadata model live)
- [ ] Tracking data export: camera + points to Alembic/USD; import track data (slice 35: JSON + USD camera/points export and JSON import live; Alembic binary remains)

## 18. Scripting, Python-API Equivalent & Add-ons

- [ ] Scripting workspace: text editor, Python console equivalent, info log layout (§19) (slice 36: Scripting sidebar section (text editor + console + info log) live; dedicated workspace layout §19 remains)
- [ ] Text editor: syntax highlighting, line numbers, find/replace, templates menu, run script, register/unregister (slice 36: text data-blocks, highlight tokeniser, line count, find/replace, templates, run, register live)
- [ ] Console: autocomplete, history, namespace inspection of scene data (slice 36: console with persistent JSON namespace, bpy-path + namespace autocomplete, inspection readout live)
- [ ] API surface mirroring `bpy`: `data` (all data-blocks), `context` (scene, view layer, active/selected, mode), `ops` (every operator callable with properties), `types`, `props` (property definitions), `utils` (register class, previews, user resource), `path`, `app` (version, handlers, timers) (slice 36: bpy facade data/context/ops/types/props/utils/path/app live over scene data; full CPython bpy remains)
- [ ] Operators definable in scripts: poll, execute, invoke, modal, draw, properties, undo registration (slice 36: script operators with poll/properties/execute, undo-registered model, callable via bpy.ops live)
- [ ] Panels/menus/UI lists definable in scripts, registered into editor regions (slice 36: panel/menu/UI-list/gizmo-group class registration into registry live; region rendering §19 remains)
- [ ] Property groups, custom properties with update callbacks, RNA-style introspection (slice 36: property groups, typed props with validation, per-object custom properties, registry introspection live)
- [ ] App handlers: load/save pre/post, frame change, render pre/post, depsgraph update, undo/redo (slice 36: handler registry + firing for load/save/frame/render/depsgraph/undo/redo events live)
- [ ] Timers and modal operators for interactive tools (slice 36: timers with interval/repeat-return + ticking, modal operator model via registered operators live)
- [ ] Keymap registration from scripts; gizmo groups definable in scripts (slice 36: keymap registration from scripts + gizmo groups live)
- [ ] Sandboxed execution server-side: CPU/memory/time limits, file access confined to workspace, network policy, deterministic import allowlist (slice 36: sandboxed interpreter, import allowlist (bpy/math), step/output/time limits, no host access live)
- [ ] Script trust model: auto-run gate per file (§1), trusted scripts list, run-on-load preference (slice 36: auto-run master switch, trusted texts list, run-on-load gate live)
- [ ] Add-on manager: install from file/URL/repository, enable/disable, preferences per add-on, remove, update, categories, search, tags (slice 36: add-on manager install/update/enable/disable/remove, categories, search, preferences model live; remote download remains)
- [ ] Extension platform equivalent: manifest (id, version, permissions, platforms), repository index, update checks (slice 36: extension manifest validation (id/semver/permissions/platforms), repository index model live)
- [ ] Bundled add-ons parity set: Rigify, Node Wrangler, LoopTools, Bool Tool, Extra Objects, Extra Curves, Sapling Tree Gen, ANT Landscape, IvyGen, Cell Fracture, Real Snow, Dynamic Sky, Sun Position, MeasureIt, 3D Print Toolbox, Import Images as Planes, Copy Attributes, Edit Mesh Tools, Modifier Tools, Animation: Copy Global Transform, Corrective Shape Keys, Simplify F-Curves, Turnaround Camera, Stored Views, Screencast Keys, Material Library, Light Manager, Import/Export formats (§1) (slice 36: bundled catalogue (27 add-ons) with enable state live; executing third-party add-on code remains)
- [ ] Node Wrangler parity: preview node, lazy connect, mix node insert, frame selected, reload images, batch change blend type, texture setup (Ctrl+Shift+T) (slice 36: Node Wrangler core preview/frame/mix-insert/lazy-connect/reload/blend-cycle/texture-setup live)
- [ ] Script templates library: operator, panel, add-on, driver function, custom node, gizmo, keymap (slice 36: operator/panel/add-on/driver/custom-node/gizmo/keymap templates, all run in interpreter)
- [ ] API documentation browser in-app with search and examples (slice 36: API docs catalogue with search + examples in panel and evaluate readout live)
- [ ] Headless/batch mode: run script against scene server-side as a job with log output (slice 36: headless job runs with status/log records server-side live)
- [ ] Driver custom functions registered from scripts (§13) (slice 36: driver custom functions from scripts + expression registry, evaluation live)

## 19. Workspaces, Editors & Customisation

- [ ] Workspaces: Layout, Modelling, Sculpting, UV Editing, Texture Paint, Shading, Animation, Rendering, Compositing, Geometry Nodes, Scripting, plus 2D Animation, VFX (Motion Tracking, Masking), Video Editing (slice 37: 15 built-in workspaces with real area layouts live in Workspaces sidebar section)
- [ ] Add/duplicate/delete/reorder workspaces; workspace pinning of scene; filter add-ons per workspace (slice 37: add/duplicate/delete/rename/reorder, scene pin, per-workspace add-on filter live)
- [ ] Editor areas: split/join, swap, duplicate area into new Dockflow panel, area type picker with every editor type (slice 37: split/join/swap areas, duplicate into Dockflow panel registration, type picker live; drag splitters remain)
- [ ] Editor types: 3D Viewport, Image, UV, Shader, Geometry Node, Compositor, Texture Node, Timeline, Dope Sheet, Graph, NLA, Sequencer, Movie Clip, Spreadsheet, Outliner, Properties, File Browser, Asset Browser, Text, Console, Info, Preferences, Drivers (slice 37: 23 editor types catalogue live; several map to existing sidebar sections)
- [ ] Properties editor tabs: Tool, Render, Output, View Layer, Scene, World, Object, Modifiers, Particles, Physics, Constraints, Data, Material, Texture — context-sensitive per active object (slice 37: 14 properties tabs, context-sensitive by active object kind, live)
- [ ] Header, tool shelf, sidebar, status bar regions per editor with collapse and flip-side (slice 37: header/tool-shelf/sidebar/status-bar regions with collapse + flip-side live)
- [ ] Dockflow integration: panel contract, titlebar toolbar contributions, context menus, omnibar commands, sidebar inspector (§ plan) (slice 37: integration contract readout (toolbar/context/omnibar/sidebar contributions) live)
- [ ] Preferences: interface (resolution scale, line width, splash, tooltips, Python tooltips, developer extras), themes, keymap, add-ons, input, navigation, keymaps, system (memory, undo steps, compute devices), file paths, save/load, animation, editing (undo, grease pencil, sculpt), viewport (quality, text, gizmos), lights (studio lights, matcaps), colour management defaults (slice 37: preferences model (interface/theme/keymap/input/navigation/system/paths/save-load/animation/editing/viewport/lights/colour) live)
- [ ] Theme editor: every UI/viewport/node/sequencer/graph colour, theme presets, import/export theme XML/JSON (slice 37: theme colour map, 3 presets, JSON+XML import/export with validation live)
- [ ] Interface scaling, font size, custom UI font, mono font, text rendering (hinting, subpixel) (slice 37: resolution scale, font size, UI/mono font, hinting, subpixel preferences live)
- [ ] Studio light / matcap library management with custom HDR uploads (slice 37: studio-light/matcap library with custom HDR upload entries live; HDR decoding remains)
- [ ] Quick favourites menu (Q): add/remove operators and properties, per-mode lists (slice 37: quick favourites per mode live)
- [ ] Pie menus: shading (Z), pivot (.), orientation (,), snap (Shift+S), mode (Ctrl+Tab), proportional (O), transform (Alt+Space) equivalents (slice 37: 7 pie menus (shading/pivot/orientation/snap/mode/proportional/transform) with invoke live)
- [ ] Search menus: operator search (F3), menu search, node add search with fuzzy matching (slice 37: fuzzy operator/menu/node search live)
- [ ] Tooltips with operator name, description, shortcut, Python call (developer extras) (slice 37: tooltips with shortcut + Python call under developer extras live)
- [ ] Status bar: scene statistics, active tool hints, running job progress, memory, version (slice 37: status readout (objects/vertices/faces/triangles, tool hint, job, memory, version) live)
- [ ] Undo/redo, save state indicator, autosave indicator in header (slice 37: dirty/save/autosave indicators + layout undo/redo history live)
- [ ] Layout persistence per account (localStorage + Postgres) with workspace restore on reopen (slice 37: layout in scene document (Postgres per account, localStorage echo) + serialize/restore live)
- [ ] Multiple Dockflow panels editing the same scene stay in sync (viewport + shader + outliner) (slice 37: panel registry + revision sync + BroadcastChannel announce live)

## 20. Keyboard, Mouse & Input

- [ ] Blender keymap preset (industry-compatible preset option) with every binding from §2–§19 (slice 38: blender + industry-compatible presets, 87-binding catalogue across §2–§19 live; compound box stays open)
- [ ] Keymap editor: search by name/key, rebind, add/remove bindings, import/export keymap, restore defaults (slice 38: search by operator/label/chord/context, rebind/add/remove/toggle, JSON import/export, restore defaults live; compound box stays open)
- [ ] Modal keymaps per operator (transform confirm/cancel/axis/numeric entry) (slice 38: 7 modal keymaps (transform/knife/bevel/loop-cut/sculpt) confirm/cancel/axis/numeric-entry editable; compound box stays open)
- [ ] Numpad emulation; emulate 3-button mouse (Alt+LMB); left/right click select preference (slice 38: numpad emulation, Alt+LMB→MMB, left/right select preference live in resolution; compound box stays open)
- [ ] Mouse: drag threshold, tweak events, continuous grab, tablet pressure/tilt for brushes (slice 38: drag threshold/tweak/continuous-grab/tablet pressure+tilt preferences modelled; hardware events remain viewport; compound box stays open)
- [ ] Touch/trackpad: two-finger orbit/pan/zoom, pinch, rotate gesture, tap select (slice 38: touch orbit/pan/zoom/rotate + tap-select preferences modelled; gesture recognition remains viewport; compound box stays open)
- [ ] Spacebar action preference (play/tools/search); pie menu on drag toggle (slice 38: spacebar play/tools/search resolution + pie-on-drag toggle live; compound box stays open)
- [ ] Shortcut display in menus/tooltips follows current keymap and OS (Cmd/Ctrl) (slice 38: displayChord per OS preference (mac glyphs, Cmd→Ctrl on windows) in search readout + panel; compound box stays open)
- [ ] Conflict detection with Dockflow shell bindings; scene-panel focus scoping (slice 38: duplicate + shell-collision detection, unfocused panel resolves nothing; compound box stays open)
- [ ] Numeric input expressions in every field (units, functions, driver `#` prefix) (slice 38: safe evaluator, length/angle units, whitelisted functions, driver # prefix detected; compound box stays open)
- [ ] Drag values in number fields (scrub), shift precision, ctrl step, reset to default (Backspace) (slice 38: scrub maths shift 0.1x precision, ctrl step snap, reset-to-default live; compound box stays open)
- [ ] Colour picker fields: RGB/HSV/HSL, hex, eyedropper, palette, gamma-aware display (slice 38: RGB/HSV/HSL/hex conversions, palette, eyedropper sample, gamma-aware linear readout live; compound box stays open)

## 21. Performance & Large Scenes

- [ ] Viewport frame budget: 60 fps orbit on reference scene (1M tris, PBR materials) on a configured Mac browser (slice 39: frame-budget model (target fps, 1M-tri reference, documented cost coefficients, within/over verdict); live 60 fps measurement on a configured Mac remains; compound box stays open)
- [ ] Instancing renders 100k instances without per-instance draw calls (slice 39: instance groups by shared geometry signature — 100k instances collapse to 1 draw call in statistics/estimate (unit-tested); GPU instanced rendering remains viewport; compound box stays open)
- [ ] Evaluated-geometry streaming: per-object buffer diffs, compression, level-of-detail proxies while editing (slice 39: per-object chunk plan (chunk size, gzip/brotli estimate), LOD distance bands + proxy bytes; socket streaming remains runtime; compound box stays open)
- [ ] Simplify settings: subdiv levels, texture size limit, child particles, AO/volume steps, cull camera-frustum objects (slice 39: simplify model + plan — viewport/render subdiv caps, texture size limit applied per image, child-particle ratio, AO/volume steps, frustum-cull factor live; compound box stays open)
- [ ] Dependency graph: tagged updates only (transform-only edits skip geometry re-evaluation), parallel evaluation server-side (slice 39: tagged updates — transform-only edits skip geometry re-evaluation, parent-link dependents, parallel batches capped at worker count live; compound box stays open)
- [ ] Undo memory management: delta undo for mesh/sculpt strokes, step limit, memory readout (slice 39: delta-undo step ledger priced vs snapshot, step-limit + memory-budget eviction oldest-first, used/saved readout live; compound box stays open)
- [ ] Large-file open: progressive scene load with object streaming and placeholder bounds (slice 39: progressive load plan — visible-first batches, placeholder bounds, cumulative bytes live; compound box stays open)
- [ ] Texture streaming/mipmaps; image cache eviction with memory budget (slice 39: texture cache accounting with mip-chain bytes, budget, LRU/LFU eviction order from touch ledger live; GPU upload remains viewport; compound box stays open)
- [ ] Simulation/render/bake jobs: queue, priority, cancel, resume, progress streaming (§11, §15) (slice 39: job queue — priority order, max-concurrent slots, pause/resume/cancel/advance with progress live; worker execution remains runtime; compound box stays open)
- [ ] Background save and autosave without viewport hitch (slice 39: background-save + autosave interval settings modelled; background file writes remain runtime; compound box stays open)
- [ ] Panel chunk lazy-loads; shell bundle size measured with 3D panel closed (slice 39: panel lazy-load toggle modelled; bundle measurement remains verify, no budget gate; compound box stays open)
- [ ] WebGPU renderer path with WebGL2 fallback feature matrix documented in plan (slice 39: renderer path auto/webgpu/webgl2 with 10-feature WebGPU-vs-WebGL2 matrix live; WebGPU renderer remains viewport; compound box stays open)
- [ ] Deterministic evaluation: same scene state yields identical evaluated geometry hashes (slice 39: deterministic evaluated-summary hash (FNV-1a+cyrb53), stable for same state, changes with scene (unit-tested); compound box stays open; compound box stays open)
- [ ] Collaboration: presence, remote selection, operator-level sync, conflict resolution server-side (slice 39: presence join/leave/select + remote-selection model, deterministic last-writer/actor-tiebreak conflict resolution live; live multi-client sync remains runtime; compound box stays open)

## 22. Accessibility

- [ ] Full keyboard operation: every operator reachable via search/menu/keymap
- [ ] Focus indicators and focus order across editor regions; skip-to-viewport shortcut
- [ ] Screen-reader announcements: mode changes, selection counts, active object, operator results, render progress
- [ ] Outliner/properties/spreadsheet exposed as accessible tree/grid semantics
- [ ] Colour-blind safe selection/axis/face-orientation palettes; theme contrast presets (WCAG 2.2 AA UI text)
- [ ] Reduced-motion respect: gizmo/overlay animation follows Dockflow motion setting
- [ ] Scalable UI (resolution scale, font size) without layout breakage at 200%
- [ ] Pointer alternatives: click-drag threshold settings, sticky keys for modal operators, dwell select option
- [ ] Captions/transcripts for sequencer audio preview where media carries them
- [ ] Alt text / description fields on objects, materials, assets for assistive readout

## 23. Internationalisation (EN/CS/SK)

- [ ] All UI strings through i18next with EN source, CS and SK translations complete
- [ ] Operator names/descriptions, tooltips, menus, preferences translated
- [ ] Number/unit formatting per locale (decimal separator, metric/imperial, angle degrees/radians)
- [ ] Unit system: metric, imperial, none; length/area/volume/mass/time display units, unit scale
- [ ] Date/time and file-size formatting per locale in file browser and render stamp
- [ ] Keyboard layouts CS/SK: shortcuts follow physical keys with layout-aware labels
- [ ] Text object and sequencer text shaping for CS/SK diacritics with bundled fonts
- [ ] Translation completeness check in verify (missing-key report per locale)

## 24. Verification & Round-Trip Fidelity

- [ ] Fixture corpus: Blender-authored scenes covering every section above (mesh, sculpt, rig, animation, nodes, physics, grease pencil, sequencer, tracking)
- [ ] `.blend` round-trip harness: Blender → Dockflow → Blender, data-block diff report
- [ ] glTF/FBX/USD/Alembic round-trip harness with geometry/material/animation diff thresholds
- [ ] Render diff harness: reference scene renders vs Blender Eevee/Cycles within tolerance
- [ ] Operator test suite: each operator exercised headlessly against fixture scenes server-side
- [ ] Viewport interaction tests: orbit/select/transform/sculpt stroke via headless browser
- [ ] Performance regression scene with measured frame-time and evaluation-time (§21)
- [ ] Each box flipped only with a named verification (fixture/test/manual date)
- [ ] Regression run on every engine change (server-side test suite + parity counts in verify)
