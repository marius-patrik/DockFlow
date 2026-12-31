# Physics & Simulation core (slice 29, parity §11) <!-- req:blender-physics-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. <!-- req:blender-physics-0002 -->

## Goal <!-- req:blender-physics-0003 -->

First-class physics on scene objects: a rigid-body world with <!-- req:blender-physics-0004 -->
force fields, collision, constraints and a deterministic bake
cache — evaluated server-side from the scene document, echoed in
the panel with the same pure engine. No new dependencies (a
physics library pick is a maintainer decision; the engine is pure
TypeScript in `packages/client/src/lib/blender/physics.ts`, shared by server
evaluation (authoritative) and the client readout, exactly like
particles and geometry nodes).

## Data model (scene document) <!-- req:blender-physics-0005 -->

- `physics: BlenderPhysicsWorld` on the document (absent on older <!-- req:blender-physics-0006 -->
  scenes; normalisation supplies defaults):
  - `gravity: Vec3` (default `[0, -9.81, 0]`, Y-up scene), <!-- req:blender-physics-0007 -->
    `stepsPerSecond`, `solverIterations`, `splitImpulse`,
    `timeScale`, `frameStart`, `frameEnd`.
  - `bodies: BlenderRigidBody[]` — one per object (`objectId`): <!-- req:blender-physics-0008 -->
    `type: active|passive`, `mass`, `shape:
    box|sphere|capsule|cylinder|cone|convexHull|mesh|compound`,
    `friction`, `restitution`, `linearDamping`, `angularDamping`,
    `collisionMargin`, `collisionGroups: number[]` (1–20),
    `useDeactivation`, `deactivateLinearVelocity`,
    `deactivateAngularVelocity`, `startAsleep`, `kinematic`,
    `initialVelocity`, `initialAngularVelocity`, and collision
    settings `collision: { damping, friction, stickiness,
    thicknessOuter, thicknessInner, killParticles, absorption }`.
  - `fields: BlenderForceField[]` — attached to an object <!-- req:blender-physics-0009 -->
    (`objectId`, typically an empty): `type: force|vortex|magnetic|
    harmonic|charge|lennardJones|wind|curveGuide|texture|
    smokeFlow|turbulence|drag|boid`, `strength`, `flow`, `noise`,
    `seed`, `falloffPower`, `minDistance`, `maxDistance`,
    `direction: Vec3`, `weights: { gravity, particles, rigidBody,
    cloth, softBody }` (effector weights per simulation type).
  - `constraints: BlenderRigidConstraint[]` — between two objects: <!-- req:blender-physics-0010 -->
    `type: fixed|point|hinge|slider|piston|generic|genericSpring|
    motor`, `objectA`, `objectB`, `enabled`, `breakable`,
    `breakingThreshold`, `collideConnected`, `limitMin`,
    `limitMax`, `springStiffness`, `springDamping`, `motorSpeed`,
    `motorTorque`.
  - `cache?: { baked, frameStart, frameEnd, frames: { frame, <!-- req:blender-physics-0011 -->
    positions: Record<objectId, Vec3>, hash }[] }` — baking
    records evaluated transforms per frame; evaluation stays
    deterministic, so the cache is a proof/range record (same
    convention as the particle cache). Free bake clears it.

## Evaluation contract <!-- req:blender-physics-0012 -->

- Deterministic: same document + frame = same transforms on <!-- req:blender-physics-0013 -->
  server and panel echo. Semi-implicit Euler from `frameStart`
  at `stepsPerSecond` substeps (24 fps scene clock), gravity ×
  time scale, force-field acceleration (mass-divided), linear /
  angular damping, sleep deactivation below velocity thresholds.
- Force fields: radial force/charge, tangential vortex, <!-- req:blender-physics-0014 -->
  velocity-cross-radial magnetic, spring-to-centre harmonic,
  Lennard-Jones attraction/repulsion, directional wind with
  seeded noise, seeded turbulence, velocity drag; curve guide /
  texture / smoke flow / boid evaluate as stated approximations
  (directional flow / seeded noise) with warnings. Falloff:
  `strength / (1 + d)^power`, zero beyond `maxDistance`, full
  inside `minDistance`.
- Collision: bodies are bounding spheres derived from shape + <!-- req:blender-physics-0015 -->
  object scale (box/capsule/etc. use their extents); active vs
  passive/active pairs sharing a collision group resolve with
  positional push-out (split impulse distributes correction by
  inverse mass), restitution bounce and friction velocity loss.
  Passive bodies never move; kinematic bodies hold position.
- Constraints: iterative distance/axis solver <!-- req:blender-physics-0016 -->
  (`solverIterations` passes): fixed/point pin the pair distance,
  hinge pins distance with free rotation, slider/piston project
  motion onto the constraint axis within limits, generic spring
  applies Hooke force, motor drives relative angular velocity;
  breakable constraints drop out past their threshold and report.
- Operators (auto-MCP): `physicsWorld` (read), `physicsEvaluate` <!-- req:blender-physics-0017 -->
  (transforms + velocities + sleeping/broken readout at a
  frame), `physicsOperator` (add/remove/copy body, add active/
  passive to selected, update body/field/constraint/world,
  add/remove field/constraint, apply preset, bake, free bake,
  bake-to-keyframes readout). Presets: heavy, light, bouncy,
  ice, rubber, concrete.
- Panel: Physics & Simulation sidebar section — world settings, <!-- req:blender-physics-0018 -->
  add active/passive for the selected object, body settings,
  force-field add/type/strength/falloff, constraint add/type,
  frame scrub with simulated position readout, bake/free bake,
  preset picker. Edits run server-side through
  `blender.physicsOperator`.

## Honest scope <!-- req:blender-physics-0019 -->

Sphere-proxy collision (not mesh-accurate), no soft body / cloth <!-- req:blender-physics-0020 -->
/ fluid solvers yet (§11 remainder), curve-guide/texture/smoke/
boid fields are approximations with warnings, angular dynamics
are velocity + damping only (no inertia tensor / torque from
contact points). Compound parity boxes stay unchecked with slice
annotations, per convention.
