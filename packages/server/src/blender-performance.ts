import { normalizePerformance } from '@dockflow/client/lib/blender/normalize-performance';
import { PERFORMANCE_CATALOGUE } from '@dockflow/client/lib/blender/performance';
import { applyPerformanceOperator } from '@dockflow/client/lib/blender/performance-operators';
import { performanceReadout } from '@dockflow/client/lib/blender/performance-readout';
import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Performance procedures (slice 39), spread into the blender
 * router so they auto-project as MCP tools. Simplify/streaming/
 * job/undo/presence edits are applied server-side; the client
 * only renders state. */

const sceneRef = z.object({ sceneId: z.number().int() });
const id = z.string().max(100);

export const performanceInput = z.object({
  frameBudget: z.record(z.string().max(64), z.unknown()),
  simplify: z.record(z.string().max(64), z.unknown()),
  streaming: z.record(z.string().max(64), z.unknown()),
  depsgraph: z.record(z.string().max(64), z.unknown()),
  undo: z.record(z.string().max(64), z.unknown()),
  jobs: z.record(z.string().max(64), z.unknown()),
  save: z.record(z.string().max(64), z.unknown()),
  load: z.record(z.string().max(64), z.unknown()),
  textureCache: z.record(z.string().max(64), z.unknown()),
  renderer: z.record(z.string().max(64), z.unknown()),
  collaboration: z.record(z.string().max(64), z.unknown()),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizePerformance(document);
  return document;
}

export const performanceProcedures = {
  performance: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { performance: document.performance, catalogue: PERFORMANCE_CATALOGUE };
  }),
  performanceEvaluate: protectedProcedure
    .input(
      sceneRef.extend({
        changedIds: z.array(id).max(512).optional(),
        changeKind: z.enum(['transform', 'geometry', 'material', 'visibility']).optional(),
        webgpuAvailable: z.boolean().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return {
        evaluation: performanceReadout(document, {
          changedIds: input.changedIds,
          changeKind: input.changeKind,
          webgpuAvailable: input.webgpuAvailable,
        }),
      };
    }),
  performanceOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum(PERFORMANCE_CATALOGUE.operators),
        key: z.string().max(100).optional(),
        value: z.union([z.string().max(200), z.number().finite(), z.boolean()]).optional(),
        jobId: id.optional(),
        kind: z.string().max(40).optional(),
        label: z.string().max(200).optional(),
        priority: z.number().finite().optional(),
        progress: z.number().finite().optional(),
        deltaBytes: z.number().finite().optional(),
        snapshotBytes: z.number().finite().optional(),
        stepKind: z.string().max(40).optional(),
        imageId: id.optional(),
        actorId: id.optional(),
        name: z.string().max(200).optional(),
        color: z.string().max(20).optional(),
        objectIds: z.array(id).max(512).optional(),
        at: z.number().finite().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyPerformanceOperator>;
      try {
        const { sceneId: _sceneId, ...options } = input;
        result = applyPerformanceOperator(document, options);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Performance operator failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        output: result.output,
        evaluation: performanceReadout(document),
        performance: document.performance,
        catalogue: PERFORMANCE_CATALOGUE,
      };
    }),
};
