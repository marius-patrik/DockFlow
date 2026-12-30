import { applySurfaceOperator } from '@dockflow/client/lib/blender/apply-surface-operator';
import type { SurfaceOperator } from '@dockflow/client/lib/blender/evaluate-surface';
import { surfaceStatistics } from '@dockflow/client/lib/blender/surface-statistics';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { surfaceInput, surfaceOperatorInput } from './blender-surface-input';
import { loadObject } from './load-object';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** NURBS surface procedures (slice 10), spread into the blender
 * router so they auto-project as MCP tools like every other
 * procedure. */

const objectRef = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
});

async function loadSurface(userId: string, sceneId: number, objectId: string) {
  const { document, object } = await loadObject(userId, sceneId, objectId);
  if (object.kind !== 'surface' || !object.surface) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object is not a surface' });
  }
  return { document, object };
}

export const surfaceProcedures = {
  updateSurface: protectedProcedure
    .input(objectRef.extend({ surface: surfaceInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadSurface(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      object.surface = input.surface;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: surfaceStatistics(object.surface) };
    }),
  surfaceOperator: protectedProcedure
    .input(objectRef.extend({ operator: surfaceOperatorInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadSurface(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      try {
        object.surface = applySurfaceOperator(
          object.surface as NonNullable<typeof object.surface>,
          input.operator as SurfaceOperator,
        );
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Surface operator failed',
        });
      }
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: surfaceStatistics(object.surface) };
    }),
  surfaceStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { object } = await loadSurface(ctx.session.user.id, input.sceneId, input.objectId);
    return surfaceStatistics(object.surface as NonNullable<typeof object.surface>);
  }),
};
