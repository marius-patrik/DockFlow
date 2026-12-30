import { SCULPT_BRUSHES, SCULPT_FILTERS } from '@dockflow/plugin-3d/functions/sculpt';
import {
  SCULPT_HIDE_OPERATORS,
  SCULPT_MASK_BY_OPERATORS,
} from '@dockflow/plugin-3d/functions/sculpt-advanced';
import { SCULPT_MULTIRES_OPERATORS } from '@dockflow/plugin-3d/functions/sculpt-multires';
import { z } from 'zod';

/** Zod inputs for sculpt procedures (slice 14), bounded so a stroke
 * or filter from the panel or an MCP agent cannot allocate without
 * limit. */

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const brushTextureInput = z.object({
  kind: z.enum(['none', 'checker', 'stripes', 'rings', 'noise', 'image']),
  mapping: z.enum(['tiled', 'stencil', '3d']),
  scale: z.number().finite().min(0.01).max(256),
  rotation: z.number().finite().min(-360).max(360),
  offset: z.tuple([z.number().finite().min(-16).max(16), z.number().finite().min(-16).max(16)]),
  strength: z.number().finite().min(0).max(1),
  invert: z.boolean(),
  image: z
    .object({
      width: z.number().int().min(1).max(256),
      height: z.number().int().min(1).max(256),
      data: z.array(z.number().finite().min(0).max(1)).max(256 * 256),
    })
    .optional(),
});

export const sculptBrushInput = z.object({
  type: z.enum(SCULPT_BRUSHES as [string, ...string[]]),
  radius: z.number().finite().min(0.001).max(100),
  strength: z.number().finite().min(0).max(2),
  falloff: z.enum(['smooth', 'sharp', 'root', 'linear', 'constant', 'custom']),
  falloffCurve: z.array(z.number().finite().min(0).max(1)).max(32).optional(),
  invert: z.boolean(),
  spacing: z.number().finite().min(0.01).max(2),
  planeOffset: z.number().finite().min(-10).max(10),
  autosmooth: z.number().finite().min(0).max(1),
  symmetry: z.tuple([z.boolean(), z.boolean(), z.boolean()]),
  faceSetId: z.number().int().min(0).max(100000),
  color: vec3,
  radialCount: z.number().int().min(1).max(64).optional(),
  radialAxis: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
  tileOffsets: vec3.optional(),
  poseMode: z.enum(['rotate', 'scale', 'squash']).optional(),
  poseSegments: z.number().int().min(1).max(16).optional(),
  clothMass: z.number().finite().min(0.01).max(100).optional(),
  clothDamping: z.number().finite().min(0).max(1).optional(),
  clothGravity: z.number().finite().min(-10).max(10).optional(),
  strokeMethod: z.enum(['space', 'airbrush', 'anchored', 'line', 'curve']).optional(),
  jitter: z.number().finite().min(0).max(1).optional(),
  lazyRadius: z.number().finite().min(0).max(100).optional(),
  hardness: z.number().finite().min(0).max(1).optional(),
  detailSize: z.number().finite().min(0.0001).max(10).optional(),
  symmetryLock: z.tuple([z.boolean(), z.boolean(), z.boolean()]).optional(),
  pressureStrength: z.boolean().optional(),
  pressureRadius: z.boolean().optional(),
  seed: z.number().int().optional(),
  texture: brushTextureInput.optional(),
  normalRadius: z.number().finite().min(0).max(100).optional(),
  stabilizer: z.number().finite().min(0).max(1).optional(),
  pressureCurve: z.array(z.number().finite().min(0).max(1)).max(32).optional(),
});

export const sculptDabInput = z.object({
  co: vec3,
  normal: vec3,
  pressure: z.number().finite().min(0).max(1),
  delta: vec3.optional(),
  time: z.number().finite().min(0).optional(),
  radiusScale: z.number().finite().min(0.01).max(10).optional(),
});

export const sculptFilterInput = z.enum(SCULPT_FILTERS as [string, ...string[]]);

export const sculptMaskOperatorInput = z.enum([
  'invert',
  'clear',
  'blur',
  'sharpen',
  'expand',
  'contract',
  'fill',
]);

export const sculptFaceSetOperatorInput = z.enum([
  'byNormals',
  'randomColors',
  'clear',
  'expand',
  'shrink',
  'bySharpEdges',
  'boundarySmooth',
]);

export const sculptMaskByOperatorInput = z.enum(SCULPT_MASK_BY_OPERATORS as [string, ...string[]]);

export const sculptHideOperatorInput = z.enum(SCULPT_HIDE_OPERATORS as [string, ...string[]]);

export const sculptMultiresOperatorInput = z.enum(
  SCULPT_MULTIRES_OPERATORS as [string, ...string[]],
);
