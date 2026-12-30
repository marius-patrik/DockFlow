import { applyMetaballOperator } from '@dockflow/client/lib/blender/apply-metaball-operator';
import type { MetaballOperator } from '@dockflow/client/lib/blender/evaluate-metaball';
import { metaballFamily } from '@dockflow/client/lib/blender/metaball-family';
import { metaballStatistics } from '@dockflow/client/lib/blender/metaball-statistics';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { metaballInput, metaballOperatorInput } from './blender-metaball-input';
import { loadObject } from './load-object';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Metaball procedures (slice 8), spread into the blender router so
 * they auto-project as MCP tools like every other procedure.
 * Statistics are family-aware: the basis object's threshold and
 * resolution apply to the combined family field. */

const objectRef = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
});

async function loadMetaball(userId: string, sceneId: number, objectId: string) {
  const { document, object } = await loadObject(userId, sceneId, objectId);
  if (object.kind !== 'metaball' || !object.metaball) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object is not a metaball' });
  }
  return { document, object };
}

function familyStatistics(
  document: Parameters<typeof metaballFamily>[0],
  object: Parameters<typeof metaballFamily>[1],
) {
  const family = metaballFamily(document, object);
  if (!family?.basis.metaball) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object is not a metaball' });
  }
  return {
    ...metaballStatistics(family.basis.metaball, family.elements),
    basisId: family.basis.id,
    familyMembers: family.memberIds,
  };
}

export const metaballProcedures = {
  updateMetaball: protectedProcedure
    .input(objectRef.extend({ metaball: metaballInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadMetaball(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      object.metaball = input.metaball;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: familyStatistics(document, object) };
    }),
  metaballOperator: protectedProcedure
    .input(objectRef.extend({ operator: metaballOperatorInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadMetaball(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      try {
        object.metaball = applyMetaballOperator(
          object.metaball as NonNullable<typeof object.metaball>,
          input.operator as MetaballOperator,
        );
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Metaball operator failed',
        });
      }
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: familyStatistics(document, object) };
    }),
  metaballStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { document, object } = await loadMetaball(
      ctx.session.user.id,
      input.sceneId,
      input.objectId,
    );
    return familyStatistics(document, object);
  }),
};
