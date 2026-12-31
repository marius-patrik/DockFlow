import {
  applyGreasePencilOperator,
  evaluateGreasePencil,
  GREASE_PENCIL_BRUSHES,
  GREASE_PENCIL_CATALOGUE,
  normalizeGreasePencils,
} from '@dockflow/plugin-3d/functions/grease-pencil';
import type { BlenderSceneDocument } from '@dockflow/plugin-3d/functions/scene-types';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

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
});
const textureInput = z.object({
  pattern: z.enum(GREASE_PENCIL_CATALOGUE.texturePatterns),
  placement: z.enum(GREASE_PENCIL_CATALOGUE.texturePlacements),
  scale: num,
  rotation: num,
  offset: z.tuple([num, num]),
  opacity: num,
  strength: num,
});
const strokeInput = z.object({
  id,
  materialId: id,
  cyclic: z.boolean(),
  capStart: z.enum(['round', 'flat']),
  capEnd: z.enum(['round', 'flat']),
  selected: z.boolean(),
  fill: z.boolean(),
  texture: textureInput.optional(),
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
          'fillRegion',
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
            texture: textureInput.partial().optional(),
          })
          .optional(),
        fill: z
          .object({
            threshold: num.optional(),
            extend: num.optional(),
            dilate: num.optional(),
            erode: num.optional(),
            invert: z.boolean().optional(),
            transparentAreas: z.boolean().optional(),
            unoccluded: z.boolean().optional(),
            leakageFix: num.optional(),
            cellSize: num.optional(),
          })
          .optional(),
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
      }
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return {
        scene,
        message: result.message,
        evaluation: result.evaluation ?? null,
        svg: result.svg ?? null,
        converted: result.converted ?? null,
        fill: result.fill ?? null,
        greasePencils: document.greasePencils ?? [],
        catalogue: GREASE_PENCIL_CATALOGUE,
      };
    }),
};
