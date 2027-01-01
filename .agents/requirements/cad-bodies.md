# CAD bodies & components in modelling — contract (Fusion parity §4) <!-- req:cad-bodies-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:cad-bodies-0002 -->
parity state and open clauses live in the owning requirements
checklist [`fusion360.md`](fusion360.md) §4 ("Bodies and components
in modelling", .

## Scope <!-- req:cad-bodies-0003 -->

- Multiple solid bodies per component <!-- req:cad-bodies-0004 -->
- Body naming, material assignment per body (§10) <!-- req:cad-bodies-0005 -->
- New component from body / body to component conversion <!-- req:cad-bodies-0006 -->
- Activate component: features land in active component timeline <!-- req:cad-bodies-0007 -->
- Ground component to origin <!-- req:cad-bodies-0008 -->
- Rigid group of components <!-- req:cad-bodies-0009 -->
- Component origin planes/axes independent of root origin <!-- req:cad-bodies-0010 -->
- Body properties: volume, area, mass, centroid, moments of inertia <!-- req:cad-bodies-0011 -->

## Design <!-- req:cad-bodies-0012 -->

- Document model (`cad-types`): `CadBody { id, name, componentId?, <!-- req:cad-bodies-0013 -->
  materialId?, appearanceId?, visible?, featureIds? }`,
  `CadRigidGroup { id, name, instanceIds }`,
  `CadDesign.bodies / rigidGroups / activeComponentId`,
  `CadComponentDefinition.origin` (independent origin transform),
  `componentId` on every solid feature (sketches already had it) so
  the active component owns new timeline features.
- Engine (`plugins/cad/functions/bodies.ts`, pure): reconcile body metadata <!-- req:cad-bodies-0014 -->
  with kernel solids, rename/material/visibility, body↔component
  conversion (features move with the body; reverse dissolves the
  instance and reports removed joints/groups), activate + stamp new
  features, ground (optional snap to origin), rigid groups (move
  applies one delta to every member, grounded member blocks),
  component origin planes/axes, per-body properties with material
  mass, validation diagnostics, catalogue.
- Kernel (`packages/server/src/cad/kernel.py`): `body_properties(shape)` splits the <!-- req:cad-bodies-0015 -->
  recomputed compound into solids (shells/faces for sheets) and
  reports per-body volume/area/centroid/inertia/bbox; included in
  recompute + assembly instance results. Multiple disjoint solids
  in one component therefore stay separate bodies end to end.
- Assembly evaluation applies `definition.origin` inside the <!-- req:cad-bodies-0016 -->
  instance transform, so a component origin is genuinely
  independent of the root origin in placed geometry.
- Server (`packages/server/src/cad-bodies.ts`, `cad.bodies.*`, auto-MCP): <!-- req:cad-bodies-0017 -->
  catalogue/list/validate + every document transform above;
  recompute results enriched with body name/component/material/mass.
- Panel (`BodiesSection`): active-component picker, body list with <!-- req:cad-bodies-0018 -->
  rename/material/visibility/properties readout, body→component and
  component→body, ground toggle, rigid-group create/move, component
  origin editor. New features added anywhere in the panel are
  stamped with the active component in `applyDesign`.
- i18n EN/CS/SK (`cadBodies.*`), unit tests, cad-smoke checks <!-- req:cad-bodies-0019 -->
  (two disjoint boxes = two bodies, analytic per-body properties).

## Semantics <!-- req:cad-bodies-0020 -->

- Body identity across recomputes is metadata order per component <!-- req:cad-bodies-0021 -->
  (kernel solids in compound order); topological body tracking
  through boolean edits is not claimed.
- Conversion moves the body's recorded/owned features; a body with <!-- req:cad-bodies-0022 -->
  no owned features converts as an empty component holding the body
  record (geometry stays with its producing features).
- Rigid-group move is a document transform delta; joint-driven <!-- req:cad-bodies-0023 -->
  members are diagnosed, not solved against the group.

## Preserved contract detail (former plan: cad-bodies.md; disposition: preserved) <!-- req:cad-bodies-0024 -->

Contract detail from the former plan that the rows above do not carry <!-- req:cad-bodies-0025 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

### CAD bodies & components in modelling (Fusion parity §4) <!-- req:cad-bodies-0026 -->

Slice: `agent/cad-33-bodies` (task slice 33; §6 form already <!-- req:cad-bodies-0027 -->
landed on dev under that number, §5 surfaces is open draft PR #86 —
this slice is independent of both).

### Scope (8 open boxes, §4 "Bodies and components in modelling") <!-- req:cad-bodies-0028 -->

- Engine (`packages/client/src/lib/cad/bodies.ts`, pure): reconcile body metadata <!-- req:cad-bodies-0029 -->

### Stated limits <!-- req:cad-bodies-0030 -->
