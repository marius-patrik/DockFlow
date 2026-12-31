import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import {
  maskCoverage,
  normalizeTracking,
  solveReadout,
  stabilizationAt,
  TRACKING_CATALOGUE,
} from '@dockflow/plugin-3d/functions/tracking';
import { applyTrackingOperator } from '@dockflow/plugin-3d/functions/tracking-operators';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene, saveDocument } from './blender-scene-store';
import { protectedProcedure } from './procedure';

/** Motion Tracking procedures (slice 35), spread into the blender
 * router so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const num = z.number().finite();
const id = z.string().max(100);

export const trackingInput = z.object({
  clip: z.record(z.string().max(64), z.unknown()),
  tracks: z.array(z.unknown()).max(2048),
  activeTrackId: z.string().max(100),
  solve: z.record(z.string().max(64), z.unknown()),
  sceneSetup: z.record(z.string().max(64), z.unknown()),
  stabilization: z.record(z.string().max(64), z.unknown()),
  masks: z.array(z.unknown()).max(256),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeTracking(document);
  return document;
}

function evaluate(document: BlenderSceneDocument, frame?: number) {
  const tracking = normalizeTracking(document);
  const at = frame ?? tracking.clip.startFrame;
  return {
    solve: solveReadout(tracking),
    stabilization: stabilizationAt(tracking, at),
    maskCoverage: tracking.masks[0] ? maskCoverage(tracking, tracking.masks[0].id, at) : 0,
  };
}

export const trackingProcedures = {
  tracking: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { tracking: document.tracking, catalogue: TRACKING_CATALOGUE };
  }),
  trackingEvaluate: protectedProcedure
    .input(sceneRef.extend({ frame: num.optional() }))
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return { evaluation: evaluate(document, input.frame) };
    }),
  trackingOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum(TRACKING_CATALOGUE.operators),
        trackId: id.optional(),
        otherTrackId: id.optional(),
        maskId: id.optional(),
        layerId: id.optional(),
        name: z.string().max(200).optional(),
        frame: num.optional(),
        x: num.optional(),
        y: num.optional(),
        maxError: num.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyTrackingOperator>;
      try {
        const { sceneId: _sceneId, ...options } = input;
        result = applyTrackingOperator(document, options);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Tracking operator failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        exportText: result.exportText ?? '',
        evaluation: evaluate(document, input.frame),
        tracking: document.tracking,
        catalogue: TRACKING_CATALOGUE,
      };
    }),
};
