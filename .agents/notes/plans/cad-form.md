# CAD form / T-spline sculpting (Fusion parity §6, slice 33)

Contract for §6. A form body is a quad control net stored in the
timeline as one `form` feature; editing the feature reopens the
sculpt session and downstream features recompute from the finished
body. Two pure quad control-net models share the engine
(`packages/client/src/lib/cad/form.ts`): the editable-body model
(`CadFormBody`, direct body operations) and the primitive-net model
(control net generated from a primitive or seeded from a B-rep
top/bottom face, replayed through an ordered operation list).
`subdivideForm`/`interpolateForm` dispatch on the net-vs-body shape;
`resolveForm` returns both resolutions. All fields are additive /
optional except primitive/size/operation, so old designs parse
unchanged. Parity state and open clauses live in
`.agents/notes/requirements/fusion360.md` §6 (19 of 22 boxes
checked; the 3 open boxes are the honest partials below).

## Editable-body model (`CadFormBody`)

- `vertices: [x,y,z][]` (mm), `faces: number[][]` (quad-dominant,
  indices into vertices), `creases: [a,b][]` (sharp edges).
- `symmetry`: `{ kind: 'mirror', plane } | { kind: 'circular',
  axis, count } | null` — edits mirror/rotate to symmetric copies
  at resolve time; clearing symmetry bakes the copies in.
- `displayMode`: `smooth | box | smoothBox`.
- Feature: `kind: 'form'`, `body`, `finish: 'solid' | 'surface'`,
  optional `thickenMm` + `thickenDirection: 'inside'|'outside'|'both'`,
  `subdivision` (kernel smoothing levels, default 1), `operation`.

## Primitive-net model

- Primitives: box, cylinder, sphere, torus, quadball, plane, pipe.
  `size` mm (extents for box/plane; diameter+height cylinder/pipe;
  diameters sphere/quadball; major+minor torus), `origin`,
  `segments` [u, v] control-net density, `sourceFace` seeds the net
  from the current body's top/bottom face bounds (B-rep → form).
- `displayMode` smooth | box | smoothBox; `selectionMode`
  face | edge | vertex. Both persisted, both adjustable in panel.
- Operations (replayed in order; reopening the feature for edit
  appends operations): edit (translate/rotate/scale triad on a
  face/edge/vertex selection, soft-modification falloff radius),
  insertEdge, insertPoint, subdivide (Catmull-Clark; selected faces
  split locally), bridge, fillHole, crease/uncrease, weld,
  mergeEdges, symmetry (mirror plane + clear; edits mirror),
  circularSymmetry (radial repeats), thicken (wall + direction),
  pull (toward reference points, strength), convert (solid|surface).

## Engine (`packages/client/src/lib/cad/form.ts`, pure, junk-tolerant)

Primitives as quad nets (both models); selection resolution
(face/edge/vertex modes expand to vertex sets); edit-form transform
(translate/rotate/scale about the selection centroid) with
soft-modification falloff radius; insert edge (split face ring),
insert point (face fan), subdivide (Catmull-Clark step,
crease/boundary aware — the smooth display and
interpolate-through-control-points surface), bridge (two boundary
loops / face pairs), fill hole (boundary loop fan), crease/uncrease,
weld vertices / merge edges (collapse), mirror + circular symmetry
expansion, thicken (offset net along vertex normals, side walls),
pull to reference points (nearest-point projection), interpolate
(limit-surface sampling via subdivision), convert B-rep face grid to
form, operation replay. Analysis and validation: closed/boundary,
star points / T-junctions (valence + non-manifold report),
self-intersection warning (triangle-pair test on the triangulated
net, bounding-box pruned), area, signed volume, bbox, closed/open +
Euler readout. Warnings, never throws.

## Kernel (`packages/server/src/cad/kernel.py`)

Re-derives the net from the same fields. `form` feature:
Catmull-Clark subdivide `subdivision` levels (crease edges stay
sharp), facet quads to triangular OCCT faces, sew; closed shell +
`finish: 'solid'` (convert=solid, default) becomes a solid, open or
`finish: 'surface'` stays a sheet; `thickenMm` offsets the sheet
into a wall solid (open nets thicken via the existing sheet
thickener). Boolean-combines via `operation` like surfaces. Creases
affect the TS smooth surface; the kernel body is the control net
converted to B-rep (finish-form), matching Fusion's convert step.

## Server / panel

`cad.form.*` procedures (catalogue, primitive, resolve, analyze,
edit, topology, thicken, pull, interpolate, convertFace, validate,
browser) — auto-MCP. Panel: Form section — primitive picker + size,
segments, selection mode, transform + falloff, topology ops,
symmetry, display mode, finish/thicken/convert, add/update feature
and append-operation (reopen session) actions, live engine
readouts, validation readout. EN/CS/SK `cadForm.*`. No secondary
panel toolbar; no new icon sizes; no new dependencies, no profile
special cases.

## Honest partials (the 3 open §6 boxes)

- True T-spline knot-vector local refinement: insert edge splits a
  full ring / a quad, not a T-junction-local span; Catmull-Clark
  subdivision approximates knot-interval refinement (extraordinary
  vertices handled, local subdivide creates reported T-junctions).
- Exact B-rep face conversion: grid sampling of the face extent,
  not the trimmed face.
- Star points / T-junctions: validation + subdivision that
  tolerates extraordinary vertices, not a defect-free guarantee.
- Pull snaps to supplied reference points, not a scanned mesh
  surface. The smooth limit surface is the TS engine's, sampled via
  `cad.form.interpolate`; the kernel finish-form converts the
  control net.
