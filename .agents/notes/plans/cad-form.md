# CAD form / T-spline sculpting (Fusion parity §6, slice 33)

Contract for §6. A form body is a quad control net stored in the
timeline as one `form` feature; editing the feature reopens the net
and downstream features recompute from the finished body.

## Model (`CadFormBody`, all fields additive)

- `vertices: [x,y,z][]` (mm), `faces: number[][]` (quad-dominant,
  indices into vertices), `creases: [a,b][]` (sharp edges).
- `symmetry`: `{ kind: 'mirror', plane } | { kind: 'circular',
  axis, count } | null` — edits mirror/rotate to symmetric copies
  at resolve time; clearing symmetry bakes the copies in.
- `displayMode`: `smooth | box | smoothBox`.
- Feature: `kind: 'form'`, `body`, `finish: 'solid' | 'surface'`,
  optional `thickenMm` + `thickenDirection: 'inside'|'outside'|'both'`,
  `subdivision` (kernel smoothing levels, default 1), `operation`.

## Engine (`packages/client/src/lib/cad/form.ts`, pure, junk-tolerant)

Primitives (box, cylinder, sphere, torus, quadball, plane, pipe) as
quad nets; selection resolution (face/edge/vertex modes expand to
vertex sets); edit-form transform (translate/rotate/scale about the
selection centroid) with soft-modification falloff radius;
insert edge (split face ring), insert point (face fan), subdivide
(Catmull-Clark step, crease-aware), bridge (two boundary loops /
face pairs), fill hole (boundary loop fan), crease/uncrease, weld
vertices / merge edges (collapse), mirror + circular symmetry
expansion, thicken (offset net along vertex normals, side walls),
pull to reference points (nearest-point projection), interpolate
(limit-surface sampling via subdivision), convert B-rep face grid to
form, validation: star points / T-junctions (valence + non-manifold
report), self-intersection warning (triangle-pair test on the
triangulated net, bounding-box pruned), closed/open + Euler readout.

## Kernel (`packages/server/src/cad/kernel.py`)

`form` feature: Catmull-Clark subdivide `subdivision` levels
(crease edges stay sharp), facet quads to triangular OCCT faces,
sew; closed shell + `finish: 'solid'` becomes a solid, open or
`finish: 'surface'` stays a sheet; `thickenMm` offsets the sheet
into a wall solid. Boolean-combines via `operation` like surfaces.

## Server / panel

`cad.form.*` procedures (catalogue, primitive, edit, validate,
convert) — auto-MCP. Panel: Form section — primitive picker + size,
selection mode, transform + falloff, topology ops, symmetry,
display mode, finish/thicken, add/update feature, validation
readout. EN/CS/SK `cadForm.*`.

## Honest partials

True T-spline knot-vector local refinement (insert edge splits a
full ring, not a T-junction-local span) and exact B-rep face
conversion (grid sampling of the face extent, not the trimmed face)
stay annotated; star/T-junction handling is validation + subdivision
that tolerates extraordinary vertices, not defect-free guarantee.
No new dependencies, no profile special cases.
