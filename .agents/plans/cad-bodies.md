# CAD bodies & components in modelling (Fusion parity §4)

Slice: `agent/cad-33-bodies` (task slice 33; §6 form already
landed on dev under that number, §5 surfaces is open draft PR #86 —
this slice is independent of both).

## Scope (8 open boxes, §4 "Bodies and components in modelling")

- Multiple solid bodies per component
- Body naming, material assignment per body (§10)
- New component from body / body to component conversion
- Activate component: features land in active component timeline
- Ground component to origin
- Rigid group of components
- Component origin planes/axes independent of root origin
- Body properties: volume, area, mass, centroid, moments of inertia

## Design

- Document model (`cad-types`): `CadBody { id, name, componentId?,
  materialId?, appearanceId?, visible?, featureIds? }`,
  `CadRigidGroup { id, name, instanceIds }`,
  `CadDesign.bodies / rigidGroups / activeComponentId`,
  `CadComponentDefinition.origin` (independent origin transform),
  `componentId` on every solid feature (sketches already had it) so
  the active component owns new timeline features.
- Engine (`packages/client/src/lib/cad/bodies.ts`, pure): reconcile body metadata
  with kernel solids, rename/material/visibility, body↔component
  conversion (features move with the body; reverse dissolves the
  instance and reports removed joints/groups), activate + stamp new
  features, ground (optional snap to origin), rigid groups (move
  applies one delta to every member, grounded member blocks),
  component origin planes/axes, per-body properties with material
  mass, validation diagnostics, catalogue.
- Kernel (`packages/server/src/cad/kernel.py`): `body_properties(shape)` splits the
  recomputed compound into solids (shells/faces for sheets) and
  reports per-body volume/area/centroid/inertia/bbox; included in
  recompute + assembly instance results. Multiple disjoint solids
  in one component therefore stay separate bodies end to end.
- Assembly evaluation applies `definition.origin` inside the
  instance transform, so a component origin is genuinely
  independent of the root origin in placed geometry.
- Server (`packages/server/src/cad-bodies.ts`, `cad.bodies.*`, auto-MCP):
  catalogue/list/validate + every document transform above;
  recompute results enriched with body name/component/material/mass.
- Panel (`BodiesSection`): active-component picker, body list with
  rename/material/visibility/properties readout, body→component and
  component→body, ground toggle, rigid-group create/move, component
  origin editor. New features added anywhere in the panel are
  stamped with the active component in `applyDesign`.
- i18n EN/CS/SK (`cadBodies.*`), unit tests, cad-smoke checks
  (two disjoint boxes = two bodies, analytic per-body properties).

## Stated limits

- Body identity across recomputes is metadata order per component
  (kernel solids in compound order); topological body tracking
  through boolean edits is not claimed.
- Conversion moves the body's recorded/owned features; a body with
  no owned features converts as an empty component holding the body
  record (geometry stays with its producing features).
- Rigid-group move is a document transform delta; joint-driven
  members are diagnosed, not solved against the group.
