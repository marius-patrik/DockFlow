import { bodyRadius } from './body-radius';
import { forceFieldAcceleration } from './force-field-acceleration';
import { normalizePhysics } from './normalize-physics';
import { PHYSICS_CATALOGUE, type PhysicsEvaluation, type SimBody } from './physics';
import { add } from './physics-add';
import { clamp } from './physics-clamp';
import { dot } from './physics-dot';
import { length } from './physics-length';
import { scale } from './physics-scale';
import { sub } from './physics-sub';
import type { BlenderRigidConstraint, BlenderSceneDocument, Vec3 } from './scene-types';

function resolveCollision(a: SimBody, b: SimBody, splitImpulse: boolean) {
  if (!a.body.collisionGroups.some((group) => b.body.collisionGroups.includes(group))) return;
  const offset = sub(b.position, a.position);
  const distance = length(offset);
  const minDistance = a.radius + b.radius;
  if (distance >= minDistance || distance < 1e-9) return;
  const normal = scale(offset, 1 / distance);
  const penetration = minDistance - distance;
  const invA = a.movable && !a.sleeping ? 1 / a.body.mass : 0;
  const invB = b.movable && !b.sleeping ? 1 / b.body.mass : 0;
  const invSum = invA + invB;
  if (invSum === 0) return;
  const correction = splitImpulse ? penetration / invSum : penetration;
  if (invA > 0) a.position = sub(a.position, scale(normal, correction * invA));
  if (invB > 0) b.position = add(b.position, scale(normal, correction * invB));
  const relative = sub(b.velocity, a.velocity);
  const normalSpeed = dot(relative, normal);
  if (normalSpeed < 0) {
    const restitution = Math.max(a.body.restitution, b.body.restitution);
    const impulse = (-(1 + restitution) * normalSpeed) / invSum;
    if (invA > 0) a.velocity = sub(a.velocity, scale(normal, impulse * invA));
    if (invB > 0) b.velocity = add(b.velocity, scale(normal, impulse * invB));
    const friction = Math.sqrt(a.body.friction * b.body.friction);
    const tangent = sub(relative, scale(normal, normalSpeed));
    if (invA > 0) a.velocity = add(a.velocity, scale(tangent, friction * invA * a.body.mass * 0.5));
    if (invB > 0) b.velocity = sub(b.velocity, scale(tangent, friction * invB * b.body.mass * 0.5));
  }
}

function applyConstraint(
  constraint: BlenderRigidConstraint,
  bodies: Map<string, SimBody>,
  restDistance: number,
  dt: number,
  broken: Set<string>,
) {
  if (!constraint.enabled || broken.has(constraint.id)) return;
  const a = bodies.get(constraint.objectA);
  const b = bodies.get(constraint.objectB);
  if (!a || !b) return;
  const offset = sub(b.position, a.position);
  const distance = length(offset);
  if (constraint.breakable && Math.abs(distance - restDistance) > constraint.breakingThreshold) {
    broken.add(constraint.id);
    return;
  }
  const invA = a.movable && !a.sleeping ? 1 / a.body.mass : 0;
  const invB = b.movable && !b.sleeping ? 1 / b.body.mass : 0;
  const invSum = invA + invB;
  if (invSum === 0) return;
  const normal = distance > 1e-9 ? scale(offset, 1 / distance) : ([1, 0, 0] as Vec3);
  if (constraint.type === 'genericSpring') {
    const stretch = distance - restDistance;
    const relativeSpeed = dot(sub(b.velocity, a.velocity), normal);
    const force = constraint.springStiffness * stretch + constraint.springDamping * relativeSpeed;
    if (invA > 0) a.velocity = add(a.velocity, scale(normal, force * invA * dt));
    if (invB > 0) b.velocity = sub(b.velocity, scale(normal, force * invB * dt));
    return;
  }
  if (constraint.type === 'motor') {
    const target = constraint.motorSpeed;
    const adjust = clamp(
      target - b.angularVelocity[1],
      -constraint.motorTorque,
      constraint.motorTorque,
    );
    if (invB > 0)
      b.angularVelocity = [
        b.angularVelocity[0],
        b.angularVelocity[1] + adjust * dt,
        b.angularVelocity[2],
      ];
    return;
  }
  if (constraint.type === 'slider' || constraint.type === 'piston') {
    // Project relative motion onto the initial axis, clamp travel.
    const axis = normal;
    const travel = clamp(distance - restDistance, constraint.limitMin, constraint.limitMax);
    const target = add(a.position, scale(axis, restDistance + travel));
    const delta = sub(target, b.position);
    if (invB > 0) b.position = add(b.position, scale(delta, invB / invSum));
    if (invA > 0) a.position = sub(a.position, scale(delta, invA / invSum));
    return;
  }
  // fixed / point / hinge / generic: pin the pair distance.
  const error = distance - restDistance;
  if (Math.abs(error) < 1e-9) return;
  if (invA > 0) a.position = add(a.position, scale(normal, (error * invA) / invSum));
  if (invB > 0) b.position = sub(b.position, scale(normal, (error * invB) / invSum));
}

/** Simulate from frameStart to `frame` (24 fps scene clock). */
export function evaluatePhysics(document: BlenderSceneDocument, frame: number): PhysicsEvaluation {
  const world = normalizePhysics(document);
  const objects = new Map(document.objects.map((object) => [object.id, object]));
  const warnings: string[] = [];
  for (const field of world.fields) {
    if (PHYSICS_CATALOGUE.approximations.includes(field.type)) {
      warnings.push(`${field.type} field on ${field.objectId} evaluates as an approximation`);
    }
  }
  const simBodies: SimBody[] = world.bodies.flatMap((body) => {
    const object = objects.get(body.objectId);
    if (!object) return [];
    return [
      {
        body,
        object,
        position: [...object.transform.position] as Vec3,
        velocity: [...body.initialVelocity] as Vec3,
        angularVelocity: [...body.initialAngularVelocity] as Vec3,
        radius: bodyRadius(object, body),
        sleeping: body.startAsleep,
        movable: body.type === 'active' && !body.kinematic,
      },
    ];
  });
  const byObject = new Map(simBodies.map((sim) => [sim.body.objectId, sim]));
  const restDistances = new Map(
    world.constraints.map((constraint) => {
      const a = byObject.get(constraint.objectA);
      const b = byObject.get(constraint.objectB);
      return [constraint.id, a && b ? length(sub(b.position, a.position)) : 0];
    }),
  );
  const broken = new Set<string>();
  const targetFrame = clamp(frame, world.frameStart, Math.max(world.frameStart, world.frameEnd));
  const seconds = Math.max(0, (targetFrame - world.frameStart) / 24) * world.timeScale;
  const steps = Math.min(200000, Math.round(seconds * world.stepsPerSecond));
  const dt = steps > 0 ? seconds / steps : 0;
  const fieldCentres = world.fields.map((field) => ({
    field,
    centre: objects.get(field.objectId)?.transform.position ?? ([0, 0, 0] as Vec3),
  }));
  for (let step = 0; step < steps; step++) {
    const stepFrame = world.frameStart + (step / Math.max(1, world.stepsPerSecond)) * 24;
    for (const sim of simBodies) {
      if (!sim.movable || sim.sleeping) continue;
      let accel: Vec3 = [...world.gravity] as Vec3;
      for (const { field, centre } of fieldCentres) {
        const fieldAccel = forceFieldAcceleration(
          field,
          centre,
          sim.position,
          sim.velocity,
          stepFrame,
        );
        accel = add(accel, scale(fieldAccel, field.weights.rigidBody / sim.body.mass));
      }
      sim.velocity = add(sim.velocity, scale(accel, dt));
      sim.velocity = scale(sim.velocity, Math.max(0, 1 - sim.body.linearDamping * dt * 10));
      sim.angularVelocity = scale(
        sim.angularVelocity,
        Math.max(0, 1 - sim.body.angularDamping * dt * 10),
      );
      sim.position = add(sim.position, scale(sim.velocity, dt));
      if (
        sim.body.useDeactivation &&
        length(sim.velocity) < sim.body.deactivateLinearVelocity &&
        length(sim.angularVelocity) < sim.body.deactivateAngularVelocity &&
        step > world.stepsPerSecond
      ) {
        sim.sleeping = true;
        sim.velocity = [0, 0, 0];
      }
    }
    for (let iteration = 0; iteration < world.solverIterations; iteration++) {
      for (let i = 0; i < simBodies.length; i++) {
        for (let j = i + 1; j < simBodies.length; j++) {
          const a = simBodies[i];
          const b = simBodies[j];
          if (!a || !b) continue;
          const connected = world.constraints.some(
            (constraint) =>
              !constraint.collideConnected &&
              ((constraint.objectA === a.body.objectId && constraint.objectB === b.body.objectId) ||
                (constraint.objectA === b.body.objectId && constraint.objectB === a.body.objectId)),
          );
          if (!connected) resolveCollision(a, b, world.splitImpulse);
        }
      }
      for (const constraint of world.constraints) {
        applyConstraint(constraint, byObject, restDistances.get(constraint.id) ?? 0, dt, broken);
      }
    }
  }
  return {
    frame: targetFrame,
    bodies: simBodies.map((sim) => ({
      objectId: sim.body.objectId,
      position: sim.position,
      velocity: sim.velocity,
      angularVelocity: sim.angularVelocity,
      sleeping: sim.sleeping,
    })),
    brokenConstraints: [...broken],
    warnings,
    steps,
  };
}
