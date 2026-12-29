# CAD form / T-spline sculpting (Fusion parity §6, slice 33)

Contract for closing §6. Stacked on slice 32 (surface depth, §5).
A form body is a timeline feature (`kind: 'form'`) whose control net
is generated from a primitive (or seeded from a B-rep top/bottom face)
and replayed through an ordered operation list — reopening the
feature for edit appends operations, downstream features recompute
from the same fields. All fields optional except primitive/size/
operation, so old designs parse unchanged.

## Feature

- Primitives: box, cylinder, sphere, torus, quadball, plane, pipe.
  `size` mm (extents for box/plane; diameter+height cylinder/pipe;
  diameters sphere/quadball; major+minor torus), `origin`,
  `segments` [u, v] control-net density, `sourceFace` seeds the net
  from the current body's top/bottom face bounds (B-rep → form).
- `displayMode` smooth | box | smoothBox; `selectionMode`
  face | edge | vertex. Both persisted, both adjustable in panel.
- Operations (replayed in order): edit (translate/rotate/scale triad
  on a face/edge/vertex selection, soft-modification falloff radius),
  insertEdge, insertPoint, subdivide (Catmull-Clark; selected faces
  split locally), bridge, fillHole, crease/uncrease, weld,
  mergeEdges, symmetry (mirror plane + clear; edits mirror),
  circularSymmetry (radial repeats), thicken (wall + direction),
  pull (toward reference points, strength), convert (solid|surface).

## Engine (`packages/client/src/lib/cad/form.ts`, pure, junk-tolerant)

Control-net generation for every primitive; operation replay;
Catmull-Clark subdivision (crease/boundary aware) as the smooth
display + interpolate-through-control-points surface; analysis:
closed/boundary, star points (extraordinary valence), T-junctions,
self-intersection pairs (triangle test, bounded), area, signed
volume, bbox. Warnings, never throws.

## Kernel (`packages/server/src/cad/kernel.py`)

Re-derives the net from the same fields, sews quad/triangle faces
into a shell, makes a solid when closed and convert=solid (default),
thickens open nets via the existing sheet thickener. Creases affect
the TS smooth surface; the kernel body is the control net converted
to B-rep (finish-form), matching Fusion's convert step.

## Server / panel

`cad.form.*` procedures (catalogue, resolve, primitive, analyze,
interpolate) — auto-MCP. Panel: Form section, every parameter
editable (primitive, size, segments, display/selection mode, edit
triad + falloff, symmetry, thicken, convert), live engine readouts,
add-form and append-operation (reopen session) actions. EN/CS/SK
`cadForm.*`. No secondary panel toolbar; no new icon sizes.

## Honest partials

True T-spline knot-interval refinement is approximated by
Catmull-Clark subdivision (extraordinary vertices handled, local
subdivide creates reported T-junctions). Pull snaps to supplied
reference points, not a scanned mesh surface. Kernel finish-form
converts the control net; the smooth limit surface is the TS
engine's, sampled via `cad.form.interpolate`.
