import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  applyGreasePencilOperator,
  evaluateGreasePencil,
  GREASE_PENCIL_BRUSHES,
  GREASE_PENCIL_CATALOGUE,
  normalizeGreasePencils,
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

/** Grease Pencil procedures (slice 32), spread into the blender
 * router so they auto-project as MCP tools. */

const sceneRef = z.object({ sceneId: z.number().int() });
const num = z.number().finite();
const id = z.string().max(100);
const vec3 = z.tuple([num, num, num]);
const rgba = z.tuple([num, num, num, num]);

const pointInput = z.object({
  position: vec3,
  radius: num,
  opacity: num,
  rotation: num,
  uv: z.tuple([num, num]),
  color: rgba,
  weight: num,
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
  capStart: z.enum(['round', 'flat']),
  capEnd: z.enum(['round', 'flat']),
  selected: z.boolean(),
  fill: z.boolean(),
  points: z.array(pointInput).max(100000),
});
export const greasePencilInput = z.object({
  id,
  name: z.string().max(200),
  activeLayerId: id.optional(),
  activeMaterialId: id.optional(),
  drawSettings: z.object({
    placement: z.enum(['view', 'cursor', 'surface', 'origin']),
    depthOrder: z.enum(['3d', '2d']),
    alignToView: z.boolean(),
    addCaps: z.boolean(),
    autoMerge: z.boolean(),
    pinMaterial: z.boolean(),
    interpolate: z.boolean(),
  }),
  onionSkinning: z.object({
    enabled: z.boolean(),
    before: num,
    after: num,
    opacity: num,
    beforeColor: vec3,
    afterColor: vec3,
    ghostTypes: z
      .array(z.enum(['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold']))
      .max(8),
  }),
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
        name: z.string().max(200),
        hide: z.boolean(),
        lock: z.boolean(),
        opacity: num,
        blendMode: z.enum(['regular', 'hardLight', 'add', 'subtract', 'multiply', 'divide']),
        maskLayerIds: z.array(id).max(256),
        invertMask: z.boolean(),
        parentObjectId: id.optional(),
        parentBone: z.string().max(200),
        useInViewLayer: z.boolean(),
        onionSkinning: z.boolean(),
        keyframes: z
          .array(
            z.object({
              frame: num,
              type: z.enum(['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold']),
              blank: z.boolean(),
              selected: z.boolean(),
              strokes: z.array(strokeInput).max(10000),
            }),
          )
          .max(10000),
      }),
    )
    .max(512),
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
        name: z.string().max(200),
        showStroke: z.boolean(),
        strokeColor: rgba,
        strokeStyle: z.enum(['solid', 'texture', 'dots', 'dashes']),
        showFill: z.boolean(),
        fillColor: rgba,
        fillStyle: z.enum(['solid', 'gradient', 'texture', 'hatch']),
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
    .max(512),
  modifiers: z
    .array(
      z.object({
        id,
        type: z.enum(GREASE_PENCIL_CATALOGUE.modifiers),
        name: z.string().max(200),
        mute: z.boolean(),
        layerId: z.string().max(100),
        params: z.array(num).max(16),
      }),
    )
    .max(256),
  effects: z
    .array(
      z.object({
        id,
        type: z.enum(GREASE_PENCIL_CATALOGUE.effects),
        name: z.string().max(200),
        mute: z.boolean(),
        params: z.array(num).max(16),
      }),
    )
    .max(256),
});

async function loadDocument(userId: string, sceneId: number) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeGreasePencils(document);
  return document;
}

export const greasePencilProcedures = {
  greasePencils: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const document = await loadDocument(ctx.session.user.id, input.sceneId);
    return {
      greasePencils: document.greasePencils ?? [],
      catalogue: GREASE_PENCIL_CATALOGUE,
      brushes: GREASE_PENCIL_BRUSHES,
    };
  }),
  greasePencilEvaluate: protectedProcedure
    .input(sceneRef.extend({ greasePencilId: id.optional(), frame: num.optional() }))
    .query(async ({ ctx, input }) => {
      const document = await loadDocument(ctx.session.user.id, input.sceneId);
      try {
        return {
          evaluation: evaluateGreasePencil(document, input.frame ?? 1, input.greasePencilId),
        };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Grease pencil evaluation failed',
        });
      }
    }),
  greasePencilOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum([
          'addObject',
          'deleteObject',
          'renameObject',
          'addLayer',
          'updateLayer',
          'moveLayer',
          'deleteLayer',
          'setActiveLayer',
          'addMaterial',
          'updateMaterial',
          'setActiveMaterial',
          'drawStroke',
          'erase',
          'sculptStroke',
          'vertexPaint',
          'weightPaint',
          'insertKeyframe',
          'deleteKeyframe',
          'duplicateKeyframe',
          'addModifier',
          'updateModifier',
          'moveModifier',
          'deleteModifier',
          'addEffect',
          'updateEffect',
          'deleteEffect',
          'updateSettings',
          'convertToCurve',
          'convertToMesh',
          'importSvg',
          'exportSvg',
          'selectStrokes',
        ]),
        greasePencilId: id.optional(),
        layerId: id.optional(),
        materialId: id.optional(),
        modifierId: id.optional(),
        effectId: id.optional(),
        name: z.string().max(200).optional(),
        preset: z.enum(['blank', 'stroke', 'monkey', 'lineArt']).optional(),
        frame: num.optional(),
        amount: num.optional(),
        brush: z.enum(GREASE_PENCIL_CATALOGUE.brushes).optional(),
        sculptBrush: z.enum(GREASE_PENCIL_CATALOGUE.sculptBrushes).optional(),
        positions: z.array(vec3).max(100000).optional(),
        pressures: z.array(num).max(100000).optional(),
        position: vec3.optional(),
        radius: num.optional(),
        strength: num.optional(),
        color: rgba.optional(),
        blank: z.boolean().optional(),
        keyframeType: z
          .enum(['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold'])
          .optional(),
        modifierType: z.enum(GREASE_PENCIL_CATALOGUE.modifiers).optional(),
        effectType: z.enum(GREASE_PENCIL_CATALOGUE.effects).optional(),
        params: z.array(num).max(16).optional(),
        svg: z.string().max(2000000).optional(),
        layer: greasePencilInput.shape.layers.element.partial().optional(),
        material: greasePencilInput.shape.materials.element.partial().optional(),
        settings: greasePencilInput.shape.drawSettings.partial().optional(),
        onionSkinning: greasePencilInput.shape.onionSkinning.partial().optional(),
        brushSettings: z
          .object({
            radius: num.optional(),
            strength: num.optional(),
            hardness: num.optional(),
            aspect: num.optional(),
            angle: num.optional(),
            jitter: num.optional(),
            stabilizer: num.optional(),
            pressureCurve: z.enum(['linear', 'soft', 'hard']).optional(),
          })
          .optional(),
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
      let result: ReturnType<typeof applyGreasePencilOperator>;
      try {
        const { sceneId: _sceneId, operator, ...options } = input;
        result = applyGreasePencilOperator(document, operator, options as never);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Grease pencil operator failed',
        });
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
        evaluation: result.evaluation ?? null,
        svg: result.svg ?? null,
        converted: result.converted ?? null,
        greasePencils: document.greasePencils ?? [],
        catalogue: GREASE_PENCIL_CATALOGUE,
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
