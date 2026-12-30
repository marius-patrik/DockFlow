import {
  applyParticleOperator,
  evaluateParticleSystem,
  normalizeParticleSystems,
  PARTICLE_CATALOGUE,
} from '@dockflow/plugin-3d/functions/particles';
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Particle procedures (slice 28), spread into the blender router
 * so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const num = z.number().finite();

export const particleSettingsInput = z.object({
  count: num,
  frameStart: num,
  frameEnd: num,
  lifetime: num,
  lifetimeRandom: num,
  emitFrom: z.enum(['faces', 'verts', 'volume']),
  distribution: z.enum(['jittered', 'random', 'grid']),
  velocityNormal: num,
  velocityTangent: num,
  velocityObject: num,
  velocityRandom: num,
  physicsType: z.enum(['newtonian', 'keyed', 'boids', 'fluid', 'none']),
  mass: num,
  drag: num,
  damping: num,
  brownian: num,
  gravityWeight: num,
  subframes: num,
  renderType: z.enum(['halo', 'line', 'path', 'object', 'collection', 'none']),
  size: num,
  scaleRandom: num,
  rotation: num,
  materialSlot: num,
  instanceObjectId: z.string().max(100).optional(),
  instanceCollection: z.string().max(200).optional(),
  childrenType: z.enum(['none', 'simple', 'interpolated']),
  childrenDisplay: num,
  childrenRender: num,
  clump: num,
  roughness: num,
  kink: z.enum(['none', 'curl', 'radial', 'wave', 'braid', 'spiral']),
  kinkAmount: num,
  kinkFrequency: num,
  hairLength: num,
  hairSegments: num,
  hairSteps: num,
  rootRadius: num,
  tipRadius: num,
  closeTip: z.boolean(),
  dynamicsMass: num,
  dynamicsStiffness: num,
  dynamicsDamping: num,
  pinGoal: num,
  densityGroup: z.string().max(200).optional(),
  lengthGroup: z.string().max(200).optional(),
});

export const particleSystemInput = z.object({
  id: z.string().min(1).max(100),
  objectId: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  type: z.enum(['emitter', 'hair']),
  seed: z.number().int(),
  showViewport: z.boolean(),
  showRender: z.boolean(),
  settings: particleSettingsInput,
  groom: z
    .object({
      lengthScale: z.array(num).max(20000),
      offsets: z.array(vec3).max(20000),
    })
    .optional(),
  cache: z
    .object({
      baked: z.boolean(),
      frameStart: num,
      frameEnd: num,
      frames: z.array(z.number().int().nonnegative()).max(10000),
    })
    .optional(),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeParticleSystems(document);
  return document;
}

function summary(document: BlenderSceneDocument, objectId?: string) {
  return {
    systems: (document.particleSystems ?? []).filter(
      (system) => !objectId || system.objectId === objectId,
    ),
    catalogue: PARTICLE_CATALOGUE,
  };
}

function badRequest(error: unknown): TRPCError {
  return new TRPCError({
    code: 'BAD_REQUEST',
    message: error instanceof Error ? error.message : 'Particle operator failed',
  });
}

function trimmedEvaluation(
  evaluation: ReturnType<typeof evaluateParticleSystem>,
  sampleLimit: number,
) {
  const { particles, strands, ...rest } = evaluation;
  return {
    ...rest,
    particles: particles.slice(0, sampleLimit),
    strands: strands.slice(0, sampleLimit),
    particleTotal: particles.length,
    strandTotal: strands.length,
  };
}

export const particleProcedures = {
  particleSystems: protectedProcedure
    .input(sceneRef.extend({ objectId: z.string().max(100).optional() }))
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return summary(document, input.objectId);
    }),
  particleEvaluate: protectedProcedure
    .input(
      sceneRef.extend({
        systemId: z.string().max(100).optional(),
        objectId: z.string().max(100).optional(),
        frame: num.optional(),
        children: z.enum(['display', 'render', 'none']).optional(),
        sampleLimit: z.number().int().min(0).max(5000).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      const systems = (document.particleSystems ?? []).filter(
        (system) =>
          (!input.systemId || system.id === input.systemId) &&
          (!input.objectId || system.objectId === input.objectId),
      );
      if (!systems.length) throw badRequest(new Error('Particle system not found'));
      const sampleLimit = input.sampleLimit ?? 200;
      return {
        evaluations: systems.map((system) =>
          trimmedEvaluation(
            evaluateParticleSystem(document, system, input.frame ?? system.settings.frameStart, {
              children: input.children ?? 'display',
            }),
            sampleLimit,
          ),
        ),
      };
    }),
  particleOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum([
          'add',
          'remove',
          'duplicate',
          'copyToSelected',
          'rename',
          'setType',
          'updateSettings',
          'setSeed',
          'toggleViewport',
          'toggleRender',
          'bake',
          'freeBake',
          'groom',
          'clearGroom',
          'convertToCurves',
          'convertToPointCloud',
        ]),
        systemId: z.string().max(100).optional(),
        objectId: z.string().max(100).optional(),
        targetObjectIds: z.array(z.string().max(100)).max(256).optional(),
        name: z.string().max(200).optional(),
        type: z.enum(['emitter', 'hair']).optional(),
        seed: z.number().int().optional(),
        settings: particleSettingsInput.partial().optional(),
        frame: num.optional(),
        brush: z.enum(['comb', 'length', 'puff', 'cut', 'smooth']).optional(),
        amount: num.optional(),
        direction: vec3.optional(),
        centre: vec3.optional(),
        radius: num.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyParticleOperator>;
      try {
        result = applyParticleOperator(document, input.operator, {
          ...(input.systemId ? { systemId: input.systemId } : {}),
          ...(input.objectId ? { objectId: input.objectId } : {}),
          ...(input.targetObjectIds ? { targetObjectIds: input.targetObjectIds } : {}),
          ...(input.name ? { name: input.name } : {}),
          ...(input.type ? { type: input.type } : {}),
          ...(input.seed !== undefined ? { seed: input.seed } : {}),
          ...(input.settings ? { settings: input.settings } : {}),
          ...(input.frame !== undefined ? { frame: input.frame } : {}),
          ...(input.brush ? { brush: input.brush } : {}),
          ...(input.amount !== undefined ? { amount: input.amount } : {}),
          ...(input.direction ? { direction: input.direction } : {}),
          ...(input.centre ? { centre: input.centre } : {}),
          ...(input.radius !== undefined ? { radius: input.radius } : {}),
        });
      } catch (error) {
        throw badRequest(error);
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        system: result.system ?? null,
        createdObjectId: result.createdObjectId ?? null,
        evaluation: result.evaluation ? trimmedEvaluation(result.evaluation, 200) : null,
        ...summary(document),
      };
    }),
};
