# Plan + contract: Blender-parity 3D editor panel

Status: slice 28 implemented 2026-12-27 (§10 particles & hair core.
Contract: `.agents/notes/plans/blender-particles.md` — per-object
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
Contract: `.agents/notes/plans/blender-geometry-nodes.md` — geometry node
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
nodes. Contract: `.agents/notes/plans/blender-world-light.md` — scene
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
projection). Slice 25 implemented 2026-12-27 (§8 shader node groups.
Contract: `.agents/notes/plans/blender-node-groups.md` — scene document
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
+ `activePaintSlot`, channels baseColor|roughness|metallic|
normal|emission, blend mix|multiply|add|subtract|overlay|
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
+ uploaded image (bounded grayscale grid, bilinear), tiled /
stencil / 3D mapping, rotation/offset/strength/invert, applied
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
+ cyclic + endpoint interpolation + per-point weights, patch/
cylinder/sphere/torus presets (evaluated radii/areas analytic-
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
+ viewport/render resolution, name-prefix family sharing with the
basis object owning the surface, wire/bounds display, element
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
objects, curve pen/draw tools, multi-object editing. Parity checklist: `.agents/notes/requirements/blender.md` (715 boxes,
slice-1/2 items partial, none flipped until full parity behaviour
verifies).

## Goal

A Dockflow panel with Blender parity: modelling, sculpting, UV, shading,
geometry nodes, particles/hair, physics, rigging, animation, Grease
Pencil, rendering/compositing, video sequencer, motion tracking, and a
scripting/add-on surface — inside the Dockflow shell (titlebar toolbar,
context menus, keybinding registry, omnibar, per-account persistence),
with authoritative processing on the server per ADR-0017.

## Current state (audit, 2026-12-27)

- `three` 0.180 + `@types/three`, `@react-three/fiber` 9 and
  `@react-three/drei` 10 are already dependencies, used by React Bits
  vendor components (ModelViewer with glTF/FBX/OBJ loaders, BlobCursor,
  Lanyard). The shell bundle stays clean because those components load
  lazily; a 3D editor panel follows the same lazy-chunk rule.
- Panels register toolbar/context/keybinding/omnibar contributions;
  content-only panels with in-panel sidebars/inspectors are the
  established shape (Document, Diagram).
- Server: Bun + tRPC + Postgres (embedded cluster) + websocket; heavy
  work (pandoc/Typst/pdf) already runs server-side with job-style
  request/response. Binary payloads travel base64 over tRPC today;
  the terminal proves binary websocket frames for latency paths.
- The VM has CPU only for rendering purposes; a configured Mac browser is
  the GPU surface. Dev client reaches the Mac over a reverse SSH tunnel
  (terminal echo RTT measured 1–10 ms on the VM side; tunnel adds its
  own round trip on top).

## 1. Panel contract

- Panel id `blender:<sceneId>`; one panel per open scene, several panels
  may view one scene (viewport + shader editor + outliner) and stay in
  sync through the server scene session (§4).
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
- Loading: lazy panel chunk, idle-prefetched; skeleton with scene name
  and object count while evaluated buffers stream in. Shell bundle
  budget is unchanged with the panel closed.

## 2. Scene / document model

Authoritative model lives on the server. The client holds a view model:
evaluated geometry buffers, selection, camera, gizmo/brush state.

```ts
interface SceneDocument {
  schemaVersion: number            // migrates forward, one step per version
  id: string; name: string
  scenes: Scene[]; activeSceneId: string
  dataBlocks: Record<DataBlockId, DataBlock>
  libraries: LibraryRef[]          // linked external files
  assets: AssetMeta[]
}
type DataBlock =
  | ObjectBlock | MeshBlock | CurveBlock | SurfaceBlock | MetaballBlock
  | TextBlock | ArmatureBlock | LatticeBlock | CameraBlock | LightBlock
  | SpeakerBlock | VolumeBlock | PointCloudBlock | GreasePencilBlock
  | MaterialBlock | TextureBlock | ImageBlock | WorldBlock
  | CollectionBlock | ActionBlock | NodeTreeBlock | BrushBlock
  | MovieClipBlock | MaskBlock | SoundBlock | PaletteBlock
interface DataBlockBase {
  id: string                       // stable UUID, survives rename
  name: string                     // unique per type, Blender .001 suffixing
  users: number; fakeUser: boolean
  customProperties: CustomProperty[]
  animation?: AnimationData         // action, NLA tracks, drivers
  library?: LibraryRef             // linked origin, override map
}
```

- Geometry: mesh = half-edge topology + attribute tables per domain
  (point, edge, face, face-corner) with typed columns (float, int,
  bool, vector, colour, string). Curves = splines with per-point
  attributes; volumes = grid references; Grease Pencil = layers of
  strokes with per-point attributes. One attribute system serves mesh,
  curves, point clouds, instances and geometry nodes.
- Dependency graph: nodes are data-blocks + modifier/constraint/driver
  stages; edits tag dirty stages; evaluation produces evaluated objects
  (final geometry buffers + instance lists + material assignment) per
  view layer. Transform-only edits re-evaluate matrices only.
- Operators are the only mutation path. Every operator is a typed,
  serialisable record `{ id, properties, selectionSnapshot }` executed
  server-side, logged for undo/redo, replayable for collaboration and
  scripting. Undo stores operator inverses / data deltas (stroke deltas
  for sculpt), capped by step count and memory budget.
- Storage: Postgres rows for document metadata, data-block JSON, and
  operator log; large binary payloads (geometry buffers, images, caches,
  render output) as content-addressed blobs on server disk referenced
  from Postgres. Native file export is a zip container
  (`scene.json` + `buffers/` + `images/`) with a versioned manifest.
- IDs and names: UUID identity, Blender-style unique naming, rename
  propagates by id reference everywhere (drivers, constraints, nodes).

## 3. Viewport architecture

- Renderer abstraction `ViewportRenderer` with one implementation per
  §7 D1 decision; the editor core speaks in evaluated buffers, never in
  renderer scene-graph objects. React owns chrome and inspectors; the
  viewport canvas is imperative (buffers, gizmos, overlays updated
  outside React render).
- Buffer streaming: server sends evaluated geometry as binary frames
  (positions, normals, UVs, colour, indices, instance matrices) keyed
  by object id + evaluation version; the client uploads to GPU buffers
  and swaps atomically per object. Draco/meshopt compression on the
  wire for large buffers (§7 D7).
- Picking: GPU ID-buffer pass (object/element ids) for click/box/lasso
  selection at any scene size; CPU BVH raycast for snapping, knife and
  brush projection against the view-model copy.
- Overlays: grid, axes, cursor, origins, relationship lines, normals,
  face orientation, wireframe, statistics — drawn as line/point passes
  above the shaded pass, theme-coloured.
- Gizmos: transform gizmo + tool gizmos rendered in-viewport with
  hit-testing in screen space; modal operators (G/R/S, bevel, loop cut,
  knife) run as client state machines feeding §4 tiers.
- Materials in viewport: Principled BSDF node graphs compile to the
  renderer's PBR material (subset mapping table in §8); material
  preview and rendered shading modes add environment lighting, shadows,
  AO, bloom and depth of field per the Eevee-equivalent checklist.
- Multiple viewports share one buffer store; each viewport keeps its
  own camera, shading, overlays, local collections and view layer.

## 4. Server-processing split and latency

Authoritative on the server: scene state, operator execution, undo,
dependency-graph evaluation, geometry kernels (boolean, remesh,
decimate, subdiv), geometry-nodes evaluation, simulation (physics,
particles, hair dynamics, fluid/smoke), baking (textures, caches,
geometry nodes), path tracing, compositing, tracking solves, sequencer
rendering, every import/export conversion, scripting execution.

Client interaction tiers (the honest split — a pointer event that waits
for a server round trip before painting misses the 16.7 ms frame budget
as soon as tunnel RTT + evaluation exceeds one frame, which sculpt and
modal modelling hit immediately):

| Tier | Work | Budget |
| --- | --- | --- |
| T0 client echo | camera orbit/pan/zoom, gizmo drag transform of evaluated buffers, selection highlight, brush cursor, overlay updates | same frame |
| T1 client prediction | modal transform of selected elements (proportional weights precomputed server-side per selection), sculpt stroke displacement on the local buffer copy, paint stroke colour, curve handle drag | same frame, reconciled |
| T2 server operator | operator commit on release / coalesced during drag (≤ 30/s), full re-evaluation, evaluated-buffer diff stream back | RTT + evaluation; client prediction covers the gap |
| T3 server job | render, simulation bake, texture bake, tracking solve, export, script run: queued, progress-streamed, cancellable, resumable | seconds–hours, frame/tile streaming |

- Reconciliation: every T1 prediction carries the evaluation version it
  started from; server diffs for a newer version replace predicted
  buffers wholesale per object. Divergence is visible only as a
  correction snap, bounded by keeping T2 coalescing tight during drags.
- Transport: one websocket per scene session; JSON control frames +
  binary buffer frames (terminal-proven pattern); tRPC for CRUD, file
  import/export upload/download, job management.
- Collaboration rides the same operator log: remote operators apply
  server-side in order, presence/selection broadcast as control frames.
- Offline: T0/T1 keep working on the view model; operators queue and
  replay on reconnect with server-side conflict resolution.

## 5. File formats

| Format | Direction | Route (§7 D5/D7) |
| --- | --- | --- |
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

Mapping fidelity per format is a table in the slice that lands it:
which data survives (materials, skinning, shape keys, animation,
custom properties, node graphs) and which converts (node graph →
Principled parameters for glTF/FBX/USD preview surface).

## 6. Sequencing (viewport + modelling first)

Each slice flips its parity boxes only with verification (§8). Slices
land top-down through `.agents/notes/requirements/blender.md` sections.

0. **Decisions + spikes.** The maintainer picks D1–D7 (§7). Spikes: viewport
   orbit/select/transform on a 1M-tri glTF; sculpt stroke T1 prediction
   over the tunnel with RTT measurement; headless Blender bridge import
   of a fixture `.blend`. Add `blender` to the verify parity list.
1. **Panel + viewport + object mode** (§1–§3 of parity): panel contract,
   scene model, operator log, primitives, transforms/gizmos/snapping,
   collections/outliner, native save/load, glTF import/export.
2. **Mesh modelling** (§4–§5): edit mode, extrude/bevel/loop cut/knife/
   inset/bridge, proportional editing, mirror, curves/text/metaballs.
3. **Modifiers + constraints** (§3 stacks): full modifier list on the
   dependency graph, constraint stack, drivers groundwork.
4. **UV + shading + texture paint** (§7–§8): unwrap/pack, shader node
   editor, Principled viewport materials, image editor, baking.
5. **Sculpt + retopology** (§6): brushes, dyntopo, multires, remesh,
   face sets, masks, retopo tools, high-to-low baking.
6. **Geometry nodes** (§9): field system, node library, simulation/
   repeat/foreach zones, spreadsheet, tool node groups.
7. **Rigging + animation** (§12–§13): armature, weight paint, pose
   library, timeline/dope sheet/graph/NLA, drivers, shape keys.
8. **Particles/hair + physics** (§10–§11): emitters, hair curves +
   grooming, rigid/soft/cloth, fluid/smoke, dynamic paint, ocean.
9. **Grease Pencil** (§14): draw/edit/sculpt strokes, layers, modifiers,
   line art, 2D animation workspace.
10. **Rendering + compositor** (§15): Eevee-equivalent viewport render,
    path-tracing job service, passes/cryptomatte, compositor nodes,
    sequencer-grade colour management.
11. **Sequencer + tracking** (§16–§17): strips/effects/proxies, movie
    clip tracking, camera solve, masking, stabilization.
12. **Scripting + add-ons** (§18): API surface, sandboxed execution,
    add-on manager, bundled add-on parity set, extension manifest.

## 7. Dependency decisions for the maintainer

Every item: options, trade-offs, recommendation. Implementation starts
after the maintainer picks; defaults below are the recommended path.

### D1 — Viewport renderer

- **three.js (already installed)** — WebGL2 today, WebGPURenderer
  progressive path, huge loader/material ecosystem, R3F/drei already in
  tree. Editor core uses imperative three (buffer-level control);
  R3F stays for vendor components. Gizmo/picking/overlay machinery is
  ours to build on top.
- **Babylon.js** — batteries included (gizmos, node material editor,
  physics integration, WebGPU), strong glTF. Costs: a second engine
  beside three in the same app, larger chunk, material model still
  needs Principled mapping, editor machinery still mostly ours.
- **Custom WebGPU renderer** — exact control (ID picking, overlays,
  compute sculpt/paint, path tracing in one stack). Costs: material/
  shader system, loaders, shadows, post chain all from scratch;
  WebGPU availability varies by browser, WebGL2 fallback doubles work.
- **Recommendation: three.js**, imperative core, WebGL2 baseline with
  WebGPURenderer adopted per-feature as it matures in three.

### D2 — Mesh kernel

- **Custom half-edge kernel (TypeScript, server)** — ngons, attributes,
  seams/creases/sharp data, edit-mode operators, dyntopo all native to
  the model in §2. Robust booleans are the hard part.
- **manifold-3d (WASM)** — robust manifold booleans and mesh repair;
  triangulated manifold input/output, attribute/ngon data rides outside
  it. Server-side WASM fits the Bun host.
- **OpenCascade / CGAL-class kernels** — CAD-grade B-rep, heavy native
  dependency, model mismatch with polygon modelling.
- **Recommendation: custom half-edge kernel authoritative +
  manifold-3d server-side for boolean/remesh robustness.**

### D3 — Physics

- **Rapier (WASM)** — fast rigid bodies, joints, CCD, character
  controller, deterministic stepping, active maintenance, JS/TS API.
  Soft body/cloth are outside its scope.
- **cannon-es** — pure JS, small; solver quality and performance trail
  Rapier, maintenance is minimal.
- **Ammo.js (Bullet WASM)** — rigid + soft body + cloth in one engine;
  large, dated build, awkward API, determinism weaker.
- **Jolt (WASM)** — excellent rigid-body performance; younger JS
  bindings.
- **Recommendation: Rapier for rigid bodies + custom XPBD cloth/soft
  solver server-side** (cloth parity needs sewing/pressure/self-collision
  control anyway); Ammo stays the fallback if soft-body parity gates on
  Bullet behaviour.

### D4 — Path tracing (Cycles parity)

- **Headless Blender + Cycles server-side** — true Cycles output,
  `.blend` fidelity, every shader node exact. Costs: Blender install
  on the VM (large), CPU-only rendering on this VM (slow at production
  samples), GPL process boundary to respect (separate process, file
  exchange), version pinning.
- **Custom path tracer** (WebGPU compute client-side, or server CPU) —
  integrated with scene model and viewport; years of work to approach
  Cycles feature depth (volumes, hair, SSS, caustics, guiding).
- **three-gpu-pathtracer-class library** — quick viewport path tracing
  for material preview; feature subset (no full node graphs, volumes,
  hair parity).
- **Recommendation: tiered** — Eevee-equivalent realtime viewport (D1),
  library path tracer for rendered-preview shading, headless Cycles as
  the final-render job service. Custom tracer only if Cycles service
  limits bite in practice.

### D5 — `.blend` format strategy

- **Direct `.blend` parser** — SDNA struct layouts per Blender version;
  reading geometry/materials is feasible, full fidelity (node graphs,
  drivers, animation, grease pencil) tracks Blender internals forever.
- **glTF-native internal model** — interchange-first; loses Blender-only
  data (modifiers, constraints, node graphs, grease pencil) by design.
- **Own scene model + headless Blender bridge** — Blender converts
  `.blend` ↔ interchange (USD/glTF + sidecar JSON for Blender-only
  data) server-side; export reverses it. Fidelity bounded by the
  sidecar mapping, which grows slice by slice.
- **Recommendation: own scene model (§2) + headless Blender bridge for
  `.blend` import/export** (shared with D4), glTF/USD as interchange,
  direct parser only for file metadata/thumbnail preview.

### D6 — Sculpting data structures

- **Half-edge + BVH/spatial hash (server authoritative, client mirror
  for T1)** — dyntopo split/collapse, multires levels as subdivision
  hierarchy, masks/face sets as attribute columns, stroke-delta undo.
- **Voxel SDF sculpting** — robust booleans/remesh feel, loses crisp
  topology control and multires workflow.
- **GPU compute sculpting (WebGPU)** — fastest strokes; authoritative
  state then lives client-side, against the server rule.
- **Recommendation: half-edge + BVH**, voxel remesh as an operator,
  GPU acceleration later inside the T1 prediction tier.

### D7 — Supporting libraries (flagged as a bundle)

- Picking/snapping BVH: `three-mesh-bvh` (client) vs custom (shared
  client/server). Recommend custom shared BVH over attribute buffers.
- Buffer compression: meshoptimizer + Draco encoder/decoder (WASM).
- Textures: KTX2/Basis transcoder for GPU-compressed streaming.
- Colour: OpenColorIO (WASM or server native) for AgX/Filmic/ACES
  parity; three colour management covers the viewport subset first.
- Denoise: OpenImageDenoise binary server-side for path-traced output.
- Media: ffmpeg server-side (sequencer, proxies, video output, audio).
- Format libraries: ufbx or assimp (FBX), OpenUSD tools (USD), Alembic
  library — server binaries/WASM, each pinned and sandboxed like
  pandoc/Typst today.
- Node editor UI: reuse React Flow (Diagram) vs custom canvas editor
  for shader/geometry/compositor graphs. Recommend evaluating React
  Flow first (already in tree, Dagre layout), custom only on measured
  limits with 500+ node graphs.

## 8. Verification

- Fixture corpus: Blender-authored scenes per parity section, stored
  with the repo test fixtures; each slice adds its fixtures before its
  boxes flip.
- Round-trip harnesses: `.blend` via the bridge (data-block diff),
  glTF/FBX/USD/Alembic (geometry/material/animation diff thresholds),
  native format (exact).
- Operator tests: headless server-side execution against fixtures,
  asserting evaluated-geometry hashes (deterministic evaluation, §2).
- Viewport tests: headless browser (pwtest) orbit/select/transform/
  sculpt-stroke flows with screenshot + frame-time measurement;
  reference scene budget 60 fps orbit at 1M triangles on the Mac
  client, panel-open skeleton under 100 ms from prefetched chunk.
- Render diffs: fixture scenes rendered through the job service vs
  Blender Eevee/Cycles references within stated tolerance per pass.
- `bun run verify` gains the `blender` parity count in slice 0; rising
  checked count is the progress claim, per ADR-0022.
- i18n completeness (EN/CS/SK missing-key report) joins verify when
  the first UI strings land.

## 9. Hard limits and parity gates

Stated as gates: the parity claim for each area holds when its gate
passes, and the checklist box flips at that point.

- **Cycles parity gate:** final-render output matches Cycles on the
  fixture corpus (materials, volumes, hair, SSS, caustics, passes).
  The headless-Cycles service (D4) passes this gate by construction;
  CPU-only VM rendering sets the practical sample/resolution envelope,
  and render jobs expose progress, cancel and resume inside it.
- **Add-on ecosystem gate:** add-ons written against this panel's API
  (§18 of parity) install, enable and run sandboxed; the bundled
  add-on parity set ships built-in. Third-party Blender add-ons run
  through the headless Blender bridge as batch jobs, with results
  imported back — interactive `bpy` add-on hosting is its own product
  surface, scoped separately if the maintainer wants it.
- **Python API gate:** the API mirrors `bpy` shape (`data`, `context`,
  `ops`, `types`, `props`, handlers, timers) with Dockflow semantics;
  scripts target this API. Exact `bpy` binary compatibility is the
  bridge's job (D5), measured by the round-trip harness.
- **FBX gate:** FBX fidelity is bounded by the chosen library (D7);
  the mapping table in slice 1 states what survives, and glTF/USD are
  the recommended interchange formats.
- **Browser GPU gate:** WebGL2 is the baseline feature matrix;
  WebGPU features (compute sculpt prediction, path-traced preview)
  light up per-browser capability detection with identical scene
  results.
- **Latency gate:** T1 prediction keeps sculpt/modal modelling at
  frame rate over the tunnel; measured RTT from the slice-0 spike sets
  the T2 coalescing rate and the prediction horizon.

## 10. Open decisions for the maintainer

1. D1 renderer: three.js (recommended) / Babylon.js / custom WebGPU.
2. D2 mesh kernel: custom half-edge + manifold-3d (recommended).
3. D3 physics: Rapier + custom XPBD cloth/soft (recommended) / Ammo.
4. D4 path tracing: tiered with headless Cycles service (recommended).
5. D5 `.blend`: own model + headless Blender bridge (recommended).
6. D6 sculpting: half-edge + BVH (recommended).
7. D7 supporting bundle: BVH, meshopt/Draco, KTX2, OpenColorIO,
   OpenImageDenoise, ffmpeg, ufbx/assimp, OpenUSD, Alembic, React Flow
   evaluation for node editors.
8. Headless Blender on the VM: install size, version pinning, and
   CPU-render envelope accepted as the D4/D5 service host.
9. Native format name/extension (`.dockblend` placeholder in §5).
