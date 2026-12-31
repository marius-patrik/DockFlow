# Geometry Nodes core (slice 27, parity §9) <!-- req:blender-geometry-nodes-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:blender-geometry-nodes-0002 -->

## Goal <!-- req:blender-geometry-nodes-0003 -->

First-class Geometry Nodes: a node-group data-block evaluated <!-- req:blender-geometry-nodes-0004 -->
server-side as a modifier, with typed sockets, field evaluation,
instances, named attributes, a spreadsheet readout and node
warnings — the foundation every later §9 slice (curve/point/volume
node breadth, simulation/repeat/foreach zones, tool groups) builds
on. No new dependencies; the engine is pure TypeScript in
`packages/client/src/lib/blender/geometry-nodes.ts`, shared by server evaluation
(authoritative) and the client viewport echo, exactly like the
modifier stack and shader evaluator.

## Data model (scene document) <!-- req:blender-geometry-nodes-0005 -->

- `geometryNodeGroups: BlenderGeometryNodeGroup[]` data-blocks: <!-- req:blender-geometry-nodes-0006 -->
  `{ id, name, fakeUser, interface: { inputs, outputs }, nodes,
  links }`. Interface sockets are typed
  (`geometry|float|int|bool|vector|color|string|material|object`)
  with defaults + tooltips; the first geometry input/output pair is
  the modifier pass-through, further inputs are exposed in modifier
  properties and editable per modifier instance.
- Node: `{ id, type, name, x, y, muted?, inputs, props }` — socket <!-- req:blender-geometry-nodes-0007 -->
  default values ride on the node (float/int/bool/vector/colour as
  `number|Vec3|boolean`, string/material/object as `string`), enum
  choices in `props`. Links mirror the shader graph shape.
- Modifier: `{ type: 'geometryNodes', groupId, inputs }` in the <!-- req:blender-geometry-nodes-0008 -->
  existing stack; evaluation order, show viewport/render and apply
  behave like every other modifier. Missing group = pass-through
  with a warning, never a crash.

## Evaluation contract <!-- req:blender-geometry-nodes-0009 -->

- Geometry value: `{ mesh, attributes, instances }` where <!-- req:blender-geometry-nodes-0010 -->
  attributes are named columns `{ domain: point|face|instance,
  type, values }` and instances carry a source mesh + transform +
  per-instance attribute values. Realize Instances bakes instances
  into the mesh (transform applied, attributes carried onto points
  when names collide-free).
- Fields: a field socket value is a function of the element context <!-- req:blender-geometry-nodes-0011 -->
  `{ index, position, normal, attributes }`; scalar/vector/colour/
  bool fields broadcast, and implicit conversion follows Blender
  (float→vector/colour splat, vector→float length is *not*
  implicit — explicit nodes only, bool→float 0/1, int→float).
  Field nodes (Position, Index, ID, Normal, Named Attribute,
  Random Value) produce fields; geometry nodes consume them per
  element on the point domain (face domain for Store Named
  Attribute when selected).
- Deterministic: seeded hashing for Random Value and point <!-- req:blender-geometry-nodes-0012 -->
  distribution; same document + inputs = same geometry, so server,
  viewport echo, glTF export and baking agree.
- Caps: evaluated vertices/instances are capped with a warning <!-- req:blender-geometry-nodes-0013 -->
  rather than unbounded allocation (instance count, distribution
  density, duplicate count).
- Warnings + timing: evaluation returns per-node warnings <!-- req:blender-geometry-nodes-0014 -->
  (missing group/attribute/object, cap hit, type mismatch coerced)
  and per-node element counts; the spreadsheet readout exposes
  point/face/instance domains with attribute columns (capped rows).

## Node catalogue (this slice) <!-- req:blender-geometry-nodes-0015 -->

- Input: Group Input, Position, Index, ID, Normal, Named <!-- req:blender-geometry-nodes-0016 -->
  Attribute, Scene Time, Is Viewport, Object Info (location/scale
  of a scene object), Self Object name.
- Output: Group Output, Viewer (pass-through + spreadsheet <!-- req:blender-geometry-nodes-0017 -->
  capture), Warning (message when its bool field is true).
- Primitives: Cube, Grid, UV Sphere, Cylinder, Cone, Circle, <!-- req:blender-geometry-nodes-0018 -->
  Points (grid of points as vertices).
- Geometry: Join Geometry, Transform Geometry, Set Position, <!-- req:blender-geometry-nodes-0019 -->
  Delete Geometry (selection field), Separate Geometry,
  Duplicate Elements (point domain), Merge by Distance,
  Bounding Box, Realize Instances, Geometry to Instance,
  Set Shade Smooth, Set Material Index.
- Points/instances: Distribute Points on Faces (seeded, density + <!-- req:blender-geometry-nodes-0020 -->
  seed, normal-aligned attribute), Instance on Points (selection,
  scale/rotation fields), Rotate/Scale/Translate Instances,
  Instances to Points.
- Attribute: Store Named Attribute, Remove Named Attribute, <!-- req:blender-geometry-nodes-0021 -->
  Capture Attribute (point domain), Attribute Statistic
  (mean/min/max/sum over a field), Sample Index.
- Utilities: Value, Vector, Math, Vector Math, Boolean Math, <!-- req:blender-geometry-nodes-0022 -->
  Compare, Switch, Random Value, Map Range, Clamp, Combine XYZ,
  Separate XYZ, Combine Colour, Separate Colour, String join is
  deferred with the string node set.

## Procedures (auto-MCP) <!-- req:blender-geometry-nodes-0023 -->

`blender.geometryNodeGroups` (list + catalogue), <!-- req:blender-geometry-nodes-0024 -->
`blender.geometryNodeEvaluate` (evaluate a group/modifier against
an object: geometry stats, spreadsheet, warnings, timings),
`blender.geometryNodeOperator` (create/duplicate/rename/delete/
fake-user/purge groups; tree operators add/remove/duplicate/mute/
link/unlink/setInput/setProp/move/autoLayout; interface
add/remove/rename socket). Modifier add/remove/move/apply reuse
the existing modifier procedures.

## Panel <!-- req:blender-geometry-nodes-0025 -->

Geometry Nodes sidebar section: group list + create, modifier <!-- req:blender-geometry-nodes-0026 -->
exposed inputs for the selected object, searchable node add menu,
node list with socket editors + link pickers (same machinery as
the shader editor), spreadsheet table, warnings + counts readout.
Canvas drag-link editing remains with the shared node-editor
machinery item, as in §8.

## Remains after this slice <!-- req:blender-geometry-nodes-0027 -->

Curve/volume/grease-pencil node breadth, simulation/repeat/ <!-- req:blender-geometry-nodes-0028 -->
foreach/closure zones, tool node groups, raycast/proximity/sample
nearest, mesh boolean/extrude/subdivide nodes, spreadsheet
pinning/filter, node timing overlay in the editor canvas, named
attributes into shader Attribute node + glTF export.
