import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type {
  BlenderCollisionShape,
  BlenderForceField,
  BlenderForceFieldType,
  BlenderObject,
  BlenderPhysicsWorld,
  BlenderRigidBody,
  BlenderRigidConstraint,
  BlenderRigidConstraintType,
  Vec3,
} from './scene-types';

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

export interface SimBody {
  body: BlenderRigidBody;
  object: BlenderObject;
  position: Vec3;
  velocity: Vec3;
  angularVelocity: Vec3;
  radius: number;
  sleeping: boolean;
  movable: boolean;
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
export { applyPhysicsOperator } from './apply-physics-operator';
export { defaultForceField } from './default-force-field';
export { defaultPhysicsWorld } from './default-physics-world';
export { defaultRigidBody } from './default-rigid-body';
export { evaluatePhysics } from './evaluate-physics';
export { forceFieldAcceleration } from './force-field-acceleration';
export { normalizePhysics } from './normalize-physics';
