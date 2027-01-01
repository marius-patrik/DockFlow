# Blender armature & rigging — contract (parity §12, slice 30) <!-- req:blender-armature-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:blender-armature-0002 -->
parity state and open clauses live in the owning requirements
checklist [`blender.md`](blender.md) §12. No new dependencies, no
profile special cases. Compound parity boxes stay unchecked with
slice annotations until every clause verifies.

## Model <!-- req:blender-armature-0003 -->

`document.armatures?: BlenderArmature[]` (absent on older scenes). <!-- req:blender-armature-0004 -->
An armature is a data-block optionally bound to an object:

- bones: id, name, parent, head/tail (rest, armature space), roll, <!-- req:blender-armature-0005 -->
  envelope distance + head/tail radius, B-bone segments + easing,
  inherit scale/rotation, local location, connected, deform flag,
  collection membership, custom shape (object, scale, wireframe),
  pose transform (location / Euler rotation / scale), bone
  constraint stack (IK, spline IK, stretch-to, copy
  location/rotation/scale/transforms, action, limit
  location/rotation, damped track, track-to) with target
  object + subtarget bone, influence, IK chain count/iterations.
- collections: name, solo, hidden, colour. <!-- req:blender-armature-0006 -->
- display: octahedral/stick/b-bone/envelope/wire, show names/axes, <!-- req:blender-armature-0007 -->
  in-front, fade unselected; pose position vs rest position.
- pose library: named pose assets (per-bone pose transforms), <!-- req:blender-armature-0008 -->
  applied with a blend factor.
- skin bindings: mesh object + mode (automatic / envelope / <!-- req:blender-armature-0009 -->
  empty groups). Weights themselves live in the mesh vertex
  groups (paint data) named after deform bones — one weight
  store, as in Blender.

## Engine (`packages/client/src/lib/blender/armature.ts`, pure, shared) <!-- req:blender-armature-0010 -->

- `normalizeArmatures(document)`: junk repair — dedupe ids/names, <!-- req:blender-armature-0011 -->
  break parent cycles, clamp numerics, drop unknown collections.
- Edit operators: add/remove armature, add bone, extrude, <!-- req:blender-armature-0012 -->
  subdivide, duplicate, delete, dissolve (children reparent),
  separate selected bones into a new armature, update bone.
- Collections: add, assign bone, update (solo/hide/colour). <!-- req:blender-armature-0013 -->
- Pose: set pose transform, clear pose (loc/rot/scale/all), <!-- req:blender-armature-0014 -->
  copy/paste pose flipped (L/R mirror by name), save/apply pose
  asset with blend, apply pose as rest pose, rest/pose toggle.
- Naming: auto-name L/R by head x sign, flip names, symmetrize <!-- req:blender-armature-0015 -->
  (mirror bones across X, replacing same-named counterparts).
- Selection helpers: hierarchy, mirror, by collection. <!-- req:blender-armature-0016 -->
- Constraints: add/remove/update on a bone. <!-- req:blender-armature-0017 -->
- Skinning: parent-with-weights modes write vertex groups — <!-- req:blender-armature-0018 -->
  automatic (inverse-distance to bone segments, normalised,
  top-4), envelope (falloff inside envelope distance), empty
  (zero groups). Weight tools: normalize all, clean (threshold),
  limit total, quantize, mirror weights (nearest mirrored
  vertex), fix deform bones (groups only for deform bones),
  remove unused groups, sort groups by bone hierarchy.
- Evaluation: posed head/tail per bone through the parent chain <!-- req:blender-armature-0019 -->
  (FK; Euler pose rotation about head, inherit flags honoured),
  rest-position mode returns rest transforms; linear-blend
  skinning deform of a bound mesh's vertices from its vertex
  groups; motion paths sampled across pose-library assets;
  warnings (zero-length bone, disconnected child, deform bone
  without group, group without bone).

## Procedures (auto-MCP) <!-- req:blender-armature-0020 -->

`blender.armatures` (read + catalogue), `blender.armatureEvaluate` <!-- req:blender-armature-0021 -->
(posed bones, deformed vertices for a binding, motion paths,
warnings), `blender.armatureOperator` (all operators above).
Edits run server-side; the panel echoes the same engine.

## Panel <!-- req:blender-armature-0022 -->

Rigging & Armature sidebar section: add armature, bone list with <!-- req:blender-armature-0023 -->
parent indent, add/extrude/subdivide/duplicate/delete/dissolve,
bone settings (deform, connected, envelope, B-bone segments),
pose rotation sliders + clear pose, collections add/assign/solo/
hide, display type + names/axes/in-front, rest/pose toggle,
pose library save/apply, skin selected mesh (automatic/envelope/
empty) + weight tools, evaluated posed-bone readout.

## Preserved contract detail (former plan: blender-armature.md; disposition: preserved) <!-- req:blender-armature-0024 -->

Contract detail from the former plan that the rows above do not carry <!-- req:blender-armature-0025 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### Blender Armature & Rigging — slice 30 (§12 core) <!-- req:blender-armature-0026 -->

Contract for parity §12 (.agents/requirements/blender.md). Stacked on slice 29 <!-- req:blender-armature-0027 -->
(physics, §11). No new dependencies, no profile special cases.
Compound parity boxes stay unchecked with slice annotations.

  groups (paint data, slice 17) named after deform bones — one <!-- req:blender-armature-0028 -->
  weight store, as in Blender.

  (Euler pose rotation about head, inherit flags honoured), <!-- req:blender-armature-0029 -->

Pose evaluation is FK through the parent chain; IK/spline-IK/ <!-- req:blender-armature-0030 -->
stretch-to constraints are modelled and catalogued but not
solved yet. Automatic weights are inverse-distance, not
heat-diffusion. Weight-paint brushes stay in §6 paint; this
slice adds the rigging weight tools. Rigify generation,
retargeting and shape-key drivers remain (§12 remainder).
