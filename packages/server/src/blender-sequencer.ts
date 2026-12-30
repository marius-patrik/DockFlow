import { evaluateSequencer } from '@dockflow/client/lib/blender/evaluate-sequencer';
import { normalizeSequencer } from '@dockflow/client/lib/blender/normalize-sequencer';
import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { SEQUENCER_CATALOGUE } from '@dockflow/client/lib/blender/sequencer';
import { applySequencerOperator } from '@dockflow/client/lib/blender/sequencer-operators';
import { sequencerPlan } from '@dockflow/client/lib/blender/sequencer-plan';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Video Sequencer procedures (slice 34), spread into the blender
 * router so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const num = z.number().finite();
const id = z.string().max(100);

export const sequencerInput = z.object({
  fps: num,
  frameStart: num,
  frameEnd: num,
  currentFrame: num,
  previewRange: z.object({ enabled: z.boolean(), start: num, end: num }),
  channelCount: num,
  activeStripId: z.string().max(1000),
  selectionMode: z.string().max(1000),
  snap: z.object({
    toStrips: z.boolean(),
    toMarkers: z.boolean(),
    toCurrentFrame: z.boolean(),
    thresholdFrames: num,
  }),
  preview: z.object({
    scopes: z.array(z.string().max(64)).max(4),
    safeAreas: z.boolean(),
    metadata: z.boolean(),
    proxySizePercent: num,
    cacheDisplay: z.boolean(),
  }),
  markers: z.array(z.unknown()).max(512),
  strips: z.array(z.unknown()).max(2048),
  clipboard: z.array(z.unknown()).max(128),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeSequencer(document);
  return document;
}

export const sequencerProcedures = {
  sequencer: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { sequencer: document.sequencer, catalogue: SEQUENCER_CATALOGUE };
  }),
  sequencerEvaluate: protectedProcedure
    .input(sceneRef.extend({ frame: num.optional() }))
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return {
        evaluation: evaluateSequencer(document, input.frame),
        plan: sequencerPlan(document),
      };
    }),
  sequencerOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum(SEQUENCER_CATALOGUE.operators),
        stripId: id.optional(),
        stripType: z.string().max(64).optional(),
        effectType: z.string().max(64).optional(),
        modifierType: z.string().max(64).optional(),
        modifierId: id.optional(),
        markerId: id.optional(),
        name: z.string().max(200).optional(),
        frame: num.optional(),
        amount: num.optional(),
        channel: num.optional(),
        settings: z.record(z.string().max(64), z.unknown()).optional(),
        strip: z.record(z.string().max(64), z.unknown()).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applySequencerOperator>;
      try {
        const { sceneId: _sceneId, operator, ...options } = input;
        result = applySequencerOperator(document, operator, options);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Sequencer operator failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        evaluation: result.evaluation,
        plan: result.plan,
        sequencer: document.sequencer,
        catalogue: SEQUENCER_CATALOGUE,
      };
    }),
};
