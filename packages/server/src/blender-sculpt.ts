import { applySculptHide } from '@dockflow/client/lib/blender/apply-sculpt-hide';
import { applySculptMaskBy } from '@dockflow/client/lib/blender/apply-sculpt-mask-by';
import { applySculptMultiresOperator } from '@dockflow/client/lib/blender/apply-sculpt-multires-operator';
import { applySculptTrim } from '@dockflow/client/lib/blender/apply-sculpt-trim';
import type { BrushAsset } from '@dockflow/client/lib/blender/brush-assets';
import { builtinBrushAssets } from '@dockflow/client/lib/blender/builtin-brush-assets';
import { meshStatistics } from '@dockflow/client/lib/blender/mesh-statistics';
import { multiresStatistics } from '@dockflow/client/lib/blender/multires-statistics';
import { normalizeBrushAssets } from '@dockflow/client/lib/blender/normalize-brush-assets';
import { paintStatistics } from '@dockflow/client/lib/blender/paint';
import { primitiveMesh } from '@dockflow/client/lib/blender/primitive-mesh';
import { removeBrushAsset } from '@dockflow/client/lib/blender/remove-brush-asset';
import type { BlenderMesh, BlenderObject } from '@dockflow/client/lib/blender/scene-types';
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
} from '@dockflow/client/lib/blender/sculpt';
import type {
  SculptHideOperator,
  SculptMaskByOperator,
  SculptTrimMode,
} from '@dockflow/client/lib/blender/sculpt-advanced';
import type { SculptMultiresOperator } from '@dockflow/client/lib/blender/sculpt-multires';
import { upsertBrushAsset } from '@dockflow/client/lib/blender/upsert-brush-asset';
import { uvStatistics } from '@dockflow/client/lib/blender/uv-unwrap';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { paintBrushInput } from './blender-paint-input';
import { loadObject, loadScene, saveDocument } from './blender-scene-store';
import {
  sculptBrushInput,
  sculptDabInput,
  sculptFaceSetOperatorInput,
  sculptFilterInput,
  sculptHideOperatorInput,
  sculptMaskByOperatorInput,
  sculptMaskOperatorInput,
  sculptMultiresOperatorInput,
} from './blender-sculpt-input';
import { protectedProcedure } from './procedure';

/** Sculpt procedures (slice 14), spread into the blender router so
 * they auto-project as MCP tools. Strokes/filters/remesh run
 * server-side on the editable mesh (primitives materialise first,
 * as with mesh operators). */

export const objectRef = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
});

export function editableMesh(object: BlenderObject): BlenderMesh {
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

export async function mutateMesh(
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
    paint: paintStatistics(object.mesh),
    multires: multiresStatistics(object.mesh),
    uv: uvStatistics(object.mesh),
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
        clothMass: z.number().finite().min(0.01).max(100).optional(),
        clothDamping: z.number().finite().min(0).max(1).optional(),
        clothGravity: z.number().finite().min(-10).max(10).optional(),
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
          { mass: input.clothMass, damping: input.clothDamping, gravity: input.clothGravity },
        ),
      ),
    ),
  sculptMaskBy: protectedProcedure
    .input(
      objectRef.extend({
        operator: sculptMaskByOperatorInput,
        axis: z.number().int().min(0).max(2).optional(),
        threshold: z.number().finite().min(-1).max(1).optional(),
        faceSetId: z.number().int().min(0).max(100000).optional(),
        color: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        min: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        max: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        polygon: z
          .array(z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]))
          .max(512)
          .optional(),
        normal: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        invert: z.boolean().optional(),
        value: z.number().finite().min(0).max(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applySculptMaskBy(mesh, input.operator as SculptMaskByOperator, {
          axis: input.axis,
          threshold: input.threshold,
          faceSetId: input.faceSetId,
          color: input.color,
          min: input.min,
          max: input.max,
          polygon: input.polygon,
          normal: input.normal,
          invert: input.invert,
          value: input.value,
        }),
      ),
    ),
  sculptHide: protectedProcedure
    .input(
      objectRef.extend({
        operator: sculptHideOperatorInput,
        faceSetId: z.number().int().min(0).max(100000).optional(),
        min: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        max: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        polygon: z
          .array(z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]))
          .max(512)
          .optional(),
        normal: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applySculptHide(mesh, input.operator as SculptHideOperator, {
          faceSetId: input.faceSetId,
          min: input.min,
          max: input.max,
          polygon: input.polygon,
          normal: input.normal,
        }),
      ),
    ),
  sculptTrim: protectedProcedure
    .input(
      objectRef.extend({
        mode: z.enum(['box', 'plane', 'projectLine']),
        min: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        max: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        point: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        normal: z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]).optional(),
        invert: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applySculptTrim(mesh, input.mode as SculptTrimMode, {
          min: input.min,
          max: input.max,
          point: input.point,
          normal: input.normal,
          invert: input.invert,
        }),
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
        angleDegrees: z.number().finite().min(0).max(180).optional(),
        iterations: z.number().int().min(1).max(50).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateMesh(ctx.session.user.id, input.sceneId, input.objectId, (mesh) =>
        applySculptFaceSetOperator(mesh, input.operator as SculptFaceSetOperator, {
          seed: input.seed,
          count: input.count,
          activeId: input.activeId,
          angleDegrees: input.angleDegrees,
          iterations: input.iterations,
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
  brushAssets: protectedProcedure
    .input(z.object({ sceneId: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as { brushAssets?: unknown };
      const userAssets = normalizeBrushAssets(document.brushAssets);
      return { assets: [...builtinBrushAssets(), ...userAssets], userAssets };
    }),
  brushAssetSave: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        asset: z.object({
          id: z.string().min(1).max(100),
          name: z.string().trim().min(1).max(80),
          mode: z.enum(['sculpt', 'vertex', 'weight']),
          sculptBrush: sculptBrushInput.optional(),
          paintBrush: paintBrushInput.optional(),
        }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as Parameters<typeof saveDocument>[2];
      try {
        document.brushAssets = upsertBrushAsset(
          normalizeBrushAssets(document.brushAssets),
          input.asset as BrushAsset,
        );
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Brush asset save failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        assets: [...builtinBrushAssets(), ...(document.brushAssets ?? [])],
        userAssets: document.brushAssets ?? [],
      };
    }),
  brushAssetDelete: protectedProcedure
    .input(z.object({ sceneId: z.number().int(), assetId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as Parameters<typeof saveDocument>[2];
      document.brushAssets = removeBrushAsset(
        normalizeBrushAssets(document.brushAssets),
        input.assetId,
      );
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        assets: [...builtinBrushAssets(), ...(document.brushAssets ?? [])],
        userAssets: document.brushAssets ?? [],
      };
    }),
};
