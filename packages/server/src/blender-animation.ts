import {
  ANIMATION_CATALOGUE,
  applyAnimationOperator,
  evaluateAnimation,
  normalizeAnimation,
} from '@dockflow/plugin-3d/functions/animation';
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Animation procedures (slice 31), spread into the blender router
 * so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const num = z.number().finite();
const id = z.string().max(100);

const keyframeInput = z.object({
  frame: num,
  value: num,
  type: z.enum(['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold']),
  interpolation: z.enum(['constant', 'linear', 'bezier']),
  easing: z.enum([
    'auto',
    'sine',
    'quad',
    'cubic',
    'quart',
    'quint',
    'expo',
    'circ',
    'back',
    'bounce',
    'elastic',
  ]),
  easingMode: z.enum(['in', 'out', 'inOut']),
  handleLeft: z.tuple([num, num]),
  handleRight: z.tuple([num, num]),
  handleType: z.enum(['free', 'aligned', 'vector', 'auto', 'autoClamped']),
});
const curveInput = z.object({
  id,
  dataPath: z.string().max(300),
  arrayIndex: num,
  group: z.string().max(200),
  mute: z.boolean(),
  extrapolation: z.enum(['constant', 'linear']),
  keyframes: z.array(keyframeInput).max(100000),
  modifiers: z
    .array(
      z.object({
        id,
        type: z.enum(['generator', 'builtIn', 'cycles', 'noise', 'limits', 'stepped']),
        mute: z.boolean(),
        params: z.array(num).max(16),
        mode: z.string().max(50),
      }),
    )
    .max(64),
});
export const animationInput = z.object({
  frameStart: num,
  frameEnd: num,
  frameStep: num,
  fps: num,
  previewStart: num,
  previewEnd: num,
  usePreviewRange: z.boolean(),
  timeRemapOld: num,
  timeRemapNew: num,
  autoKey: z.boolean(),
  autoKeyMode: z.enum(['addReplace', 'replace']),
  autoKeyOnlyActiveSet: z.boolean(),
  activeKeyingSetId: z.string().max(100),
  activeActionId: id.optional(),
  actions: z
    .array(
      z.object({
        id,
        name: z.string().max(200),
        fakeUser: z.boolean(),
        stashed: z.boolean(),
        slot: z.string().max(200),
        curves: z.array(curveInput).max(4096),
      }),
    )
    .max(512),
  drivers: z
    .array(
      z.object({
        id,
        dataPath: z.string().max(300),
        arrayIndex: num,
        type: z.enum(['scripted', 'averaged', 'sum', 'min', 'max']),
        expression: z.string().max(2000),
        mute: z.boolean(),
        variables: z
          .array(
            z.object({
              name: z.string().max(100),
              type: z.enum([
                'singleProperty',
                'transformChannel',
                'rotationalDifference',
                'distance',
                'contextProperty',
              ]),
              objectId: id.optional(),
              dataPath: z.string().max(300),
              arrayIndex: num,
              targetObjectId: id.optional(),
            }),
          )
          .max(64),
      }),
    )
    .max(1024),
  nlaTracks: z
    .array(
      z.object({
        id,
        name: z.string().max(200),
        mute: z.boolean(),
        solo: z.boolean(),
        lock: z.boolean(),
        strips: z
          .array(
            z.object({
              id,
              name: z.string().max(200),
              actionId: id,
              start: num,
              end: num,
              actionStart: num,
              actionEnd: num,
              blend: z.enum(['replace', 'combine', 'add', 'subtract', 'multiply']),
              influence: num,
              extrapolation: z.enum(['hold', 'holdForward', 'nothing']),
              repeat: num,
              scale: num,
              reverse: z.boolean(),
              mute: z.boolean(),
              meta: z.boolean(),
            }),
          )
          .max(1024),
      }),
    )
    .max(256),
  markers: z
    .array(
      z.object({
        id,
        name: z.string().max(200),
        frame: num,
        cameraObjectId: id.optional(),
      }),
    )
    .max(4096),
  shapeKeys: z
    .array(
      z.object({
        id,
        name: z.string().max(200),
        objectId: id,
        value: num,
        mute: z.boolean(),
        pin: z.boolean(),
        relative: z.boolean(),
        offsets: z.array(z.tuple([num, num, num])).max(1000000),
      }),
    )
    .max(1024),
  keyingSets: z
    .array(
      z.object({
        id,
        name: z.string().max(200),
        paths: z.array(z.string().max(300)).max(256),
      }),
    )
    .max(256),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeAnimation(document);
  return document;
}

export const animationProcedures = {
  animation: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return { animation: document.animation, catalogue: ANIMATION_CATALOGUE };
  }),
  animationEvaluate: protectedProcedure
    .input(sceneRef.extend({ frame: num.optional() }))
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      return {
        evaluation: evaluateAnimation(document, input.frame ?? document.animation?.frameStart ?? 1),
      };
    }),
  animationOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum([
          'updateSettings',
          'insertKeyframe',
          'deleteKeys',
          'moveKeys',
          'scaleKeys',
          'snapKeys',
          'cleanKeys',
          'sampleKeys',
          'decimateKeys',
          'duplicateKeys',
          'addAction',
          'duplicateAction',
          'setActiveAction',
          'stashAction',
          'pushDownAction',
          'addCurve',
          'deleteCurve',
          'addModifier',
          'addDriver',
          'deleteDriver',
          'addNlaTrack',
          'addNlaStrip',
          'updateNlaTrack',
          'addMarker',
          'deleteMarker',
          'addShapeKey',
          'updateShapeKey',
          'mirrorShapeKey',
          'bakeAction',
          'addKeyingSet',
        ]),
        objectId: id.optional(),
        actionId: id.optional(),
        curveId: id.optional(),
        driverId: id.optional(),
        trackId: id.optional(),
        markerId: id.optional(),
        shapeKeyId: id.optional(),
        name: z.string().max(200).optional(),
        frame: num.optional(),
        amount: num.optional(),
        keyingSetId: z.string().max(100).optional(),
        dataPath: z.string().max(300).optional(),
        arrayIndex: num.optional(),
        value: num.optional(),
        modifierType: z.string().max(50).optional(),
        settings: animationInput.partial().optional(),
        driver: z
          .object({
            dataPath: z.string().max(300).optional(),
            arrayIndex: num.optional(),
            type: z.enum(['scripted', 'averaged', 'sum', 'min', 'max']).optional(),
            expression: z.string().max(2000).optional(),
            variables: animationInput.shape.drivers.element.shape.variables.optional(),
          })
          .optional(),
        shapeKey: z
          .object({
            value: num.optional(),
            mute: z.boolean().optional(),
            pin: z.boolean().optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      let result: ReturnType<typeof applyAnimationOperator>;
      try {
        const { sceneId: _sceneId, operator, ...options } = input;
        result = applyAnimationOperator(document, operator, options as never);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Animation operator failed',
        });
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        evaluation: result.evaluation ?? null,
        animation: document.animation,
        catalogue: ANIMATION_CATALOGUE,
      };
    }),
};
