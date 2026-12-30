import { applyLatticeOperator } from '@dockflow/client/lib/blender/apply-lattice-operator';
import type { LatticeOperator } from '@dockflow/client/lib/blender/evaluate-lattice';
import { latticeStatistics } from '@dockflow/client/lib/blender/lattice-statistics';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { latticeInput, latticeOperatorInput } from './blender-lattice-input';
import { loadObject } from './load-object';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Lattice procedures (slice 11), spread into the blender router so
 * they auto-project as MCP tools like every other procedure. */

const objectRef = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
});

async function loadLattice(userId: string, sceneId: number, objectId: string) {
  const { document, object } = await loadObject(userId, sceneId, objectId);
  if (object.kind !== 'lattice' || !object.lattice) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object is not a lattice' });
  }
  return { document, object };
}

export const latticeProcedures = {
  updateLattice: protectedProcedure
    .input(objectRef.extend({ lattice: latticeInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadLattice(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      object.lattice = input.lattice;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: latticeStatistics(object.lattice) };
    }),
  latticeOperator: protectedProcedure
    .input(objectRef.extend({ operator: latticeOperatorInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadLattice(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      try {
        object.lattice = applyLatticeOperator(
          object.lattice as NonNullable<typeof object.lattice>,
          input.operator as LatticeOperator,
        );
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Lattice operator failed',
        });
      }
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: latticeStatistics(object.lattice) };
    }),
  latticeStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { object } = await loadLattice(ctx.session.user.id, input.sceneId, input.objectId);
    return latticeStatistics(object.lattice as NonNullable<typeof object.lattice>);
  }),
};
