# Particles & Hair core (slice 28, parity §10) <!-- req:blender-particles-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:blender-particles-0002 -->

## Goal <!-- req:blender-particles-0003 -->

First-class particle systems on mesh objects: emitter particles <!-- req:blender-particles-0004 -->
with deterministic seeded emission + Newtonian integration, and
hair systems with groomable strands, children and kink — evaluated
server-side from the scene document, echoed in the viewport with
the same pure engine. No new dependencies; the engine is pure
TypeScript in `packages/client/src/lib/blender/particles.ts`, shared by server
evaluation (authoritative) and the client viewport/panel echo,
exactly like the modifier stack and geometry nodes.

## Data model (scene document) <!-- req:blender-particles-0005 -->

- `particleSystems: BlenderParticleSystem[]` data-blocks, each <!-- req:blender-particles-0006 -->
  owned by one object (`objectId`); an object carries a list of
  systems (add / remove / duplicate / copy-to-selected), mirroring
  Blender's per-object particle system stack.
- System: `{ id, objectId, name, type: 'emitter'|'hair', seed, <!-- req:blender-particles-0007 -->
  showViewport, showRender, settings, groom?, cache? }`.
- Settings (one record, Blender-shaped): emission `count`, <!-- req:blender-particles-0008 -->
  `frameStart`, `frameEnd`, `lifetime`, `lifetimeRandom`,
  `emitFrom: faces|verts|volume`,
  `distribution: jittered|random|grid`; velocity `normal`,
  `tangent`, `object`, `random`; physics
  `type: newtonian|keyed|boids|fluid|none`, `mass`, `drag`,
  `damping`, `brownian`, `gravity` (effector weight), `subframes`;
  render `type: halo|line|path|object|collection|none`, `size`,
  `scaleRandom`, `rotation`, `materialSlot`, `instanceObjectId`,
  `instanceCollection`; children `type: none|simple|interpolated`,
  `displayCount`, `renderCount`, `clump`, `roughness`,
  `kink: none|curl|radial|wave|braid|spiral`, `kinkAmount`,
  `kinkFrequency`; hair `length`, `segments`, `steps`,
  `rootRadius`, `tipRadius`, `closeTip`; dynamics `mass`,
  `stiffness`, `damping`, `pinGoal`; vertex-group control
  `densityGroup`, `lengthGroup` (names into mesh paint groups).
- Groom state (hair edit): per-strand length scale + tip offset <!-- req:blender-particles-0009 -->
  columns (`groom.lengthScale[]`, `groom.offsets[]`), aligned with
  the parent strand count and normalised on evaluation — comb,
  length, puff, cut and smooth brushes write these columns, so
  grooming survives seed/count edits as far as indices align.
- Cache: `{ baked, frameStart, frameEnd, frames }` — baking records <!-- req:blender-particles-0010 -->
  the evaluated frame range + per-frame alive counts; evaluation
  stays deterministic, so the cache is a proof/range record, not a
  second source of truth. Free bake clears it.

## Evaluation contract <!-- req:blender-particles-0011 -->

- Deterministic: seeded hashing (same family as geometry nodes); <!-- req:blender-particles-0012 -->
  same document + frame = same particles on server, viewport echo
  and export. Emission is spread evenly over
  `frameStart..frameEnd`; each particle's birth frame, lifetime
  (with random factor), emission point and velocity derive from
  its index + seed only.
- Emission points: area-weighted triangle sampling for faces <!-- req:blender-particles-0013 -->
  (ngons fan-triangulated), vertex cycling for verts, seeded
  points in the mesh bounding volume for volume; grid distribution
  quantises the sample parameters, jittered adds seeded jitter to
  a stratified sequence, random is plain seeded sampling.
  Vertex-group density weights reject/keep samples
  deterministically; length group scales hair length.
- Integration: Newtonian semi-implicit Euler at `subframes` steps <!-- req:blender-particles-0014 -->
  per frame from birth to the evaluated frame — gravity × weight,
  drag + damping velocity decay, Brownian seeded jitter, mass
  dividing force response. `none` physics holds particles at
  their emission point; `keyed` interpolates between emission
  points of the same index across systems on the object;
  boids/fluid evaluate as Newtonian with a warning (their solver
  breadth is a later slice, stated honestly in the readout).
- Hair: strands root at emission points, grow along the surface <!-- req:blender-particles-0015 -->
  normal (plus tangent velocity tilt), `segments` control points,
  gravity droop by dynamics stiffness, groom offsets/length
  applied, kink deformation along the strand, children generated
  around parents (simple: seeded offsets; interpolated: blended
  between neighbouring parents) with clumping toward the parent
  and roughness jitter. Strand radius interpolates root→tip
  (close tip = 0).
- Caps: parent count, children total and strand points are capped <!-- req:blender-particles-0016 -->
  with warnings rather than unbounded allocation.
- Readout: alive count, born/dead counts, mean velocity, bounds, <!-- req:blender-particles-0017 -->
  sample particles/strands (capped), warnings — the panel and the
  evaluate procedure share it.

## Procedures (auto-MCP) <!-- req:blender-particles-0018 -->

`blender.particleSystems` (list for scene/object + settings <!-- req:blender-particles-0019 -->
catalogue), `blender.particleOperator` (add / remove / duplicate /
copyToSelected / rename / setType / updateSettings / setSeed /
toggleViewport / toggleRender / bake / freeBake / groom brushes
comb|length|puff|cut|smooth / clearGroom / convertToCurves /
convertToPointCloud), `blender.particleEvaluate` (evaluate one
system or all systems on an object at a frame: stats, samples,
warnings). Conversion creates a real curve / point-cloud object
in the scene (hair → poly splines, emitter → points with
velocity/age attributes), so downstream panels consume it.

## Panel + viewport <!-- req:blender-particles-0020 -->

Particles sidebar section for the selected object: system list + <!-- req:blender-particles-0021 -->
add/remove/duplicate, type/emission/velocity/physics/render/
children/hair/dynamics controls, frame scrub readout (alive
count, bounds, warnings), groom brush buttons, bake/free,
convert buttons. Viewport draws emitter particles as points
(halo/line/path approximated by point size + velocity streaks for
line/path) and hair strands as line segments, using the same
engine at the panel frame; render-type none / hidden systems draw
nothing. No profile special cases; colours from theme vars.

## Remains after this slice <!-- req:blender-particles-0022 -->

Particle edit-mode brush painting on the canvas, hair dynamics <!-- req:blender-particles-0023 -->
collision solver, boids/fluid solvers, force-field objects (§11),
particle collisions with meshes, texture (image) density control,
disk/external cache files, curves-hair object grooming node
groups, Particle Info shader node wiring, explode/particle-
instance modifiers, render instancing of object/collection
particles beyond the readout + viewport echo.
