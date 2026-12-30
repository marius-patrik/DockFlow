import { applyPhysicsOperator } from '@dockflow/client/lib/blender/apply-physics-operator';
import { evaluatePhysics } from '@dockflow/client/lib/blender/evaluate-physics';
import { normalizePhysics } from '@dockflow/client/lib/blender/normalize-physics';
import { PHYSICS_CATALOGUE } from '@dockflow/client/lib/blender/physics';
import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Physics procedures (slice 29), spread into the blender router
 * so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const num = z.number().finite();

export const rigidBodyInput = z.object({
  id: z.string().min(1).max(100),
  objectId: z.string().min(1).max(100),
  type: z.enum(['active', 'passive']),
  mass: num,
  shape: z.enum(['box', 'sphere', 'capsule', 'cylinder', 'cone', 'convexHull', 'mesh', 'compound']),
  friction: num,
  restitution: num,
  linearDamping: num,
  angularDamping: num,
  collisionMargin: num,
  collisionGroups: z.array(z.number().int()).max(20),
  useDeactivation: z.boolean(),
  deactivateLinearVelocity: num,
  deactivateAngularVelocity: num,
  startAsleep: z.boolean(),
  kinematic: z.boolean(),
  initialVelocity: vec3,
  initialAngularVelocity: vec3,
  collision: z.object({
    damping: num,
    friction: num,
    stickiness: num,
    thicknessOuter: num,
    thicknessInner: num,
    killParticles: z.boolean(),
    absorption: num,
  }),
});

export const forceFieldInput = z.object({
  id: z.string().min(1).max(100),
  objectId: z.string().min(1).max(100),
  type: z.enum([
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
  ]),
  strength: num,
  flow: num,
  noise: num,
  seed: num,
  falloffPower: num,
  minDistance: num,
  maxDistance: num,
  direction: vec3,
  weights: z.object({
    gravity: num,
    particles: num,
    rigidBody: num,
    cloth: num,
    softBody: num,
  }),
});

export const rigidConstraintInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().max(200),
  type: z.enum([
    'fixed',
    'point',
    'hinge',
    'slider',
    'piston',
    'generic',
    'genericSpring',
    'motor',
  ]),
  objectA: z.string().min(1).max(100),
  objectB: z.string().min(1).max(100),
  enabled: z.boolean(),
  breakable: z.boolean(),
  breakingThreshold: num,
  collideConnected: z.boolean(),
  limitMin: num,
  limitMax: num,
  springStiffness: num,
  springDamping: num,
  motorSpeed: num,
  motorTorque: num,
});

export const physicsWorldInput = z.object({
  gravity: vec3,
  stepsPerSecond: num,
  solverIterations: num,
  splitImpulse: z.boolean(),
  timeScale: num,
  frameStart: num,
  frameEnd: num,
  bodies: z.array(rigidBodyInput).max(1024),
  fields: z.array(forceFieldInput).max(512),
  constraints: z.array(rigidConstraintInput).max(1024),
  cache: z
    .object({
      baked: z.boolean(),
      frameStart: num,
      frameEnd: num,
      frames: z
        .array(
          z.object({
            frame: num,
            positions: z.record(z.string(), vec3),
            hash: z.string().max(100000),
          }),
        )
        .max(10000),
    })
    .optional(),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizePhysics(document);
  return document;
}

function badRequest(error: unknown): TRPCError {
  return new TRPCError({
    code: 'BAD_REQUEST',
    message: error instanceof Error ? error.message : 'Physics operator failed',
  });
}

export const physicsProcedures = {
  physicsWorld: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { world: document.physics, catalogue: PHYSICS_CATALOGUE };
  }),
  physicsEvaluate: protectedProcedure
    .input(sceneRef.extend({ frame: num.optional() }))
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return {
        evaluation: evaluatePhysics(document, input.frame ?? document.physics?.frameStart ?? 1),
      };
    }),
  physicsOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum([
          'addBody',
          'addActive',
          'addPassive',
          'removeBody',
          'copyFromActive',
          'updateBody',
          'applyPreset',
          'addField',
          'removeField',
          'updateField',
          'addConstraint',
          'removeConstraint',
          'updateConstraint',
          'updateWorld',
          'bake',
          'freeBake',
          'bakeToKeyframes',
        ]),
        objectId: z.string().max(100).optional(),
        objectB: z.string().max(100).optional(),
        targetObjectIds: z.array(z.string().max(100)).max(256).optional(),
        bodyType: z.enum(['active', 'passive']).optional(),
        fieldType: forceFieldInput.shape.type.optional(),
        constraintType: rigidConstraintInput.shape.type.optional(),
        fieldId: z.string().max(100).optional(),
        constraintId: z.string().max(100).optional(),
        preset: z.string().max(100).optional(),
        body: rigidBodyInput.partial().optional(),
        field: forceFieldInput.partial().optional(),
        constraint: rigidConstraintInput.partial().optional(),
        world: physicsWorldInput.partial().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyPhysicsOperator>;
      try {
        result = applyPhysicsOperator(document, input.operator, {
          ...(input.objectId ? { objectId: input.objectId } : {}),
          ...(input.objectB ? { objectB: input.objectB } : {}),
          ...(input.targetObjectIds ? { targetObjectIds: input.targetObjectIds } : {}),
          ...(input.bodyType ? { bodyType: input.bodyType } : {}),
          ...(input.fieldType ? { fieldType: input.fieldType } : {}),
          ...(input.constraintType ? { constraintType: input.constraintType } : {}),
          ...(input.fieldId ? { fieldId: input.fieldId } : {}),
          ...(input.constraintId ? { constraintId: input.constraintId } : {}),
          ...(input.preset ? { preset: input.preset } : {}),
          ...(input.body ? { body: input.body } : {}),
          ...(input.field ? { field: input.field } : {}),
          ...(input.constraint ? { constraint: input.constraint } : {}),
          ...(input.world ? { world: input.world } : {}),
        });
      } catch (error) {
        throw badRequest(error);
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        evaluation: result.evaluation ?? null,
        keyframes: result.keyframes ?? null,
        world: document.physics,
        catalogue: PHYSICS_CATALOGUE,
      };
    }),
};
