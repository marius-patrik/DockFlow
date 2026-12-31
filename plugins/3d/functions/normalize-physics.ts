import { defaultForceField } from './default-force-field';
import { defaultPhysicsWorld } from './default-physics-world';
import { defaultRigidBody } from './default-rigid-body';
import { defaultRigidConstraint } from './default-rigid-constraint';
import { COLLISION_SHAPES, FORCE_FIELD_TYPES, RIGID_CONSTRAINT_TYPES } from './physics';
import { clamp } from './physics-clamp';
import { num } from './physics-num';
import { vec } from './physics-vec';
import type {
  BlenderCollisionShape,
  BlenderForceField,
  BlenderForceFieldType,
  BlenderPhysicsWorld,
  BlenderRigidBody,
  BlenderRigidConstraint,
  BlenderRigidConstraintType,
  BlenderSceneDocument,
} from './scene-types';

function normalizeBody(
  raw: Partial<BlenderRigidBody>,
  objectIds: Set<string>,
): BlenderRigidBody | null {
  if (!raw.objectId || !objectIds.has(raw.objectId)) return null;
  const base = defaultRigidBody(raw.objectId, raw.type === 'passive' ? 'passive' : 'active');
  const groups = Array.isArray(raw.collisionGroups)
    ? [...new Set(raw.collisionGroups.filter((g) => Number.isInteger(g) && g >= 1 && g <= 20))]
    : base.collisionGroups;
  return {
    ...base,
    ...raw,
    id: typeof raw.id === 'string' && raw.id ? raw.id : base.id,
    mass: clamp(num(raw.mass, base.mass), 0.001, 100000),
    shape: COLLISION_SHAPES.includes(raw.shape as BlenderCollisionShape)
      ? (raw.shape as BlenderCollisionShape)
      : base.shape,
    friction: clamp(num(raw.friction, base.friction), 0, 1),
    restitution: clamp(num(raw.restitution, base.restitution), 0, 1),
    linearDamping: clamp(num(raw.linearDamping, base.linearDamping), 0, 1),
    angularDamping: clamp(num(raw.angularDamping, base.angularDamping), 0, 1),
    collisionMargin: clamp(num(raw.collisionMargin, base.collisionMargin), 0, 1),
    collisionGroups: groups.length ? groups : [1],
    initialVelocity: vec(raw.initialVelocity, base.initialVelocity),
    initialAngularVelocity: vec(raw.initialAngularVelocity, base.initialAngularVelocity),
    collision: { ...base.collision, ...(raw.collision ?? {}) },
  };
}

function normalizeField(
  raw: Partial<BlenderForceField>,
  objectIds: Set<string>,
): BlenderForceField | null {
  if (!raw.objectId || !objectIds.has(raw.objectId)) return null;
  const type = FORCE_FIELD_TYPES.includes(raw.type as BlenderForceFieldType)
    ? (raw.type as BlenderForceFieldType)
    : 'force';
  const base = defaultForceField(raw.objectId, type);
  return {
    ...base,
    ...raw,
    type,
    id: typeof raw.id === 'string' && raw.id ? raw.id : base.id,
    strength: clamp(num(raw.strength, base.strength), -1000, 1000),
    direction: vec(raw.direction, base.direction),
    weights: { ...base.weights, ...(raw.weights ?? {}) },
  };
}

function normalizeConstraint(
  raw: Partial<BlenderRigidConstraint>,
  objectIds: Set<string>,
): BlenderRigidConstraint | null {
  if (!raw.objectA || !raw.objectB || !objectIds.has(raw.objectA) || !objectIds.has(raw.objectB))
    return null;
  const type = RIGID_CONSTRAINT_TYPES.includes(raw.type as BlenderRigidConstraintType)
    ? (raw.type as BlenderRigidConstraintType)
    : 'fixed';
  const base = defaultRigidConstraint(raw.objectA, raw.objectB, type);
  return { ...base, ...raw, type, id: typeof raw.id === 'string' && raw.id ? raw.id : base.id };
}

/** Junk-tolerant normalisation; mutates and returns the world. */
export function normalizePhysics(document: BlenderSceneDocument): BlenderPhysicsWorld {
  const objectIds = new Set(document.objects.map((object) => object.id));
  const raw = (document.physics ?? {}) as Partial<BlenderPhysicsWorld>;
  const base = defaultPhysicsWorld();
  const world: BlenderPhysicsWorld = {
    gravity: vec(raw.gravity, base.gravity),
    stepsPerSecond: clamp(Math.round(num(raw.stepsPerSecond, base.stepsPerSecond)), 1, 1000),
    solverIterations: clamp(Math.round(num(raw.solverIterations, base.solverIterations)), 1, 100),
    splitImpulse: raw.splitImpulse !== false,
    timeScale: clamp(num(raw.timeScale, base.timeScale), 0, 10),
    frameStart: clamp(Math.round(num(raw.frameStart, base.frameStart)), -10000, 100000),
    frameEnd: clamp(Math.round(num(raw.frameEnd, base.frameEnd)), -10000, 100000),
    bodies: (Array.isArray(raw.bodies) ? raw.bodies : [])
      .map((body) => normalizeBody(body, objectIds))
      .filter((body): body is BlenderRigidBody => body !== null),
    fields: (Array.isArray(raw.fields) ? raw.fields : [])
      .map((field) => normalizeField(field, objectIds))
      .filter((field): field is BlenderForceField => field !== null),
    constraints: (Array.isArray(raw.constraints) ? raw.constraints : [])
      .map((constraint) => normalizeConstraint(constraint, objectIds))
      .filter((constraint): constraint is BlenderRigidConstraint => constraint !== null),
    ...(raw.cache ? { cache: raw.cache } : {}),
  };
  document.physics = world;
  return world;
}
