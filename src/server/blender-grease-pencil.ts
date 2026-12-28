import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  applyGreasePencilOperator,
  evaluateGreasePencil,
  GREASE_PENCIL_CATALOGUE,
  type GreasePencilOperator,
  type GreasePencilOperatorOptions,
  greasePencilObjects,
  greasePencilStatistics,
  normalizeGreasePencil,
} from '../lib/blender/grease-pencil';
import type { BlenderSceneDocument } from '../lib/blender/scene-types';
import { loadScene, saveDocument } from './blender-scene-store';
import { protectedProcedure } from './procedure';

/** Grease Pencil procedures (slice 36, §14), spread into the
 * blender router so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const num = z.number().finite();
const vec3 = z.tuple([num, num, num]);
const vec2 = z.tuple([num, num]);
const id = z.string().min(1).max(100);

const pointInput = z.object({
  co: vec3,
  radius: num,
  opacity: num,
  rotation: num,
  uv: vec2,
  pressure: num,
  select: z.boolean().optional(),
});
const strokeInput = z.object({
  id,
  materialId: id,
  cyclic: z.boolean(),
  caps: z.enum(['round', 'flat']),
  fill: z.boolean(),
  depthOrder: num,
  select: z.boolean().optional(),
  points: z.array(pointInput).max(20000),
});
export const greasePencilInput = z.object({
  layers: z
    .array(
      z.object({
        id,
        name: z.string().trim().min(1).max(200),
        hide: z.boolean(),
        lock: z.boolean(),
        opacity: num,
        blendMode: z.enum(['regular', 'multiply', 'add', 'subtract', 'divide']),
        maskLayerIds: z.array(id).max(64),
        invertMask: z.boolean(),
        parentObjectId: id.nullable(),
        parentBone: z.string().max(200),
        useInViewLayer: z.boolean(),
        lineChange: z.boolean(),
        onionSkin: z.boolean(),
        frames: z
          .array(
            z.object({
              frame: z.number().int(),
              type: z.enum(['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold']),
              strokes: z.array(strokeInput).max(5000),
            }),
          )
          .max(2000),
      }),
    )
    .max(256),
  materials: z
    .array(
      z.object({
        id,
        name: z.string().trim().min(1).max(200),
        stroke: z.object({
          show: z.boolean(),
          color: vec3,
          alpha: num,
          style: z.enum(['solid', 'texture', 'dots', 'dashes']),
          textureId: id.optional(),
        }),
        fill: z.object({
          show: z.boolean(),
          color: vec3,
          alpha: num,
          style: z.enum(['solid', 'gradient', 'texture', 'hatch']),
          gradientEnd: vec3.optional(),
          textureId: id.optional(),
          hatchAngle: num,
          hatchSpacing: num,
        }),
        holdout: z.boolean(),
        selfOverlap: z.boolean(),
      }),
    )
    .max(256),
  activeLayerId: id,
  activeMaterialId: id,
  drawSettings: z.object({
    placement: z.enum(['view', 'cursor', 'surface', 'origin']),
    depthOrder: num,
    alignToView: z.boolean(),
    addCaps: z.boolean(),
    autoMerge: num,
    pinMaterial: z.boolean(),
  }),
  onion: z.object({
    use: z.boolean(),
    before: z.number().int().min(0).max(32),
    after: z.number().int().min(0).max(32),
    colorBefore: vec3,
    colorAfter: vec3,
    opacity: num,
    ghostTypes: z
      .array(z.enum(['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold']))
      .max(5),
  }),
  clipboard: z.array(strokeInput).max(5000).optional(),
});

const brushInput = z
  .object({
    kind: z.enum([
      'pencil',
      'pen',
      'ink',
      'marker',
      'airbrush',
      'chalk',
      'fill',
      'eraserPoint',
      'eraserStroke',
      'eraserSoft',
    ]),
    radius: num,
    strength: num,
    hardness: num,
    aspect: num,
    angle: num,
    jitter: num,
    stabilizer: num,
    pressureCurve: num,
    seed: z.number().int(),
  })
  .partial();

const operatorOptions = {
  objectId: id.optional(),
  name: z.string().trim().min(1).max(200).optional(),
  frame: z.number().int().optional(),
  layerId: id.optional(),
  materialId: id.optional(),
  strokeIds: z.array(id).max(5000).optional(),
  samples: z
    .array(z.object({ co: vec3, pressure: num.optional() }))
    .max(20000)
    .optional(),
  brush: brushInput.optional(),
  fill: z
    .object({
      threshold: num,
      extend: num,
      dilate: num,
      invert: z.boolean(),
      unoccluded: z.boolean(),
      transparentAreas: z.boolean(),
      leakageFix: z.boolean(),
    })
    .partial()
    .optional(),
  seedPoint: vec3.optional(),
  translation: vec3.optional(),
  scale: num.optional(),
  rotationZ: num.optional(),
  amount: num.optional(),
  direction: z.enum(['up', 'down']).optional(),
  layer: z
    .object({
      name: z.string().trim().min(1).max(200),
      hide: z.boolean(),
      lock: z.boolean(),
      opacity: num,
      blendMode: z.enum(['regular', 'multiply', 'add', 'subtract', 'divide']),
      maskLayerIds: z.array(id).max(64),
      invertMask: z.boolean(),
      parentObjectId: id.nullable(),
      parentBone: z.string().max(200),
      useInViewLayer: z.boolean(),
      lineChange: z.boolean(),
      onionSkin: z.boolean(),
    })
    .partial()
    .optional(),
  material: z
    .object({
      name: z.string().trim().min(1).max(200),
      stroke: z
        .object({
          show: z.boolean(),
          color: vec3,
          alpha: num,
          style: z.enum(['solid', 'texture', 'dots', 'dashes']),
          textureId: id.optional(),
        })
        .partial(),
      fill: z
        .object({
          show: z.boolean(),
          color: vec3,
          alpha: num,
          style: z.enum(['solid', 'gradient', 'texture', 'hatch']),
          gradientEnd: vec3.optional(),
          textureId: id.optional(),
          hatchAngle: num,
          hatchSpacing: num,
        })
        .partial(),
      holdout: z.boolean(),
      selfOverlap: z.boolean(),
    })
    .partial()
    .optional(),
  point: pointInput.partial().optional(),
  stroke: z
    .object({
      cyclic: z.boolean(),
      caps: z.enum(['round', 'flat']),
      fill: z.boolean(),
      depthOrder: num,
      materialId: id,
    })
    .partial()
    .optional(),
  targetFrame: z.number().int().optional(),
  selectedFrames: z.array(z.number().int()).max(2000).optional(),
  falloff: num.optional(),
  settings: z
    .object({
      placement: z.enum(['view', 'cursor', 'surface', 'origin']),
      depthOrder: num,
      alignToView: z.boolean(),
      addCaps: z.boolean(),
      autoMerge: num,
      pinMaterial: z.boolean(),
    })
    .partial()
    .optional(),
  onion: z
    .object({
      use: z.boolean(),
      before: z.number().int().min(0).max(32),
      after: z.number().int().min(0).max(32),
      colorBefore: vec3,
      colorAfter: vec3,
      opacity: num,
      ghostTypes: z.array(z.enum(['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold'])),
    })
    .partial()
    .optional(),
  sourceObjectId: id.optional(),
};

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  for (const object of greasePencilObjects(document)) normalizeGreasePencil(object);
  return document;
}

function badRequest(error: unknown): TRPCError {
  return new TRPCError({
    code: 'BAD_REQUEST',
    message: error instanceof Error ? error.message : 'Grease pencil operator failed',
  });
}

function mutation(operators: readonly GreasePencilOperator[]) {
  return protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum(operators as [GreasePencilOperator, ...GreasePencilOperator[]]),
        preset: z.enum(['blank', 'stroke', 'monkey', 'lineArt']).optional(),
        ...operatorOptions,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      const { sceneId: _sceneId, operator, ...options } = input;
      let result: ReturnType<typeof applyGreasePencilOperator>;
      try {
        result = applyGreasePencilOperator(
          document,
          operator,
          options as GreasePencilOperatorOptions,
        );
      } catch (error) {
        throw badRequest(error);
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        objectId: result.objectId,
        createdObjectId: result.createdObjectId ?? null,
        leakage: result.leakage ?? null,
      };
    });
}

export const greasePencilProcedures = {
  greasePencilCatalogue: protectedProcedure.query(() => GREASE_PENCIL_CATALOGUE),
  greasePencilAdd: mutation(['add']),
  greasePencilDraw: mutation(['draw', 'erase']),
  greasePencilFill: mutation(['fill']),
  greasePencilEdit: mutation([
    'select',
    'transform',
    'extrude',
    'subdivide',
    'dissolve',
    'separate',
    'copy',
    'paste',
    'simplify',
    'setPoint',
    'setStroke',
    'updateSettings',
  ]),
  greasePencilLayer: mutation(['layerAdd', 'layerRemove', 'layerMove', 'layerUpdate']),
  greasePencilMaterial: mutation(['materialAdd', 'materialUpdate', 'materialRemove']),
  greasePencilKeyframe: mutation([
    'keyframeInsert',
    'keyframeDelete',
    'keyframeBlank',
    'keyframeDuplicate',
    'keyframeBreakdown',
    'multiframeTransform',
  ]),
  greasePencilConvert: mutation(['convertToCurve', 'convertToMesh', 'convertFromObject']),
  greasePencilEvaluate: protectedProcedure
    .input(
      sceneRef.extend({
        objectId: id.optional(),
        frame: z.number().int().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      const objects = greasePencilObjects(document).filter(
        (o) => !input.objectId || o.id === input.objectId,
      );
      if (objects.length === 0) throw badRequest(new Error('Grease pencil object not found'));
      const frame = input.frame ?? 1;
      return {
        evaluations: objects.map((object) => {
          const data = normalizeGreasePencil(object);
          const evaluation = evaluateGreasePencil(data, frame);
          return {
            objectId: object.id,
            frame,
            statistics: greasePencilStatistics(data, frame),
            strokes: evaluation.strokes.slice(0, 500),
            ghosts: evaluation.ghosts.slice(0, 500),
            warnings: evaluation.warnings,
          };
        }),
      };
    }),
};
