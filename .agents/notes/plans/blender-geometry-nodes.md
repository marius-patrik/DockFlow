# Plan + contract: Geometry Nodes core (slice 27, parity §9)

Status: implemented 2026-12-27 (unit tests 11/11, blender-smoke geometry + MCP checks ok). Stacked on slice 26
(`agent/blender-parity-slice26`, world + light shader nodes).

## Goal

First-class Geometry Nodes: a node-group data-block evaluated
server-side as a modifier, with typed sockets, field evaluation,
instances, named attributes, a spreadsheet readout and node
warnings — the foundation every later §9 slice (curve/point/volume
node breadth, simulation/repeat/foreach zones, tool groups) builds
on. No new dependencies; the engine is pure TypeScript in
`packages/client/src/lib/blender/geometry-nodes.ts`, shared by server evaluation
(authoritative) and the client viewport echo, exactly like the
modifier stack and shader evaluator.

## Data model (scene document)

- `geometryNodeGroups: BlenderGeometryNodeGroup[]` data-blocks:
  `{ id, name, fakeUser, interface: { inputs, outputs }, nodes,
  links }`. Interface sockets are typed
  (`geometry|float|int|bool|vector|color|string|material|object`)
  with defaults + tooltips; the first geometry input/output pair is
  the modifier pass-through, further inputs are exposed in modifier
  properties and editable per modifier instance.
- Node: `{ id, type, name, x, y, muted?, inputs, props }` — socket
  default values ride on the node (float/int/bool/vector/colour as
  `number|Vec3|boolean`, string/material/object as `string`), enum
  choices in `props`. Links mirror the shader graph shape.
- Modifier: `{ type: 'geometryNodes', groupId, inputs }` in the
  existing stack; evaluation order, show viewport/render and apply
  behave like every other modifier. Missing group = pass-through
  with a warning, never a crash.

## Evaluation contract

- Geometry value: `{ mesh, attributes, instances }` where
  attributes are named columns `{ domain: point|face|instance,
  type, values }` and instances carry a source mesh + transform +
  per-instance attribute values. Realize Instances bakes instances
  into the mesh (transform applied, attributes carried onto points
  when names collide-free).
- Fields: a field socket value is a function of the element context
  `{ index, position, normal, attributes }`; scalar/vector/colour/
  bool fields broadcast, and implicit conversion follows Blender
  (float→vector/colour splat, vector→float length is *not*
  implicit — explicit nodes only, bool→float 0/1, int→float).
  Field nodes (Position, Index, ID, Normal, Named Attribute,
  Random Value) produce fields; geometry nodes consume them per
  element on the point domain (face domain for Store Named
  Attribute when selected).
- Deterministic: seeded hashing for Random Value and point
  distribution; same document + inputs = same geometry, so server,
  viewport echo, glTF export and baking agree.
- Caps: evaluated vertices/instances are capped with a warning
  rather than unbounded allocation (instance count, distribution
  density, duplicate count).
- Warnings + timing: evaluation returns per-node warnings
  (missing group/attribute/object, cap hit, type mismatch coerced)
  and per-node element counts; the spreadsheet readout exposes
  point/face/instance domains with attribute columns (capped rows).

## Node catalogue (this slice)

- Input: Group Input, Position, Index, ID, Normal, Named
  Attribute, Scene Time, Is Viewport, Object Info (location/scale
  of a scene object), Self Object name.
- Output: Group Output, Viewer (pass-through + spreadsheet
  capture), Warning (message when its bool field is true).
- Primitives: Cube, Grid, UV Sphere, Cylinder, Cone, Circle,
  Points (grid of points as vertices).
- Geometry: Join Geometry, Transform Geometry, Set Position,
  Delete Geometry (selection field), Separate Geometry,
  Duplicate Elements (point domain), Merge by Distance,
  Bounding Box, Realize Instances, Geometry to Instance,
  Set Shade Smooth, Set Material Index.
- Points/instances: Distribute Points on Faces (seeded, density +
  seed, normal-aligned attribute), Instance on Points (selection,
  scale/rotation fields), Rotate/Scale/Translate Instances,
  Instances to Points.
- Attribute: Store Named Attribute, Remove Named Attribute,
  Capture Attribute (point domain), Attribute Statistic
  (mean/min/max/sum over a field), Sample Index.
- Utilities: Value, Vector, Math, Vector Math, Boolean Math,
  Compare, Switch, Random Value, Map Range, Clamp, Combine XYZ,
  Separate XYZ, Combine Colour, Separate Colour, String join is
  deferred with the string node set.

## Procedures (auto-MCP)

`blender.geometryNodeGroups` (list + catalogue),
`blender.geometryNodeEvaluate` (evaluate a group/modifier against
an object: geometry stats, spreadsheet, warnings, timings),
`blender.geometryNodeOperator` (create/duplicate/rename/delete/
fake-user/purge groups; tree operators add/remove/duplicate/mute/
link/unlink/setInput/setProp/move/autoLayout; interface
add/remove/rename socket). Modifier add/remove/move/apply reuse
the existing modifier procedures.

## Panel

Geometry Nodes sidebar section: group list + create, modifier
exposed inputs for the selected object, searchable node add menu,
node list with socket editors + link pickers (same machinery as
the shader editor), spreadsheet table, warnings + counts readout.
Canvas drag-link editing remains with the shared node-editor
machinery item, as in §8.

## Remains after this slice

Curve/volume/grease-pencil node breadth, simulation/repeat/
foreach/closure zones, tool node groups, raycast/proximity/sample
nearest, mesh boolean/extrude/subdivide nodes, spreadsheet
pinning/filter, node timing overlay in the editor canvas, named
attributes into shader Attribute node + glTF export.
