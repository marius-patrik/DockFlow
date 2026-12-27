import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { meshStatistics } from '../lib/blender/mesh-operators';
import { primitiveMesh } from '../lib/blender/primitive-mesh';
import type { BlenderMesh, BlenderObject } from '../lib/blender/scene-types';
import {
  applySculptFaceSetOperator,
  applySculptFilter,
  applySculptMaskOperator,
  applySculptStroke,
  dynamicTopology,
  type SculptBrush,
  type SculptDab,
  type SculptFaceSetOperator,
  type SculptFilterType,
  type SculptMaskOperator,
  sculptStatistics,
  voxelRemesh,
} from '../lib/blender/sculpt';
import {
  applySculptMultiresOperator,
  multiresStatistics,
  type SculptMultiresOperator,
} from '../lib/blender/sculpt-multires';
import { loadObject, saveDocument } from './blender-scene-store';
import {
  sculptBrushInput,
  sculptDabInput,
  sculptFaceSetOperatorInput,
  sculptFilterInput,
  sculptMaskOperatorInput,
  sculptMultiresOperatorInput,
} from './blender-sculpt-input';
import { protectedProcedure } from './procedure';

/** Sculpt procedures (slice 14), spread into the blender router so
 * they auto-project as MCP tools. Strokes/filters/remesh run
 * server-side on the editable mesh (primitives materialise first,
 * as with mesh operators). */

const objectRef = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
});

function editableMesh(object: BlenderObject): BlenderMesh {
  if (object.mesh) return object.mesh;
  if (object.kind === 'primitive' && object.primitive) {
    object.mesh = primitiveMesh(object.primitive);
    return object.mesh;
  }
  throw new TRPCError({
    code: 'BAD_REQUEST',
    message: 'Object has no editable mesh (convert it first)',
  });
}

async function mutateMesh(
  userId: string,
  sceneId: number,
  objectId: string,
  apply: (mesh: BlenderMesh) => BlenderMesh,
) {
  const { document, object } = await loadObject(userId, sceneId, objectId);
  try {
    object.mesh = apply(editableMesh(object));
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'Sculpt operator failed',
    });
  }
  const saved = await saveDocument(userId, sceneId, document);
  return {
    object,
    scene: saved,
    statistics: meshStatistics(object.mesh),
    sculpt: sculptStatistics(object.mesh),
    multires: multiresStatistics(object.mesh),
  };
}

export const sculptProcedures = {
  sculptStroke: protectedProcedure
    .input(
      objectRef.extend({
        brush: sculptBrushInput,
        points: z.array(sculptDabInput).min(1).max(4000),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applySculptStroke(mesh, input.brush as SculptBrush, input.points as SculptDab[]),
      ),
    ),
  sculptFilter: protectedProcedure
    .input(
      objectRef.extend({
        filter: sculptFilterInput,
        strength: z.number().finite().min(-2).max(2),
        iterations: z.number().int().min(1).max(100),
        seed: z.number().int().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applySculptFilter(
          mesh,
          input.filter as SculptFilterType,
          input.strength,
          input.iterations,
          input.seed ?? 1,
        ),
      ),
    ),
  sculptMaskOperator: protectedProcedure
    .input(
      objectRef.extend({
        operator: sculptMaskOperatorInput,
        iterations: z.number().int().min(1).max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applySculptMaskOperator(mesh, input.operator as SculptMaskOperator, input.iterations ?? 1),
      ),
    ),
  sculptFaceSetOperator: protectedProcedure
    .input(
      objectRef.extend({
        operator: sculptFaceSetOperatorInput,
        seed: z.number().int().optional(),
        count: z.number().int().min(1).max(64).optional(),
        activeId: z.number().int().min(1).max(100000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applySculptFaceSetOperator(mesh, input.operator as SculptFaceSetOperator, {
          seed: input.seed,
          count: input.count,
          activeId: input.activeId,
        }),
      ),
    ),
  sculptRemesh: protectedProcedure
    .input(
      objectRef.extend({
        mode: z.enum(['voxel', 'dyntopo']),
        voxelSize: z.number().finite().min(0.001).max(10).optional(),
        detailSize: z.number().finite().min(0.001).max(10).optional(),
        centre: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        radius: z.number().finite().min(0).max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        input.mode === 'voxel'
          ? voxelRemesh(mesh, input.voxelSize ?? 0.1)
          : dynamicTopology(
              mesh,
              input.centre ?? [0, 0, 0],
              input.radius ?? 0,
              input.detailSize ?? 0.1,
            ),
      ),
    ),
  sculptMultires: protectedProcedure
    .input(
      objectRef.extend({
        operator: sculptMultiresOperatorInput,
        level: z.number().int().min(0).max(6).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applySculptMultiresOperator(mesh, input.operator as SculptMultiresOperator, input.level),
      ),
    ),
  sculptStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { object } = await loadObject(ctx.session.user.id, input.sceneId, input.objectId);
    return sculptStatistics(editableMesh(object));
  }),
};
