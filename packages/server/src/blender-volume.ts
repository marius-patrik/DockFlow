import { applyPointCloudOperator } from '@dockflow/client/lib/blender/apply-point-cloud-operator';
import { applyVolumeOperator } from '@dockflow/client/lib/blender/apply-volume-operator';
import { defaultPointCloud } from '@dockflow/client/lib/blender/default-point-cloud';
import { defaultVolume } from '@dockflow/client/lib/blender/default-volume';
import { normalizePointCloud } from '@dockflow/client/lib/blender/normalize-point-cloud';
import { normalizeVolume } from '@dockflow/client/lib/blender/normalize-volume';
import { pointCloudStatistics } from '@dockflow/client/lib/blender/point-cloud-statistics';
import type { BlenderObject } from '@dockflow/client/lib/blender/scene-types';
import { volumeSlice } from '@dockflow/client/lib/blender/volume-slice';
import { volumeStatistics } from '@dockflow/client/lib/blender/volume-statistics';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  pointCloudInput,
  pointCloudOperatorInput,
  volumeInput,
  volumeOperatorInput,
} from './blender-volume-input';
import { loadObject } from './load-object';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Volume + point cloud procedures (slice 13), spread into the
 * blender router so they auto-project as MCP tools. Updates and
 * operators normalise server-side; statistics/slice return the
 * derived readouts agents and the panel both display. */

const objectRef = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
});

async function loadKind(
  userId: string,
  sceneId: number,
  objectId: string,
  kind: BlenderObject['kind'],
) {
  const { document, object } = await loadObject(userId, sceneId, objectId);
  if (object.kind !== kind) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Object is not a ${kind}` });
  }
  return { document, object };
}

export const volumeProcedures = {
  updateVolume: protectedProcedure
    .input(objectRef.extend({ volume: volumeInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadKind(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
        'volume',
      );
      object.volume = normalizeVolume(input.volume);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: volumeStatistics(object.volume) };
    }),
  volumeOperator: protectedProcedure
    .input(objectRef.extend({ operator: volumeOperatorInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadKind(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
        'volume',
      );
      object.volume = applyVolumeOperator(object.volume ?? defaultVolume(), input.operator);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: volumeStatistics(object.volume) };
    }),
  volumeStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { object } = await loadKind(ctx.session.user.id, input.sceneId, input.objectId, 'volume');
    return volumeStatistics(object.volume ?? defaultVolume());
  }),
  volumeSlice: protectedProcedure
    .input(
      objectRef.extend({
        axis: z.union([z.literal(0), z.literal(1), z.literal(2)]),
        position: z.number().finite(),
        grid: z.string().min(1).max(100).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { object } = await loadKind(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
        'volume',
      );
      return volumeSlice(object.volume ?? defaultVolume(), input.axis, input.position, input.grid);
    }),
  updatePointCloud: protectedProcedure
    .input(objectRef.extend({ pointCloud: pointCloudInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadKind(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
        'pointCloud',
      );
      object.pointCloud = normalizePointCloud(input.pointCloud);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: pointCloudStatistics(object.pointCloud) };
    }),
  pointCloudOperator: protectedProcedure
    .input(objectRef.extend({ operator: pointCloudOperatorInput }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadKind(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
        'pointCloud',
      );
      object.pointCloud = applyPointCloudOperator(
        object.pointCloud ?? defaultPointCloud(),
        input.operator,
      );
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: pointCloudStatistics(object.pointCloud) };
    }),
  pointCloudStatistics: protectedProcedure.input(objectRef).query(async ({ ctx, input }) => {
    const { object } = await loadKind(
      ctx.session.user.id,
      input.sceneId,
      input.objectId,
      'pointCloud',
    );
    return pointCloudStatistics(object.pointCloud ?? defaultPointCloud());
  }),
};
