import { z } from 'zod';

/** Zod inputs for UV procedures (slice 20), bounded like the other
 * blender operator inputs. */

export const uvUnwrapMethodInput = z.enum([
  'unwrap',
  'smart',
  'cube',
  'cylinder',
  'sphere',
  'projectView',
  'lightmap',
  'followActiveQuads',
  'reset',
]);

export const uvMapOperatorInput = z.enum([
  'add',
  'remove',
  'rename',
  'duplicate',
  'setActive',
  'setRender',
  'copyToActive',
]);

export const uvSeamOperatorInput = z.enum([
  'mark',
  'clear',
  'clearAll',
  'fromSharp',
  'fromUvIslands',
]);

export const uvEditOperatorInput = z.enum([
  'pack',
  'averageIslandScale',
  'minimizeStretch',
  'alignX',
  'alignY',
  'alignAuto',
  'weld',
  'stitch',
  'mirrorX',
  'mirrorY',
  'rotate90',
  'flipX',
  'flipY',
  'sortIslands',
  'snapPixels',
  'snapGrid',
  'pinAll',
  'unpinAll',
  'transform',
]);

export const uvUnwrapOptionsInput = {
  angleLimitDeg: z.number().finite().min(0).max(180).optional(),
  margin: z.number().finite().min(0).max(0.25).optional(),
  pack: z.boolean().optional(),
  rotatePack: z.boolean().optional(),
  viewAxis: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
  activeFace: z.number().int().min(0).max(200000).optional(),
  udimTile: z.number().int().min(1001).max(1200).optional(),
};

export const uvEditOptionsInput = {
  margin: z.number().finite().min(0).max(0.25).optional(),
  rotatePack: z.boolean().optional(),
  udimTile: z.number().int().min(1001).max(1200).optional(),
  iterations: z.number().int().min(1).max(200).optional(),
  blend: z.number().finite().min(0).max(1).optional(),
  distance: z.number().finite().min(0).max(1).optional(),
  resolution: z.number().int().min(16).max(16384).optional(),
  step: z.number().finite().min(0.0001).max(1).optional(),
  island: z.number().int().min(0).max(200000).optional(),
  move: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  rotateDeg: z.number().finite().min(-3600).max(3600).optional(),
  scale: z.tuple([z.number().finite(), z.number().finite()]).optional(),
};
