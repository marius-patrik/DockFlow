import { activeWorld } from '@dockflow/client/lib/blender/active-world';
import { applyLightTreeOperator } from '@dockflow/client/lib/blender/apply-light-tree-operator';
import { applyWorldOperator } from '@dockflow/client/lib/blender/apply-world-operator';
import { evaluateLight } from '@dockflow/client/lib/blender/evaluate-light';
import { evaluateWorld } from '@dockflow/client/lib/blender/evaluate-world';
import { normalizeMaterials } from '@dockflow/client/lib/blender/normalize-materials';
import { normalizeWorlds } from '@dockflow/client/lib/blender/normalize-worlds';
import type { BlenderSceneDocument, Vec3 } from '@dockflow/client/lib/blender/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { shaderNodeTreeInput } from './blender-materials-input';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** World + light shader procedures (slice 26), spread into the
 * blender router so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const rayType = z.enum([
  'camera',
  'shadow',
  'diffuse',
  'glossy',
  'reflection',
  'transmission',
  'singular',
]);
const treeOperator = z.enum([
  'add',
  'remove',
  'duplicate',
  'toggleMute',
  'link',
  'unlink',
  'setInput',
  'setProp',
  'setStops',
  'move',
  'rename',
  'autoLayout',
]);
const treeOptions = z.object({
  nodeId: z.string().max(100).optional(),
  nodeType: z.string().max(100).optional(),
  groupId: z.string().max(100).optional(),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
  name: z.string().max(100).optional(),
  socket: z.string().max(100).optional(),
  value: z.union([z.number().finite(), vec3]).optional(),
  prop: z.string().max(100).optional(),
  propValue: z.union([z.string().max(500), z.number().finite(), z.boolean()]).optional(),
  stops: z
    .array(z.object({ position: z.number().min(0).max(1), color: vec3 }))
    .min(2)
    .max(32)
    .optional(),
  link: z
    .object({
      fromNode: z.string().max(100),
      fromSocket: z.string().max(100),
      toNode: z.string().max(100),
      toSocket: z.string().max(100),
    })
    .optional(),
  linkId: z.string().max(100).optional(),
});

export const worldInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  fakeUser: z.boolean(),
  useNodes: z.boolean(),
  color: vec3,
  strength: z.number().finite().min(0).max(100000),
  nodeTree: shaderNodeTreeInput.optional(),
  mist: z.object({
    use: z.boolean(),
    start: z.number().finite(),
    depth: z.number().finite(),
    height: z.number().finite(),
    falloff: z.enum(['quadratic', 'linear', 'inverseQuadratic']),
  }),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeMaterials(document);
  normalizeWorlds(document);
  return document;
}

function worldSummary(document: BlenderSceneDocument) {
  return {
    worlds: document.worlds ?? [],
    activeWorldId: document.activeWorldId ?? null,
    active: activeWorld(document),
    evaluated: evaluateWorld(document, { direction: [0, 1, 0], rayType: 'camera' }),
    evaluatedShadow: evaluateWorld(document, { direction: [0, 1, 0], rayType: 'shadow' }),
  };
}

function badRequest(error: unknown, fallback: string): TRPCError {
  return new TRPCError({
    code: 'BAD_REQUEST',
    message: error instanceof Error ? error.message : fallback,
  });
}

export const worldProcedures = {
  worlds: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return worldSummary(document);
  }),
  worldEvaluate: protectedProcedure
    .input(
      sceneRef.extend({
        direction: vec3.optional(),
        rayType: rayType.optional(),
        distance: z.number().finite().min(0).max(100000).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return {
        evaluation: evaluateWorld(document, {
          ...(input.direction ? { direction: input.direction as Vec3 } : {}),
          ...(input.rayType ? { rayType: input.rayType } : {}),
          ...(input.distance !== undefined ? { distance: input.distance } : {}),
        }),
      };
    }),
  worldOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum([
          'create',
          'duplicate',
          'rename',
          'delete',
          'setActive',
          'toggleFakeUser',
          'purgeUnused',
          'update',
          'treeOperator',
          'resetTree',
        ]),
        worldId: z.string().max(100).optional(),
        name: z.string().max(200).optional(),
        color: vec3.optional(),
        strength: z.number().finite().min(0).max(100000).optional(),
        useNodes: z.boolean().optional(),
        mist: z
          .object({
            use: z.boolean().optional(),
            start: z.number().finite().optional(),
            depth: z.number().finite().optional(),
            height: z.number().finite().optional(),
            falloff: z.enum(['quadratic', 'linear', 'inverseQuadratic']).optional(),
          })
          .optional(),
        treeOperator: treeOperator.optional(),
        treeOptions: treeOptions.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyWorldOperator>;
      try {
        result = applyWorldOperator(document, input.operator, {
          ...(input.worldId ? { worldId: input.worldId } : {}),
          ...(input.name ? { name: input.name } : {}),
          ...(input.color ? { color: input.color as Vec3 } : {}),
          ...(input.strength !== undefined ? { strength: input.strength } : {}),
          ...(input.useNodes !== undefined ? { useNodes: input.useNodes } : {}),
          ...(input.mist ? { mist: input.mist } : {}),
          ...(input.treeOperator ? { treeOperator: input.treeOperator } : {}),
          ...(input.treeOptions
            ? {
                treeOptions: {
                  ...input.treeOptions,
                  ...(input.treeOptions.value !== undefined
                    ? { value: input.treeOptions.value as number | Vec3 }
                    : {}),
                  ...(input.treeOptions.stops
                    ? {
                        stops: input.treeOptions.stops as Array<{
                          position: number;
                          color: Vec3;
                        }>,
                      }
                    : {}),
                },
              }
            : {}),
        });
      } catch (error) {
        throw badRequest(error, 'World operator failed');
      }
      normalizeWorlds(document);
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { scene, world: result.world, ...worldSummary(document) };
    }),
  lightEvaluate: protectedProcedure
    .input(
      sceneRef.extend({
        objectId: z.string().min(1).max(100),
        distance: z.number().finite().min(0).max(100000).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      const object = document.objects.find((o) => o.id === input.objectId);
      if (!object?.light) throw badRequest(new Error('Light not found'), 'Light not found');
      return {
        evaluation: evaluateLight(document, object, {
          ...(input.distance !== undefined ? { distance: input.distance } : {}),
        }),
      };
    }),
  lightTreeOperator: protectedProcedure
    .input(
      sceneRef.extend({
        objectId: z.string().min(1).max(100),
        operator: z.union([treeOperator, z.enum(['resetTree', 'setUseNodes'])]),
        useNodes: z.boolean().optional(),
        treeOptions: treeOptions.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      const object = document.objects.find((o) => o.id === input.objectId);
      if (!object?.light) throw badRequest(new Error('Light not found'), 'Light not found');
      let evaluation: ReturnType<typeof applyLightTreeOperator>;
      try {
        evaluation = applyLightTreeOperator(document, object, input.operator, {
          ...(input.useNodes !== undefined ? { useNodes: input.useNodes } : {}),
          ...(input.treeOptions
            ? {
                ...input.treeOptions,
                ...(input.treeOptions.value !== undefined
                  ? { value: input.treeOptions.value as number | Vec3 }
                  : {}),
                ...(input.treeOptions.stops
                  ? {
                      stops: input.treeOptions.stops as Array<{
                        position: number;
                        color: Vec3;
                      }>,
                    }
                  : {}),
              }
            : {}),
        });
      } catch (error) {
        throw badRequest(error, 'Light tree operator failed');
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { scene, evaluation };
    }),
};
