import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { type BlenderCollisionShape, type BlenderForceField, type BlenderForceFieldType, type BlenderObject, type BlenderPhysicsWorld, type BlenderRigidBody, type BlenderRigidConstraint, type BlenderRigidConstraintType, type BlenderSceneDocument, type Vec3 } from './scene-types';

/** Physics & Simulation engine (slice 29, §11): deterministic
 * rigid-body world with force fields, sphere-proxy collision,
 * iterative constraints and a bake cache. Pure and shared by the
 * server evaluation (authoritative) and the panel echo. Contract:
 * .agents/requirements/blender-physics.md. */

export const FORCE_FIELD_TYPES: BlenderForceFieldType[] = [
  'force',
  'vortex',
  'magnetic',
  'harmonic',
  'charge',
  'lennardJones',
  'wind',
  'curveGuide',
  'texture',
  'smokeFlow',
  'turbulence',
  'drag',
  'boid',
];

export const COLLISION_SHAPES: BlenderCollisionShape[] = [
  'box',
  'sphere',
  'capsule',
  'cylinder',
  'cone',
  'convexHull',
  'mesh',
  'compound',
];

export const RIGID_CONSTRAINT_TYPES: BlenderRigidConstraintType[] = [
  'fixed',
  'point',
  'hinge',
  'slider',
  'piston',
  'generic',
  'genericSpring',
  'motor',
];

export const PHYSICS_PRESETS: Record<
  string,
  Partial<Pick<BlenderRigidBody, 'mass' | 'friction' | 'restitution' | 'linearDamping'>>
> = {
  heavy: { mass: 50, friction: 0.8, restitution: 0.05, linearDamping: 0.1 },
  light: { mass: 0.2, friction: 0.4, restitution: 0.3, linearDamping: 0.4 },
  bouncy: { mass: 1, friction: 0.2, restitution: 0.9, linearDamping: 0.01 },
  ice: { mass: 1, friction: 0.02, restitution: 0.1, linearDamping: 0.01 },
  rubber: { mass: 2, friction: 0.95, restitution: 0.55, linearDamping: 0.05 },
  concrete: { mass: 20, friction: 0.9, restitution: 0.02, linearDamping: 0.2 },
};

export const PHYSICS_CATALOGUE = {
  forceFields: FORCE_FIELD_TYPES,
  collisionShapes: COLLISION_SHAPES,
  constraintTypes: RIGID_CONSTRAINT_TYPES,
  presets: Object.keys(PHYSICS_PRESETS),
  approximations: ['curveGuide', 'texture', 'smokeFlow', 'boid'],
};

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const vec = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value) && value.length === 3
    ? [num(value[0], fallback[0]), num(value[1], fallback[1]), num(value[2], fallback[2])]
    : [...fallback];

export function defaultRigidBody(objectId: string, type: 'active' | 'passive'): BlenderRigidBody {
  return {
    id: `body-${objectId}`,
    objectId,
    type,
    mass: 1,
    shape: 'box',
    friction: 0.5,
    restitution: 0.1,
    linearDamping: 0.04,
    angularDamping: 0.1,
    collisionMargin: 0.04,
    collisionGroups: [1],
    useDeactivation: false,
    deactivateLinearVelocity: 0.4,
    deactivateAngularVelocity: 0.5,
    startAsleep: false,
    kinematic: false,
    initialVelocity: [0, 0, 0],
    initialAngularVelocity: [0, 0, 0],
    collision: {
      damping: 0,
      friction: 0.5,
      stickiness: 0,
      thicknessOuter: 0.02,
      thicknessInner: 0.2,
      killParticles: false,
      absorption: 0,
    },
  };
}

export function defaultForceField(
  objectId: string,
  type: BlenderForceFieldType,
): BlenderForceField {
  return {
    id: `field-${objectId}-${type}`,
    objectId,
    type,
    strength: 1,
    flow: 0,
    noise: 0,
    seed: 0,
    falloffPower: 0,
    minDistance: 0,
    maxDistance: 0,
    direction: [0, 0, 1],
    weights: { gravity: 1, particles: 1, rigidBody: 1, cloth: 1, softBody: 1 },
  };
}

export function defaultRigidConstraint(
  objectA: string,
  objectB: string,
  type: BlenderRigidConstraintType,
): BlenderRigidConstraint {
  return {
    id: `constraint-${objectA}-${objectB}-${type}`,
    name: `${type} constraint`,
    type,
    objectA,
    objectB,
    enabled: true,
    breakable: false,
    breakingThreshold: 10,
    collideConnected: false,
    limitMin: -1,
    limitMax: 1,
    springStiffness: 10,
    springDamping: 0.5,
    motorSpeed: 1,
    motorTorque: 1,
  };
}

export function defaultPhysicsWorld(): BlenderPhysicsWorld {
  return {
    gravity: [0, -9.81, 0],
    stepsPerSecond: 60,
    solverIterations: 10,
    splitImpulse: true,
    timeScale: 1,
    frameStart: 1,
    frameEnd: 250,
    bodies: [],
    fields: [],
    constraints: [],
  };
}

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

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3) => Math.sqrt(dot(a, a));
const normalize = (a: Vec3): Vec3 => {
  const len = length(a);
  return len > 1e-9 ? scale(a, 1 / len) : [0, 0, 0];
};

/** Deterministic seeded noise in [-1, 1] per component. */
function seededNoise(seed: number, point: Vec3, frame: number): Vec3 {
  const hash = (n: number) => {
    const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return (x - Math.floor(x)) * 2 - 1;
  };
  const base = point[0] * 3.1 + point[1] * 5.7 + point[2] * 7.3 + frame * 0.37;
  return [hash(base), hash(base + 19.19), hash(base + 47.47)];
}

/** Acceleration a field applies at a point (before mass division
 * is the caller's choice; strength is force-like). */
export function forceFieldAcceleration(
  field: BlenderForceField,
  centre: Vec3,
  point: Vec3,
  velocity: Vec3,
  frame: number,
): Vec3 {
  const offset = sub(point, centre);
  const distance = length(offset);
  if (field.maxDistance > 0 && distance > field.maxDistance) return [0, 0, 0];
  const falloff =
    distance <= field.minDistance
      ? 1
      : 1 / (1 + Math.max(0, distance - field.minDistance)) ** Math.max(0, field.falloffPower);
  const radial = normalize(offset);
  const direction = normalize(field.direction);
  const strength = field.strength * falloff;
  let accel: Vec3;
  switch (field.type) {
    case 'force':
    case 'charge':
      accel = scale(radial, strength);
      break;
    case 'vortex':
      accel = scale(normalize(cross(direction, radial)), strength);
      break;
    case 'magnetic':
      accel = scale(cross(velocity, radial), strength);
      break;
    case 'harmonic':
      accel = scale(offset, -strength);
      break;
    case 'lennardJones': {
      const d = Math.max(distance, 0.1);
      accel = scale(radial, strength * (1 / d ** 7 - 1 / d ** 13));
      break;
    }
    case 'wind':
    case 'curveGuide':
    case 'smokeFlow':
      accel = scale(direction, strength);
      break;
    case 'turbulence':
    case 'texture':
    case 'boid':
      accel = scale(seededNoise(field.seed, point, frame), strength);
      break;
    case 'drag':
      accel = scale(velocity, -strength);
      break;
    default:
      accel = [0, 0, 0];
  }
  if (field.noise > 0 && field.type !== 'turbulence') {
    accel = add(accel, scale(seededNoise(field.seed, point, frame), field.noise * falloff));
  }
  if (field.flow > 0) accel = add(accel, scale(direction, field.flow * falloff));
  return accel;
}

/** Bounding-sphere radius from shape + object scale. */
export function bodyRadius(object: BlenderObject, body: BlenderRigidBody): number {
  const [sx, sy, sz] = object.transform.scale.map((value) => Math.abs(value) || 1) as Vec3;
  const extents: Record<BlenderCollisionShape, number> = {
    box: Math.sqrt(sx * sx + sy * sy + sz * sz) / 2,
    sphere: Math.max(sx, sy, sz) / 2,
    capsule: Math.max(sx, sz) / 2 + sy / 2,
    cylinder: Math.sqrt(Math.max(sx, sz) ** 2 + sy * sy) / 2,
    cone: Math.sqrt(Math.max(sx, sz) ** 2 + sy * sy) / 2,
    convexHull: Math.sqrt(sx * sx + sy * sy + sz * sz) / 2,
    mesh: Math.sqrt(sx * sx + sy * sy + sz * sz) / 2,
    compound: Math.sqrt(sx * sx + sy * sy + sz * sz) / 2,
  };
  return Math.max(0.01, extents[body.shape] + body.collisionMargin);
}

export interface PhysicsBodyState {
  objectId: string;
  position: Vec3;
  velocity: Vec3;
  angularVelocity: Vec3;
  sleeping: boolean;
}

export interface PhysicsEvaluation {
  frame: number;
  bodies: PhysicsBodyState[];
  brokenConstraints: string[];
  warnings: string[];
  steps: number;
}

interface SimBody {
  body: BlenderRigidBody;
  object: BlenderObject;
  position: Vec3;
  velocity: Vec3;
  angularVelocity: Vec3;
  radius: number;
  sleeping: boolean;
  movable: boolean;
}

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

export type PhysicsOperator =
  | 'addBody'
  | 'addActive'
  | 'addPassive'
  | 'removeBody'
  | 'copyFromActive'
  | 'updateBody'
  | 'applyPreset'
  | 'addField'
  | 'removeField'
  | 'updateField'
  | 'addConstraint'
  | 'removeConstraint'
  | 'updateConstraint'
  | 'updateWorld'
  | 'bake'
  | 'freeBake'
  | 'bakeToKeyframes';

export interface PhysicsOperatorOptions {
  objectId?: string | undefined;
  targetObjectIds?: string[] | undefined;
  bodyType?: 'active' | 'passive' | undefined;
  fieldType?: BlenderForceFieldType | undefined;
  constraintType?: BlenderRigidConstraintType | undefined;
  objectB?: string | undefined;
  fieldId?: string | undefined;
  constraintId?: string | undefined;
  preset?: string | undefined;
  body?: PartialUndefined<BlenderRigidBody> | undefined;
  field?: PartialUndefined<BlenderForceField> | undefined;
  constraint?: PartialUndefined<BlenderRigidConstraint> | undefined;
  world?: PartialUndefined<BlenderPhysicsWorld> | undefined;
}

export interface PhysicsOperatorResult {
  message: string;
  evaluation?: PhysicsEvaluation | undefined;
  keyframes?: Array<{ frame: number; positions: Record<string, Vec3> }> | undefined;
}

function bakeFrames(document: BlenderSceneDocument, world: BlenderPhysicsWorld) {
  const frames: Array<{ frame: number; positions: Record<string, Vec3>; hash: string }> = [];
  for (let frame = world.frameStart; frame <= world.frameEnd; frame++) {
    const evaluation = evaluatePhysics(document, frame);
    const positions: Record<string, Vec3> = {};
    for (const body of evaluation.bodies) positions[body.objectId] = body.position;
    const hash = Object.entries(positions)
      .map(([id, pos]) => `${id}:${pos.map((value) => value.toFixed(4)).join(',')}`)
      .join('|');
    frames.push({ frame, positions, hash });
    if (frames.length >= 10000) break;
  }
  return frames;
}

export function applyPhysicsOperator(
  document: BlenderSceneDocument,
  operator: PhysicsOperator,
  options: PhysicsOperatorOptions = {},
): PhysicsOperatorResult {
  const world = normalizePhysics(document);
  const requireObject = (id?: string) => {
    const object = document.objects.find((candidate) => candidate.id === id);
    if (!object) throw new Error('Object not found');
    return object;
  };
  switch (operator) {
    case 'addBody':
    case 'addActive':
    case 'addPassive': {
      const object = requireObject(options.objectId);
      const type = operator === 'addPassive' ? 'passive' : (options.bodyType ?? 'active');
      world.bodies = world.bodies.filter((body) => body.objectId !== object.id);
      world.bodies.push(defaultRigidBody(object.id, type));
      return { message: `${type} rigid body added to ${object.name}` };
    }
    case 'removeBody': {
      const object = requireObject(options.objectId);
      world.bodies = world.bodies.filter((body) => body.objectId !== object.id);
      return { message: `Rigid body removed from ${object.name}` };
    }
    case 'copyFromActive': {
      const source = world.bodies.find((body) => body.objectId === options.objectId);
      if (!source) throw new Error('Source object has no rigid body');
      for (const targetId of options.targetObjectIds ?? []) {
        requireObject(targetId);
        world.bodies = world.bodies.filter((body) => body.objectId !== targetId);
        world.bodies.push({
          ...structuredClone(source),
          id: `body-${targetId}`,
          objectId: targetId,
        });
      }
      return { message: `Physics copied to ${(options.targetObjectIds ?? []).length} objects` };
    }
    case 'updateBody': {
      const body = world.bodies.find((candidate) => candidate.objectId === options.objectId);
      if (!body) throw new Error('Object has no rigid body');
      Object.assign(body, options.body ?? {});
      normalizePhysics(document);
      return { message: 'Rigid body updated' };
    }
    case 'applyPreset': {
      const body = world.bodies.find((candidate) => candidate.objectId === options.objectId);
      const preset = PHYSICS_PRESETS[options.preset ?? ''];
      if (!body || !preset) throw new Error('Body or preset not found');
      Object.assign(body, preset);
      return { message: `${options.preset} preset applied` };
    }
    case 'addField': {
      const object = requireObject(options.objectId);
      const field = defaultForceField(object.id, options.fieldType ?? 'force');
      field.id = `${field.id}-${world.fields.length + 1}`;
      world.fields.push(field);
      return { message: `${field.type} force field added to ${object.name}` };
    }
    case 'removeField':
      world.fields = world.fields.filter((field) => field.id !== options.fieldId);
      return { message: 'Force field removed' };
    case 'updateField': {
      const field = world.fields.find((candidate) => candidate.id === options.fieldId);
      if (!field) throw new Error('Force field not found');
      Object.assign(field, options.field ?? {});
      normalizePhysics(document);
      return { message: 'Force field updated' };
    }
    case 'addConstraint': {
      const a = requireObject(options.objectId);
      const b = requireObject(options.objectB);
      const constraint = defaultRigidConstraint(a.id, b.id, options.constraintType ?? 'fixed');
      constraint.id = `${constraint.id}-${world.constraints.length + 1}`;
      world.constraints.push(constraint);
      return { message: `${constraint.type} constraint added` };
    }
    case 'removeConstraint':
      world.constraints = world.constraints.filter(
        (constraint) => constraint.id !== options.constraintId,
      );
      return { message: 'Constraint removed' };
    case 'updateConstraint': {
      const constraint = world.constraints.find(
        (candidate) => candidate.id === options.constraintId,
      );
      if (!constraint) throw new Error('Constraint not found');
      Object.assign(constraint, options.constraint ?? {});
      normalizePhysics(document);
      return { message: 'Constraint updated' };
    }
    case 'updateWorld': {
      const {
        bodies: _b,
        fields: _f,
        constraints: _c,
        cache: _cache,
        ...rest
      } = options.world ?? {};
      Object.assign(world, rest);
      normalizePhysics(document);
      return { message: 'Physics world updated' };
    }
    case 'bake': {
      const frames = bakeFrames(document, world);
      // bakeFrames re-normalises the document; write to the live world.
      const live = normalizePhysics(document);
      live.cache = { baked: true, frameStart: live.frameStart, frameEnd: live.frameEnd, frames };
      return {
        message: `Baked ${frames.length} frames`,
        evaluation: evaluatePhysics(document, world.frameEnd),
      };
    }
    case 'freeBake':
      delete world.cache;
      return { message: 'Physics bake freed' };
    case 'bakeToKeyframes': {
      const frames = bakeFrames(document, world).map(({ frame, positions }) => ({
        frame,
        positions,
      }));
      return { message: `Baked ${frames.length} keyframe sets`, keyframes: frames };
    }
    default:
      throw new Error(`Unknown physics operator ${operator}`);
  }
}
